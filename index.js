import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { initDb, readCatalog, saveCatalog, sessionSecret, recordVisitorActivity, readVisitorActivity } from './db.js';
import { sanitizeCatalog } from './catalog.js';
import { GLOBAL_KEY, createAttemptLimiter, mayAttemptLogin, sourceKey } from './login-throttle.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.API_PORT || process.env.PORT || 3000);
const COOKIE = 'tis_admin';
const SESSION_MS = 7 * 24 * 3600 * 1000;

const app = express();
app.disable('x-powered-by');
// Do not trust caller-supplied X-Forwarded-For values. Login throttling below
// uses the direct socket address and a global account limiter instead.
app.set('trust proxy', false);
app.use(express.json({ limit: '1mb' }));
app.use((req, res, next) => {
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

/* ───── الجلسة: رمز موقّع بـ HMAC داخل كوكي HttpOnly ───── */
let secret = null;
const b64 = buf => Buffer.from(buf).toString('base64url');
const sign = payload => crypto.createHmac('sha256', secret).update(payload).digest('base64url');
function makeToken(user) { const p = b64(JSON.stringify({ u: user, exp: Date.now() + SESSION_MS })); return `${p}.${sign(p)}`; }
function readToken(token) {
  if (!token || !secret) return null;
  const [p, s] = String(token).split('.');
  if (!p || !s) return null;
  const expected = Buffer.from(sign(p)); const given = Buffer.from(s);
  if (expected.length !== given.length || !crypto.timingSafeEqual(expected, given)) return null;
  try { const data = JSON.parse(Buffer.from(p, 'base64url').toString()); return data.exp > Date.now() ? data : null; } catch { return null; }
}
const cookieOf = req => Object.fromEntries((req.headers.cookie || '').split(';').map(c => c.trim().split(/=(.*)/s).slice(0, 2)).filter(x => x[0]));
const adminOf = req => readToken(cookieOf(req)[COOKIE]);
const cookieAttrs = '; Path=/; HttpOnly; Secure; SameSite=None';

const digest = v => crypto.createHash('sha256').update(String(v)).digest();
const same = (a, b) => crypto.timingSafeEqual(digest(a), digest(b));

/* حماية CSRF: الطلبات المغيِّرة تحتاج رأسًا مخصصًا ونوع JSON، ولا يسمح المتصفح بهما عبر المواقع دون preflight */
function guard(req, res, next) {
  if (req.get('x-portal-request') !== '1' || !req.is('application/json')) return res.status(400).json({ error: 'طلب غير صالح' });
  next();
}
function requireAdmin(req, res, next) {
  const admin = adminOf(req);
  if (!admin) return res.status(401).json({ error: 'يلزم تسجيل دخول المشرف' });
  req.admin = admin; next();
}

/* تحديد محاولات الدخول الفاشلة لكل عنوان، مع محدد عام غير قابل للتجاوز للحساب */
const limiter = createAttemptLimiter();

app.get('/api/health', (req, res) => res.json({ ok: true }));

app.get('/api/catalog', async (req, res) => {
  try {
    const row = await readCatalog();
    if (!row) return res.status(404).json({ error: 'لا توجد بيانات' });
    res.set('Cache-Control', 'no-cache').json(row);
  } catch (error) { console.error('catalog read failed', error.message); res.status(500).json({ error: 'تعذر قراءة البيانات' }); }
});

app.get('/api/session', (req, res) => {
  const admin = adminOf(req);
  res.set('Cache-Control', 'no-store').json({ admin: Boolean(admin), name: admin ? admin.u : '' });
});

app.post('/api/visitor-activity', guard, async (req, res) => {
  const visitorName = typeof req.body?.visitorName === 'string' ? req.body.visitorName.trim().slice(0, 80) : '';
  const departmentId = typeof req.body?.departmentId === 'string' ? req.body.departmentId.trim().slice(0, 48) : '';
  const stageId = typeof req.body?.stageId === 'string' ? req.body.stageId.trim().slice(0, 48) : '';
  const page = typeof req.body?.page === 'string' ? req.body.page.trim().slice(0, 120) || '/' : '/';
  if (!visitorName) return res.status(400).json({ error: 'اسم الزائر مطلوب' });
  try {
    const ipHash = crypto.createHash('sha256').update(`${await sessionSecret()}|${req.socket.remoteAddress || ''}`).digest('hex');
    await recordVisitorActivity({ visitorName, departmentId, stageId, page, ipHash });
    res.status(201).json({ ok: true });
  } catch (error) { console.error('visitor activity failed', error.message); res.status(500).json({ error: 'تعذر تسجيل النشاط' }); }
});

app.get('/api/admin/visitor-activity', requireAdmin, async (req, res) => {
  try { res.json({ rows: await readVisitorActivity(req.query.limit) }); }
  catch (error) { console.error('visitor activity read failed', error.message); res.status(500).json({ error: 'تعذر قراءة نشاط الزوار' }); }
});

app.post('/api/login', guard, async (req, res) => {
  const user = process.env.ADMIN_USERNAME; const pass = process.env.ADMIN_PASSWORD;
  if (!user || !pass) return res.status(503).json({ error: 'دخول المشرف غير مفعّل بعد.' });
  limiter.prune();
  // req.ip may be influenced by forwarded headers when a proxy is trusted.
  // Use the socket address and a fixed account key so changing XFF cannot
  // create a fresh bucket for every password guess.
  const source = sourceKey(req);
  const u = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
  const p = typeof req.body?.password === 'string' ? req.body.password : '';
  const okUser = same(u, user); const okPass = same(p, pass);
  const wait = Math.max(limiter.lockedFor(source), limiter.lockedFor(GLOBAL_KEY));
  // A valid administrator must still be able to recover during throttling;
  // only invalid guesses are rejected by the active lock.
  if (wait && !mayAttemptLogin(wait, okUser && okPass)) return res.status(429).json({ error: `محاولات كثيرة. حاول بعد ${wait} دقيقة.` });
  if (!(okUser && okPass)) {
    limiter.recordFail(source);
    limiter.recordFail(GLOBAL_KEY);
    await new Promise(r => setTimeout(r, 700));
    return res.status(401).json({ error: 'اسم المستخدم أو كلمة المرور غير صحيحة.' });
  }
  limiter.delete(source);
  limiter.delete(GLOBAL_KEY);
  res.set('Set-Cookie', `${COOKIE}=${makeToken(user)}; Max-Age=${SESSION_MS / 1000}${cookieAttrs}`);
  res.json({ admin: true, name: user });
});

app.post('/api/logout', guard, (req, res) => {
  res.set('Set-Cookie', `${COOKIE}=; Max-Age=0${cookieAttrs}`).json({ admin: false });
});

app.put('/api/admin/catalog', guard, requireAdmin, async (req, res) => {
  const version = Number(req.body?.version);
  if (!Number.isInteger(version)) return res.status(400).json({ error: 'رقم النسخة غير صالح' });
  const clean = sanitizeCatalog(req.body?.data);
  if (!clean.ok) return res.status(422).json({ error: clean.error });
  try {
    const result = await saveCatalog(version, clean.data);
    if (result.conflict) return res.status(409).json({ error: 'تغيّرت البيانات من جلسة أخرى. أُعيد تحميلها.' });
    res.json({ version: result.version });
  } catch (error) { console.error('catalog save failed', error.message); res.status(500).json({ error: 'تعذر حفظ البيانات' }); }
});

app.all('/api/*', (req, res) => res.status(404).json({ error: 'غير موجود' }));

/* عند التشغيل داخل الحاوية يخدم الخادم الواجهة المبنية أيضًا (احتياطًا) */
const dist = path.resolve(here, '../dist');
if (fs.existsSync(path.join(dist, 'index.html'))) {
  app.use(express.static(dist, { maxAge: '1h' }));
  app.get('*', (req, res) => res.sendFile(path.join(dist, 'index.html')));
}

app.use((error, req, res, next) => { // eslint-disable-line no-unused-vars
  if (error?.type === 'entity.parse.failed' || error?.type === 'entity.too.large') return res.status(400).json({ error: 'بيانات غير صالحة' });
  console.error('unhandled', error?.message); res.status(500).json({ error: 'خطأ في الخادم' });
});

app.listen(PORT, '0.0.0.0', () => console.log(`portal api listening on ${PORT}`));

// التهيئة بعد الاستماع حتى يستجيب فحص الصحة فورًا؛ الطلبات تعيد 500 مؤقتًا إن لم تجهز القاعدة
(async () => {
  for (let attempt = 1; attempt <= 5; attempt++) {
    try { await initDb(); secret = await sessionSecret(); console.log('database ready'); return; }
    catch (error) { console.error(`db init attempt ${attempt} failed:`, error.message); await new Promise(r => setTimeout(r, 2000 * attempt)); }
  }
})();
