import * as store from './store.js';
import * as directFiles from './direct-files.js';
import * as XLSX from 'xlsx';
import * as QRCode from 'qrcode';
import { analyzeLink, escapeHtml as h, providerIcon } from './links.js';
import { $, $$, ico, norm, resolveKey, toast, openModal, download, copyText, state } from './ui.js';
import { sanitizeRichText } from './rich-text.js';

const LOGO_COLORS = [['#0f7d79', 'تركوازي داكن'], ['#1ea39f', 'تركوازي الشعار'], ['#ff9c2e', 'برتقالي الشعار'], ['#2fae6f', 'أخضر'], ['#12363f', 'كحلي النص']];
const richEditor = (name, label, value, { rows = 2, fontSize = 18, maxLength = 600 } = {}) => `<div class="rich-field"><label>${label}<div class="rich-toolbar" role="toolbar" aria-label="تنسيق ${label}"><button type="button" data-rich-cmd="bold"><b>B</b></button><button type="button" data-rich-cmd="italic"><i>I</i></button><button type="button" data-rich-cmd="underline"><u>U</u></button><button type="button" data-rich-size="-2" aria-label="تصغير الخط">A−</button><button type="button" data-rich-size="2" aria-label="تكبير الخط">A+</button><label class="rich-size" title="حجم الخط بالبكسل">حجم <input type="number" min="10" max="48" step="1" value="${fontSize}" data-rich-size-input aria-label="حجم الخط بالبكسل"><span>px</span></label><span class="rich-palette" role="group" aria-label="ألوان شعار مدارس تبوك العالمية">${LOGO_COLORS.map(([color, title]) => `<button type="button" class="rich-swatch" data-rich-palette="${color}" title="${title}" aria-label="${title}" style="--swatch:${color}"></button>`).join('')}</span><span class="rich-color" title="لون مخصص"><input type="color" data-rich-color value="#0f7d79" aria-label="لون مخصص للنص"></span></div><div class="rich-editor" contenteditable="true" data-rich-editor="${name}" data-maxlength="${maxLength}" data-rows="${rows}" role="textbox" aria-multiline="true">${sanitizeRichText(value)}</div><small class="field-help">الحد الأقصى: ${maxLength} حرفًا.</small><textarea name="${name}" hidden></textarea></label></div>`;

/* ───────────── فتح الرابط: فتح مباشر في تبويب جديد ───────────── */
export function openLink(key) {
  const ctx = resolveKey(key);
  if (!ctx || !ctx.url) return;
  const info = analyzeLink(ctx.url);
  if (!info.valid) { toast('الرابط غير صالح. '); return; }
  const win = window.open(info.href, '_blank');
  if (win) { try { win.opener = null; } catch { /* لا شيء */ } }
  else showViewer(ctx);
}

/* ───────────── العارض (الشاشة الفرعية) ───────────── */
let viewerEl = null;
function showViewer(ctx) {
  const root = $('#overlay-root');
  if (!viewerEl) {
    viewerEl = document.createElement('div');
    viewerEl.className = 'viewer';
    viewerEl.close = () => { viewerEl.classList.remove('show'); const el = viewerEl; viewerEl = null; document.body.classList.remove('no-scroll'); setTimeout(() => el.remove(), 200); };
    viewerEl.addEventListener('click', e => {
      if (e.target === viewerEl || e.target.closest('[data-viewer-close]')) { viewerEl.close(); return; }
      const sib = e.target.closest('[data-viewer-item]');
      if (sib) paintViewer(resolveKey(sib.dataset.viewerItem));
      const copy = e.target.closest('[data-viewer-copy]');
      if (copy) copyText(copy.dataset.viewerCopy).then(ok => toast(ok ? 'تم نسخ الرابط' : 'تعذر النسخ'));
      const qr = e.target.closest('[data-viewer-qr]');
      if (qr) openQrDialog(qr.dataset.viewerQr, qr.dataset.viewerName || 'الرابط');
    });
    root.appendChild(viewerEl);
    document.body.classList.add('no-scroll');
    requestAnimationFrame(() => viewerEl && viewerEl.classList.add('show'));
  }
  paintViewer(ctx);
}

export function openQrDialog(url, name) {
  if (!url) return;
  const el = openModal({ title: 'رمز QR للرابط', subtitle: 'تم إنشاء الرمز من الرابط الأصلي دون تغييره أو استبداله.', body: `<div class="qr-dialog"><div class="qr-canvas-wrap"><canvas data-qr-canvas aria-label="رمز QR للرابط"></canvas></div><p class="qr-url" dir="ltr">${h(url)}</p><div class="form-actions"><button type="button" class="btn-primary" data-qr-download>${ico('download')} تنزيل صورة QR</button><button type="button" class="btn-ghost" data-close>إغلاق</button></div></div>` });
  const canvas = $('[data-qr-canvas]', el);
  QRCode.toCanvas(canvas, url, { width: 280, margin: 2, errorCorrectionLevel: 'M', color: { dark: '#231b34', light: '#ffffff' } }).then(() => {
    $('[data-qr-download]', el).addEventListener('click', () => canvas.toBlob(blob => { if (!blob) return; const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `qr-${String(name).replace(/[^a-zA-Z0-9\u0600-\u06ff_-]+/g, '-').slice(0, 50) || 'link'}.png`; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1500); }));
  }).catch(() => toast('تعذر إنشاء رمز QR لهذا الرابط.'));
}

function paintViewer(ctx) {
  if (!viewerEl || !ctx) return;
  const info = analyzeLink(ctx.url);
  const items = ctx.siblings.filter(s => s.url);
  const crumbs = ctx.path.map(p => `<span>${h(p)}</span>`).join('<i>›</i>');
  const list = items.length > 1 ? `<aside class="viewer-list"><div class="viewer-list-title">${ico('folder')} ملفات المؤشر</div>${items.map(s => `<button type="button" class="viewer-item${s.key === ctx.key ? ' active' : ''}" data-viewer-item="${h(s.key)}"><span class="file-type">${h(s.type || 'رابط')}</span><span>${h(s.label)}</span></button>`).join('')}</aside>` : '';
  const stage = info.embed
    ? `<div class="stage loading"><div class="skeleton"><span></span><span></span><span></span><em>جارٍ تحميل المحتوى…</em></div><iframe src="${h(info.embedUrl)}" title="${h(ctx.name)}" referrerpolicy="no-referrer" allow="fullscreen" sandbox="allow-scripts allow-same-origin allow-popups allow-forms allow-downloads allow-popups-to-escape-sandbox"></iframe></div>`
    : `<div class="stage launch"><div class="launch-card"><div class="launch-icon">${providerIcon(info.provider)}</div><h3>${h(info.providerLabel)}</h3><p>هذا المصدر لا يسمح بعرض صفحاته داخل البوابة، لذلك يُفتح في تبويب مستقل مع بقاء البوابة مفتوحة.</p><a class="btn-primary" href="${h(info.href)}" target="_blank" rel="noopener noreferrer">فتح ${h(ctx.name)} ${ico('ext')}</a></div></div>`;
  viewerEl.innerHTML = `<section class="viewer-panel" role="dialog" aria-modal="true">
    <header class="viewer-head"><div class="viewer-title"><div class="viewer-crumbs">${crumbs}</div><h2>${h(ctx.name)}</h2></div>
      <div class="viewer-tools"><span class="prov-badge ${info.provider}">${providerIcon(info.provider)} ${h(info.providerLabel)}</span>
        <a class="tool-btn" href="${h(info.href)}" target="_blank" rel="noopener noreferrer">${ico('ext')}<span>فتح في تبويب</span></a>
        <button type="button" class="tool-btn" data-viewer-qr="${h(ctx.url)}" data-viewer-name="${h(ctx.name)}">${ico('qr')}<span>QR</span></button>
        <button type="button" class="tool-btn" data-viewer-copy="${h(info.href)}">${ico('copy')}<span>نسخ الرابط</span></button>
        <button type="button" class="icon-btn" data-viewer-close aria-label="إغلاق">${ico('close')}</button></div></header>
    <div class="viewer-body">${list}<div class="viewer-main">${stage}</div></div></section>`;
  const frame = $('iframe', viewerEl);
  if (frame) frame.addEventListener('load', () => frame.closest('.stage').classList.remove('loading'));
}

/* ───────────── البحث السريع ───────────── */
export function openSearch() {
  if ($('#overlay-root > .search-layer')) { $('#overlay-root .search-layer input').focus(); return; }
  const el = document.createElement('div');
  el.className = 'search-layer';
  el.innerHTML = `<div class="search-box" role="dialog" aria-modal="true"><div class="search-input">${ico('search')}<input type="search" placeholder="اكتب اسم مجال أو معيار أو مؤشر أو شاهد…" autocomplete="off" aria-label="بحث"><button type="button" class="icon-btn" data-close aria-label="إغلاق">${ico('close')}</button></div><div class="search-results"><div class="search-empty">ابدأ الكتابة للبحث في كل البوابة.</div></div></div>`;
  el.close = () => { el.classList.remove('show'); setTimeout(() => el.remove(), 150); };
  el.addEventListener('click', e => {
    if (e.target === el || e.target.closest('[data-close]')) { el.close(); return; }
    const hit = e.target.closest('[data-result]');
    if (hit) { el.close(); activate(hit.dataset.result, hit.dataset.id, hit.dataset.area); }
  });
  $('#overlay-root').appendChild(el);
  requestAnimationFrame(() => el.classList.add('show'));
  const input = $('input', el); const results = $('.search-results', el);
  input.addEventListener('input', () => { results.innerHTML = renderResults(input.value); });
  input.addEventListener('keydown', e => { if (e.key === 'Enter') { const first = $('[data-result]', results); if (first) first.click(); } });
  setTimeout(() => input.focus(), 30);
}

function searchIndex() {
  const out = [];
  store.data.forEach(a => {
    out.push({ type: 'مجال', title: a.title, sub: a.short, text: `${a.title} ${a.short}`, kind: 'area', id: a.id });
    a.criteria.forEach(c => {
      out.push({ type: 'معيار', title: c.title, sub: a.title, text: `${c.title} ${c.description}`, kind: 'criterion', id: `${a.id}/${c.id}` });
      c.indicators.forEach(i => {
        out.push({ type: 'مؤشر', title: `${i.code} — ${i.title}`, sub: `${a.title} › ${c.title}`, text: `${i.code} ${i.title} ${i.description}`, kind: 'indicator', id: `${a.id}/${i.code}` });
        store.visibleEvidence(i).forEach(f => out.push({ type: 'شاهد', title: f.name, sub: `${i.code} — ${i.title}`, text: `${f.name} ${f.type}`, kind: 'evidence', id: f.key, url: store.effectiveLink(f.key), area: a.id, code: i.code }));
        directFiles.forIndicator(i.code).forEach(f => out.push({ type: 'ملف مباشر', title: f.name, sub: `${i.code} — ملف تجريبي محلي`, text: `${f.name} ${f.type}`, kind: 'direct', id: f.id, area: a.id, code: i.code }));
      });
    });
  });
  return out;
}

function renderResults(query) {
  const q = norm(query).trim();
  if (!q) return '<div class="search-empty">ابدأ الكتابة للبحث في كل البوابة.</div>';
  const words = q.split(/\s+/);
  const hits = searchIndex().filter(item => { const t = norm(item.text); return words.every(w => t.includes(w)); }).slice(0, 14);
  if (!hits.length) return '<div class="search-empty">لا توجد نتائج مطابقة.</div>';
  return hits.map(item => `<button type="button" class="result" data-result="${item.kind}" data-id="${h(item.id)}" data-area="${h(item.area || '')}"><span class="result-type t-${item.kind}">${item.type}</span><span class="result-text"><b>${h(item.title)}</b><small>${h(item.sub)}</small></span>${(item.kind === 'evidence' && item.url) || item.kind === 'direct' ? `<span class="result-open">${ico('ext')}</span>` : ''}</button>`).join('');
}

function activate(kind, id, area) {
  if (kind === 'direct') { directFiles.open(directFiles.get(id)); return; }
  if (kind === 'evidence') {
    const ctx = resolveKey(id);
    if (ctx?.url) openLink(id); else location.hash = `#/area/${area}/${id.slice(9).split('|')[0]}`;
  } else location.hash = `#/area/${id}`;
}

/* ───────────── محرر الرابط ───────────── */
function hintFor(value) {
  if (!value.trim()) return { cls: 'neutral', text: 'الصق رابط مشاركة Google Drive أو Dropbox أو خادم التخزين.' };
  const info = analyzeLink(value);
  if (!info.valid) return { cls: 'bad', text: 'الرابط غير صالح. يجب أن يبدأ بـ https://' };
  if (info.embed) return { cls: 'good', text: `${info.providerLabel} — سيُعرض داخل البوابة في شاشة فرعية سريعة.` };
  return { cls: 'warn', text: `${info.providerLabel} — لا يسمح بالعرض داخل البوابة، وسيُفتح في تبويب جديد عند الضغط عليه.` };
}

export function openLinkEditor(key, after) {
  const ctx = resolveKey(key);
  if (!ctx) return;
  const current = ctx.url || '';
  const el = openModal({
    title: 'رابط المجلد أو الملف', subtitle: `${ctx.path.length ? ctx.path.map(h).join(' › ') : ''} — سياق الحفظ: ${h(store.contextLabel())}`,
    body: `<form class="form" novalidate><div class="target-name">${ico('folder')}<b>${h(ctx.kind === 'evidence' ? ctx.name : ctx.label)}</b></div>
      <label>الرابط<input name="url" type="url" dir="ltr" inputmode="url" autocomplete="off" placeholder="https://drive.google.com/drive/folders/…" value="${h(current)}"></label>
      <div class="hint neutral" data-hint></div>
      <div class="form-tip">سيُحفظ هذا الرابط لهذا القسم والمرحلة فقط. لا تضع كلمات مرور داخل الرابط، واستخدم رابط مشاركة «أي شخص لديه الرابط يمكنه العرض».</div>
      <div class="form-actions"><button type="submit" class="btn-primary">${ico('check')} حفظ الرابط</button><button type="button" class="btn-ghost" data-paste>${ico('paste')} لصق</button><button type="button" class="btn-ghost" data-test>${ico('ext')} اختبار</button>${current ? `<button type="button" class="btn-ghost danger" data-clear>${ico('trash')} حذف الرابط</button>` : ''}</div></form>`
  });
  const form = $('form', el); const input = form.url; const hint = $('[data-hint]', el);
  const paint = () => { const hf = hintFor(input.value); hint.className = `hint ${hf.cls}`; hint.textContent = hf.text; };
  paint(); input.addEventListener('input', paint);
  setTimeout(() => input.focus(), 60);
  const done = msg => { el.close(); if (msg) toast(msg); after?.(); };
  form.addEventListener('submit', e => { e.preventDefault(); if (store.setLink(key, input.value)) done(input.value.trim() ? 'تم حفظ الرابط' : 'تم حذف الرابط'); else { hint.className = 'hint bad'; hint.textContent = 'الرابط غير صالح. يجب أن يبدأ بـ https://'; } });
  $('[data-paste]', el).addEventListener('click', async () => { try { input.value = (await navigator.clipboard.readText()).trim(); paint(); } catch { toast('اللصق التلقائي غير متاح، الصق الرابط يدويًا في الحقل.'); } });
  $('[data-test]', el).addEventListener('click', () => { const info = analyzeLink(input.value); if (!info.valid) { paint(); return; } window.open(info.href, '_blank'); });
  $('[data-clear]', el)?.addEventListener('click', () => { store.setLink(key, ''); done('تم حذف الرابط'); });
}

/* ───────────── إضافة مجال أو معيار أو مؤشر أو شاهد (للمشرف) ───────────── */
const AREA_COLORS = [['blue', 'أزرق'], ['coral', 'مرجاني'], ['gold', 'ذهبي'], ['green', 'أخضر']];
const FILE_TYPES = ['PDF', 'DOCX', 'Excel', 'صور', 'فيديو', 'رابط'];
export function openAddModal(kind = 'criterion', preset = {}) {
  const criteria = store.allCriteria();
  const indicators = store.allIndicators();
  const areaOpts = store.data.map(a => `<option value="${h(a.id)}"${(preset.area || state.areaId) === a.id ? ' selected' : ''}>${h(a.title)}</option>`).join('');
  const critOpts = criteria.map(({ criterion, area }) => `<option value="${h(criterion.id)}"${preset.criterion === criterion.id ? ' selected' : ''}>${h(area.title)} — ${h(criterion.title)}</option>`).join('');
  const indOpts = indicators.map(({ indicator, area }) => `<option value="${h(indicator.code)}"${preset.indicator === indicator.code ? ' selected' : ''}>${h(area.title)} — ${h(indicator.code)} ${h(indicator.title)}</option>`).join('');
  const tabs = [['portal', 'بيانات البوابة'], ['area', 'مجال'], ['criterion', 'معيار'], ['indicator', 'مؤشر'], ['evidence', 'شاهد'], ['record', 'سجل إداري']];
  const typeOpts = FILE_TYPES.map(t => `<option>${t}</option>`).join('');
  const portal = store.identity();
  const el = openModal({
    title: 'إضافة محتوى', subtitle: 'يُحفظ المحتوى فورًا ويظهر لجميع الزوار.',
    body: `<div class="seg">${tabs.map(([k, l]) => `<button type="button" class="${k === kind ? 'on' : ''}" data-tab="${k}">${l}</button>`).join('')}</div>
    <form class="form" data-form="portal" ${kind === 'portal' ? '' : 'hidden'}><p class="form-tip">عدّل النصوص الرئيسية، وستطبق البوابة التنسيق والألوان الحالية تلقائيًا. حدّد النص ثم اكتب حجم الخط بالبكسل مباشرة، أو استخدم أدوات التنسيق للنصوص الظاهرة في الواجهة.</p><label>اسم البوابة<input name="portalName" value="${h(portal.portalName)}" required maxlength="120"></label><label>العنوان الفرعي<input name="portalSubtitle" value="${h(portal.portalSubtitle)}" required maxlength="160"><small class="field-help">يظهر أسفل اسم البوابة فقط.</small></label><label>العام الدراسي<input name="academicYear" value="${h(portal.academicYear)}" maxlength="40"></label>${richEditor('heroTitle', 'عنوان الواجهة', portal.heroTitle || 'الاعتماد المدرسي،', { fontSize: 48, maxLength: 120 })}${richEditor('heroHighlight', 'العبارة المميزة', portal.heroHighlight || 'بوضوح في كل خطوة.', { fontSize: 46, maxLength: 160 })}${richEditor('heroDescription', 'وصف الواجهة', portal.heroDescription || 'مساحة واحدة تجمع المجالات والمعايير والمؤشرات والشواهد، لتصل إلى المجلد أو الملف الذي تبحث عنه بنقرة واحدة.', { rows: 3, fontSize: 19, maxLength: 600 })}${richEditor('motto', 'العبارة العلوية', portal.motto || '', { fontSize: 22, maxLength: 160 })}${richEditor('welcomeTitle', 'عنوان رسالة الترحيب', portal.welcomeTitle || '', { fontSize: 24, maxLength: 200 })}${richEditor('welcomeText', 'نص رسالة الترحيب', portal.welcomeText || '', { rows: 3, fontSize: 18, maxLength: 600 })}<div class="form-actions"><button class="btn-primary" type="submit">${ico('check')} حفظ بيانات البوابة</button></div></form>
    <form class="form" data-form="area" ${kind === 'area' ? '' : 'hidden'}><label>اسم المجال<input name="title" required maxlength="120"></label><label>وصف مختصر<textarea name="short" rows="2" maxlength="300"></textarea></label><label>اللون<select name="color">${AREA_COLORS.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select></label><div class="form-actions"><button class="btn-primary" type="submit">${ico('plus')} إضافة المجال</button></div></form>
    <form class="form" data-form="criterion" ${kind === 'criterion' ? '' : 'hidden'}><label>المجال<select name="areaId">${areaOpts}</select></label><label>اسم المعيار<input name="title" required maxlength="160"></label><label>وصف المعيار<textarea name="description" rows="2" maxlength="600"></textarea></label><div class="form-actions"><button class="btn-primary" type="submit">${ico('plus')} إضافة المعيار</button></div></form>
    <form class="form" data-form="indicator" ${kind === 'indicator' ? '' : 'hidden'}><label>المعيار<select name="criterionId">${critOpts}</select></label><label>رمز المؤشر<input name="code" required dir="ltr" placeholder="مثال: L-07" maxlength="48"></label><label>اسم المؤشر<input name="title" required maxlength="200"></label><label>وصف المؤشر<textarea name="description" rows="2" maxlength="600"></textarea></label><div class="form-actions"><button class="btn-primary" type="submit">${ico('plus')} إضافة المؤشر</button></div></form>
    <form class="form" data-form="evidence" ${kind === 'evidence' ? '' : 'hidden'}><label>المؤشر<select name="indicatorCode">${indOpts}</select></label><label>اسم الشاهد<input name="name" required maxlength="200"></label><label>نوع الملف<select name="type">${typeOpts}</select></label><label>الرابط (اختياري)<input name="url" type="url" dir="ltr" inputmode="url" placeholder="https://…"></label><div class="form-actions"><button class="btn-primary" type="submit">${ico('plus')} إضافة الشاهد</button></div></form>
    <form class="form" data-form="record" ${kind === 'record' ? '' : 'hidden'}><label>اسم السجل الإداري<input name="name" required maxlength="200" placeholder="مثال: سجل الأمن والسلامة"></label><label>رمز السجل<input name="code" dir="ltr" maxlength="48" placeholder="ADM-01"></label><label>وصف مختصر<textarea name="description" rows="2" maxlength="600"></textarea></label><label>اسم المسؤول<input name="responsible" maxlength="160"></label><label>اللون<select name="color"><option value="violet">بنفسجي</option><option value="teal">تركوازي</option><option value="orange">برتقالي</option><option value="slate">رمادي أزرق</option></select></label><label>الرابط (اختياري)<input name="url" type="url" dir="ltr" inputmode="url" placeholder="https://…"></label><div class="form-actions"><button class="btn-primary" type="submit">${ico('plus')} إضافة السجل</button></div></form>`
  });
  $$('[data-tab]', el).forEach(btn => btn.addEventListener('click', () => { $$('[data-tab]', el).forEach(b => b.classList.toggle('on', b === btn)); $$('[data-form]', el).forEach(f => { f.hidden = f.dataset.form !== btn.dataset.tab; }); }));
  const suggestCode = () => {
    const f = $('[data-form="indicator"]', el); const hit = criteria.find(x => x.criterion.id === f.criterionId.value); if (!hit) { f.code.value = ''; return; }
    const sample = hit.criterion.indicators[0]?.code || hit.area.criteria.flatMap(c => c.indicators)[0]?.code || '';
    const prefix = sample.includes('-') ? sample.split('-')[0] : (hit.area.id[0] || 'X').toUpperCase();
    const used = store.allIndicators().map(x => x.indicator.code).filter(c => c.startsWith(`${prefix}-`)).map(c => parseInt(c.split('-')[1], 10) || 0);
    f.code.value = `${prefix}-${String(Math.max(0, ...used) + 1).padStart(2, '0')}`;
  };
  $('[data-form="indicator"]', el).criterionId.addEventListener('change', suggestCode); suggestCode();
  const finish = msg => { el.close(); toast(msg); };
  const bad = msg => toast(msg);
  const hasRichSelection = editor => {
    const selection = window.getSelection();
    return Boolean(selection?.rangeCount && !selection.isCollapsed && editor.contains(selection.anchorNode) && editor.contains(selection.focusNode));
  };
  const richSelections = new WeakMap();
  const rememberRichSelection = editor => { const selection = window.getSelection(); if (selection?.rangeCount && !selection.isCollapsed && editor.contains(selection.anchorNode) && editor.contains(selection.focusNode)) richSelections.set(editor, selection.getRangeAt(0).cloneRange()); };
  const restoreRichSelection = editor => { const range = richSelections.get(editor); if (!range || !editor.contains(range.commonAncestorContainer)) return false; const selection = window.getSelection(); selection.removeAllRanges(); selection.addRange(range.cloneRange()); return true; };
  const selectRichContent = editor => {
    const hasSelectionInside = hasRichSelection(editor) || restoreRichSelection(editor);
    editor.focus();
    if (!hasSelectionInside) document.execCommand('selectAll', false);
    return hasSelectionInside;
  };
  const wrapRichSelection = (editor, style) => { const selection = window.getSelection(); if (!selection?.rangeCount) return false; const range = selection.getRangeAt(0); if (range.collapsed || !editor.contains(range.commonAncestorContainer)) return false; const fragment = range.extractContents(); const span = document.createElement('span'); Object.assign(span.style, style); span.appendChild(fragment); range.insertNode(span); selection.removeAllRanges(); const nextRange = document.createRange(); nextRange.selectNodeContents(span); selection.addRange(nextRange); richSelections.set(editor, nextRange.cloneRange()); return true; };
  const trimRichEditor = editor => { const max = Number(editor.dataset.maxlength) || 600; let remaining = max; const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT); const nodes = []; while (walker.nextNode()) nodes.push(walker.currentNode); nodes.forEach(node => { if (remaining <= 0) node.remove(); else if (node.data.length > remaining) { node.data = node.data.slice(0, remaining); remaining = 0; } else remaining -= node.data.length; }); };
  $$('[data-rich-editor]', el).forEach(editor => { trimRichEditor(editor); ['mouseup', 'keyup', 'select', 'blur'].forEach(eventName => editor.addEventListener(eventName, () => rememberRichSelection(editor))); editor.addEventListener('input', () => trimRichEditor(editor)); });
  $$('[data-rich-editor]', el).forEach(editor => editor.addEventListener('click', () => { if (!hasRichSelection(editor)) richSelections.delete(editor); }));
  $$('[data-rich-cmd], [data-rich-size], [data-rich-palette]', el).forEach(button => button.addEventListener('mousedown', event => event.preventDefault()));
  const applyRichCommand = (editor, command, value = null) => {
    const selected = selectRichContent(editor);
    if (command === 'foreColor') { if (!selected || !wrapRichSelection(editor, { color: value })) editor.innerHTML = `<span style="color:${value}">${editor.innerHTML}</span>`; }
    else document.execCommand(command, false, value);
    editor.dispatchEvent(new Event('input', { bubbles: true }));
  };
  $$('[data-rich-cmd]', el).forEach(button => button.addEventListener('click', () => { const editor = button.closest('.rich-field').querySelector('[data-rich-editor]'); applyRichCommand(editor, button.dataset.richCmd); }));
  const applyRichSize = (editor, px) => { const size = Math.min(48, Math.max(10, Number(px) || 18)); const selected = selectRichContent(editor); if (!selected || !wrapRichSelection(editor, { fontSize: `${size}px` })) editor.innerHTML = `<span style="font-size:${size}px">${editor.innerHTML}</span>`; editor.dispatchEvent(new Event('input', { bubbles: true })); return size; };
  $$('[data-rich-size]', el).forEach(button => button.addEventListener('click', () => { const editor = button.closest('.rich-field').querySelector('[data-rich-editor]'); const input = button.closest('.rich-toolbar').querySelector('[data-rich-size-input]'); const size = applyRichSize(editor, Number(input.value) + Number(button.dataset.richSize)); input.value = size; }));
  $$('[data-rich-size-input]', el).forEach(input => input.addEventListener('change', () => { const editor = input.closest('.rich-field').querySelector('[data-rich-editor]'); input.value = applyRichSize(editor, input.value); }));
  $$('[data-rich-color]', el).forEach(input => input.addEventListener('input', () => { const editor = input.closest('.rich-field').querySelector('[data-rich-editor]'); applyRichCommand(editor, 'foreColor', input.value); }));
  $$('[data-rich-palette]', el).forEach(button => button.addEventListener('click', () => { const editor = button.closest('.rich-field').querySelector('[data-rich-editor]'); const colorInput = button.closest('.rich-toolbar').querySelector('[data-rich-color]'); colorInput.value = button.dataset.richPalette; applyRichCommand(editor, 'foreColor', button.dataset.richPalette); }));
  $('[data-form="area"]', el).addEventListener('submit', e => { e.preventDefault(); const f = new FormData(e.currentTarget); const id = store.addArea({ title: f.get('title'), short: f.get('short'), color: f.get('color') }); if (id) { finish('تمت إضافة المجال'); location.hash = `#/area/${id}`; } });
  $('[data-form="portal"]', el).addEventListener('submit', e => { e.preventDefault(); const form = e.currentTarget; $$('[data-rich-editor]', form).forEach(editor => { trimRichEditor(editor); form.elements[editor.dataset.richEditor].value = sanitizeRichText(editor.innerHTML); }); const f = new FormData(form); const fields = Object.fromEntries(['portalName', 'portalSubtitle', 'motto', 'academicYear', 'heroTitle', 'heroHighlight', 'heroDescription', 'welcomeTitle', 'welcomeText'].map(name => [name, f.get(name)])); if (store.updatePortalData(fields)) finish('تم حفظ بيانات البوابة'); else bad('أكمل اسم البوابة والعنوان ورسالة الترحيب.'); });
  $('[data-form="criterion"]', el).addEventListener('submit', e => { e.preventDefault(); const f = new FormData(e.currentTarget); if (!f.get('areaId')) return bad('أضف مجالًا أولًا.'); if (store.addCriterion(f.get('areaId'), { title: f.get('title'), description: f.get('description') })) finish('تمت إضافة المعيار'); });
  $('[data-form="indicator"]', el).addEventListener('submit', e => { e.preventDefault(); const f = new FormData(e.currentTarget); if (!f.get('criterionId')) return bad('أضف معيارًا أولًا.'); const code = f.get('code').trim(); if (!/^[A-Za-z0-9_-]+$/.test(code)) return bad('رمز المؤشر: أحرف إنجليزية وأرقام وشرطة فقط.'); if (store.allIndicators().some(x => x.indicator.code === code)) return bad('رمز المؤشر مستخدم من قبل. اختر رمزًا مختلفًا.'); if (store.addIndicator(f.get('criterionId'), { code, title: f.get('title'), description: f.get('description') })) { state.openIndicators[code] = true; finish('تمت إضافة المؤشر'); } });
  $('[data-form="evidence"]', el).addEventListener('submit', e => { e.preventDefault(); const f = new FormData(e.currentTarget); if (!f.get('indicatorCode')) return bad('أضف مؤشرًا أولًا.'); const code = f.get('indicatorCode'); if (store.addEvidence(code, { name: f.get('name'), type: f.get('type'), url: f.get('url') })) { state.openIndicators[code] = true; finish('تمت إضافة الشاهد'); } else bad('الرابط غير صالح. يجب أن يبدأ بـ https://'); });
  $('[data-form="record"]', el).addEventListener('submit', e => { e.preventDefault(); const f = new FormData(e.currentTarget); if (store.addAdministrativeRecord({ name: f.get('name'), code: f.get('code'), description: f.get('description'), responsible: f.get('responsible'), color: f.get('color'), url: f.get('url') })) finish('تمت إضافة السجل الإداري'); else bad('اسم السجل مطلوب والرابط — إن وُجد — يجب أن يبدأ بـ https://'); });
}

export function openDirectUpload(indicatorCode) {
  if (!store.session.admin) return;
  const hit = store.allIndicators().find(({ indicator }) => indicator.code === indicatorCode);
  if (!hit) return;
  const el = openModal({
    title: 'رفع ملفات مباشرة',
    subtitle: `${hit.indicator.code} — ${hit.indicator.title} · ${store.contextLabel()}`,
    body: `<div class="direct-upload-demo"><div class="demo-badge">نموذج تجريبي محلي</div><p>ستُحفظ الملفات في هذا المتصفح فقط عبر IndexedDB، ولن تُرسل إلى الخادم أو تُنشر. يمكنك اختبار PDF والصور والفيديو وDOCX وExcel.</p><label class="upload-drop direct-drop">${ico('upload')}<b>اختر ملفًا أو عدة ملفات</b><span>PDF · صور · فيديو · DOCX · XLS/XLSX</span><input data-direct-files type="file" accept="${directFiles.accept}" multiple hidden></label><div class="direct-file-list" data-direct-list>لم يتم اختيار ملفات بعد.</div><div class="form-actions"><button type="button" class="btn-primary" data-direct-save disabled>${ico('upload')} حفظ الملفات محليًا</button><button type="button" class="btn-ghost" data-cancel>إلغاء</button></div></div>`
  });
  const input = $('[data-direct-files]', el);
  const list = $('[data-direct-list]', el);
  const save = $('[data-direct-save]', el);
  let files = [];
  input.addEventListener('change', () => {
    files = [...input.files];
    list.innerHTML = files.length ? files.map(file => `<div><b>${h(file.name)}</b><span>${h(directFiles.formatSize(file.size))}</span></div>`).join('') : 'لم يتم اختيار ملفات بعد.';
    save.disabled = !files.length;
  });
  $('[data-cancel]', el).addEventListener('click', () => el.close());
  save.addEventListener('click', async () => {
    save.disabled = true; save.textContent = 'جارٍ الحفظ…';
    try {
      for (const file of files) await directFiles.add(indicatorCode, file);
      el.close(); toast(`تم حفظ ${files.length} ملفًا محليًا للتجربة`);
    } catch (error) {
      console.error(error); save.disabled = false; save.textContent = 'تعذر الحفظ، حاول مرة أخرى';
    }
  });
}

/* ───────────── إدارة الأقسام والمراحل (للمشرف فقط) ───────────── */
function organizationBody() {
  const cards = store.departments().map(department => `<article class="org-department ${department.visible === false ? 'is-closed' : ''}">
    <div class="org-department-head">
      <form class="org-inline-form" data-org-department="${h(department.id)}"><input name="title" value="${h(department.title)}" required maxlength="100" aria-label="اسم القسم"><button type="submit" class="btn-primary sm">${ico('check')} حفظ</button></form>
      <div class="org-head-actions"><button type="button" class="org-settings-btn" data-org-settings="${h(department.id)}">${ico('settings')} إعدادات القسم</button><button type="button" class="btn-ghost sm danger" data-org-delete-department="${h(department.id)}">${ico('trash')} حذف القسم</button></div>
    </div>
    <div class="org-stages"><h4>${ico('learning')} المراحل الدراسية</h4>${department.stages.length ? department.stages.map(stage => `<form class="org-inline-form org-stage-form ${stage.visible === false ? 'is-closed' : ''}" data-org-stage="${h(department.id)}" data-stage-id="${h(stage.id)}"><input name="title" value="${h(stage.title)}" required maxlength="100" aria-label="اسم المرحلة"><button type="submit" class="org-save-btn" title="حفظ اسم المرحلة" aria-label="حفظ اسم المرحلة">${ico('check')} حفظ</button><button type="button" class="org-visibility-btn ${stage.visible === false ? 'closed' : ''}" data-org-visibility-stage="${h(department.id)}" data-stage-id="${h(stage.id)}">${ico(stage.visible === false ? 'eye' : 'close')} ${stage.visible === false ? 'فتح للزوار' : 'إغلاق للزوار'}</button><button type="button" class="icon-btn danger-icon" data-org-delete-stage="${h(department.id)}" data-stage-id="${h(stage.id)}" title="حذف المرحلة" aria-label="حذف المرحلة">${ico('trash')}</button></form>`).join('') : '<p class="org-empty">لم تُضف مراحل لهذا القسم بعد.</p>'}</div>
    <form class="org-add-stage" data-org-add-stage="${h(department.id)}"><input name="title" required maxlength="100" placeholder="اسم مرحلة جديدة" aria-label="اسم مرحلة جديدة"><button type="submit" class="btn-ghost sm">${ico('plus')} إضافة مرحلة</button></form>
  </article>`).join('');
  return `<div class="org-manager"><p class="org-intro">يمكنك فتح أو إغلاق أي قسم أو مرحلة مؤقتًا من القوائم العامة دون حذف بياناتها. استخدم «إعدادات القسم» للتحكم في ظهور القسم وحفظ الإعدادات، بينما يحفظ زر كل مرحلة اسمها وحالتها بشكل مستقل.</p><form class="org-add-department" data-org-add-department><label>إضافة قسم جديد<input name="title" required maxlength="100" placeholder="مثال: القسم الدولي"></label><button type="submit" class="btn-primary sm">${ico('plus')} إضافة القسم</button></form><div class="org-list">${cards}</div></div>`;
}

function openDepartmentSettings(departmentId) {
  const department = store.departments().find(item => item.id === departmentId);
  if (!department) return;
  const el = openModal({ title: `إعدادات ${h(department.title)}`, subtitle: 'تحكم في ظهور القسم للزوار دون حذف محتواه أو روابطه.', body: `<form class="form department-settings-form"><div class="settings-status ${department.visible === false ? 'closed' : 'open'}"><span class="settings-status-icon">${ico(department.visible === false ? 'close' : 'check')}</span><div><b>${department.visible === false ? 'القسم مغلق للزوار' : 'القسم مفتوح للزوار'}</b><small>يمكن للمشرف رؤية القسم في هذه الشاشة في كل الأحوال.</small></div></div><label class="large-toggle"><input type="checkbox" name="visible"${department.visible !== false ? ' checked' : ''}><span><b>إظهار القسم في القوائم العامة</b><small>عند الإلغاء سيختفي القسم وجميع مراحله من قائمة الزوار فقط.</small></span></label><div class="form-actions"><button class="btn-primary" type="submit">${ico('check')} حفظ إعدادات القسم</button><button class="btn-ghost" type="button" data-close>إلغاء</button></div></form>` });
  $('form', el).addEventListener('submit', event => { event.preventDefault(); if (store.setDepartmentVisibility(departmentId, event.currentTarget.visible.checked)) { el.close(); toast(event.currentTarget.visible.checked ? 'تم فتح القسم للزوار' : 'تم إغلاق القسم للزوار'); } });
}

const FEATURED_ICON_OPTIONS = [['learning', 'تعلم'], ['leadership', 'قيادة'], ['environment', 'مرفق'], ['target', 'برنامج'], ['shield', 'إدارة'], ['folder', 'مجلد'], ['file', 'ملفات'], ['eye', 'عرض']];
const FEATURED_TYPES = ['فيديو', 'PDF', 'DOCX', 'Excel', 'صورة', 'ملف', 'رابط'];
const FEATURED_COLOR_OPTIONS = [['teal', 'تركوازي'], ['orange', 'برتقالي'], ['blue', 'أزرق'], ['green', 'أخضر'], ['violet', 'بنفسجي'], ['gold', 'ذهبي']];
const FEATURED_FRAME_OPTIONS = [['solid', 'إطار واضح'], ['soft', 'إطار ناعم'], ['dashed', 'إطار متقطع']];
const selectOptions = (items, selected) => items.map(item => { const [value, label] = Array.isArray(item) ? item : [item, item]; return `<option value="${h(value)}"${value === selected ? ' selected' : ''}>${h(label)}</option>`; }).join('');

export function openFeaturedSectionsManager() {
  if (!store.session.admin) return;
  const scopes = store.departments().flatMap(department => (department.stages || []).length ? department.stages.map(stage => [`${department.id}:${stage.id}`, `${department.title} — ${stage.title}`]) : [[department.id, department.title]]);
  const scopeOptions = selected => selectOptions(scopes, selected || store.currentScopeKey());
  const scopeLabel = section => { const key = section.scopeKeys?.[0]; return scopes.find(([value]) => value === key)?.[1] || 'كل السياقات (قسم قديم)'; };
  const render = () => {
    const sections = store.featuredSections({ all: true });
    const sectionCards = sections.map(section => { const localFiles = directFiles.forFeatured(section.id, section.scopeKeys?.[0] || store.currentScopeKey()); return `<article class="featured-admin-card" data-featured-card="${h(section.id)}"><div class="featured-admin-section-form"><input name="title" value="${h(section.title)}" placeholder="اسم القسم" maxlength="160"><textarea name="description" rows="2" placeholder="وصف مختصر">${h(section.description)}</textarea><label class="featured-scope-field">القسم والمرحلة<select name="scopeKey">${scopeOptions(section.scopeKeys?.[0])}</select></label><small class="field-help">هذا القسم سيظهر فقط عند اختيار: ${h(scopeLabel(section))}</small><div class="featured-form-grid"><label>الأيقونة<select name="icon">${selectOptions(FEATURED_ICON_OPTIONS, section.icon)}</select></label><label>اللون<select name="color">${selectOptions(FEATURED_COLOR_OPTIONS, section.color)}</select></label><label>الإطار<select name="frame">${selectOptions(FEATURED_FRAME_OPTIONS, section.frame)}</select></label></div><label class="check-field"><input type="checkbox" name="visible"${section.visible !== false ? ' checked' : ''}> إظهار القسم للزوار</label><div class="form-actions"><button type="button" class="btn-primary sm" data-featured-save-section="${h(section.id)}">${ico('check')} حفظ القسم</button><button type="button" class="btn-danger sm" data-featured-delete-section="${h(section.id)}">${ico('trash')} حذف القسم</button></div></div><div class="featured-admin-items"><div class="featured-items-head"><h4>${ico('folder')} محتوى القسم <small>(${section.items.length + localFiles.length})</small></h4><button type="button" class="btn-primary sm" data-featured-confirm-section="${h(section.id)}">${ico('check')} تأكيد حفظ الروابط والملفات</button></div>${section.items.map(item => `<div class="featured-admin-item" data-featured-item="${h(item.id)}"><input name="name" value="${h(item.name)}" placeholder="اسم الملف أو الرابط"><select name="type">${selectOptions(FEATURED_TYPES, item.type)}</select><input name="url" dir="ltr" value="${h(item.url)}" placeholder="https://..." inputmode="url"><input name="description" value="${h(item.description)}" placeholder="وصف اختياري"><button type="button" class="icon-btn" data-featured-save-item="${h(section.id)}|${h(item.id)}" title="حفظ">${ico('check')}</button><button type="button" class="icon-btn danger" data-featured-delete-item="${h(section.id)}|${h(item.id)}" title="حذف">${ico('trash')}</button></div>`).join('')}${localFiles.map(file => `<div class="featured-admin-item local" data-featured-local-row="${h(file.id)}"><span class="local-file-name">${ico('file')} ${h(file.name)}</span><span class="featured-type">${h(file.type || 'ملف')}</span><span>${h(directFiles.formatSize(file.size))}</span><span class="featured-type">محلي</span><button type="button" class="icon-btn danger" data-featured-local-delete="${h(file.id)}" title="حذف الملف المحلي">${ico('trash')}</button></div>`).join('')}<div class="featured-admin-item new"><input name="name" placeholder="اسم ملف أو رابط جديد"><select name="type">${selectOptions(FEATURED_TYPES, 'رابط')}</select><input name="url" dir="ltr" placeholder="https://..." inputmode="url"><input name="description" placeholder="وصف اختياري"><button type="button" class="btn-primary sm" data-featured-add-item="${h(section.id)}">${ico('plus')} إضافة رابط</button></div><label class="featured-upload-local">${ico('upload')} <b>إضافة من التخزين المحلي</b><small>PDF · صور · فيديو · DOCX · Excel</small><input type="file" data-featured-local-input="${h(section.id)}" accept="${directFiles.accept}" multiple hidden></label><small class="field-help">الملفات المحلية تحفظ في هذا المتصفح فقط. لكي يراها جميع أعضاء اللجنة، استخدم رابطًا عامًا أو ارفعها إلى خدمة تخزين دائمة.</small></div></article>`; }).join('');
    return `<div class="featured-manager"><div class="notice-box">اختر القسم والمرحلة لكل مكتبة حتى لا تختلط الروابط بين البنين والبنات أو بين المراحل. يمكنك إضافة رابط عام أو اختبار ملف من التخزين المحلي.</div><div class="featured-new-section"><h3>${ico('plus')} إضافة قسم جديد</h3><div class="featured-form-grid"><input name="new-title" placeholder="اسم القسم مثل: معمل العلوم" maxlength="160"><input name="new-description" placeholder="وصف مختصر للقسم"><label>القسم والمرحلة<select name="new-scopeKey">${scopeOptions()}</select></label><select name="new-icon">${selectOptions(FEATURED_ICON_OPTIONS, 'learning')}</select><select name="new-color">${selectOptions(FEATURED_COLOR_OPTIONS, 'teal')}</select><select name="new-frame">${selectOptions(FEATURED_FRAME_OPTIONS, 'solid')}</select><label class="check-field"><input type="checkbox" name="new-visible" checked> إظهار للزوار</label><button type="button" class="btn-primary" data-featured-add-section>${ico('plus')} إضافة القسم</button></div></div><div class="featured-admin-list">${sectionCards || '<div class="empty-note">لم تتم إضافة أقسام مميزة بعد.</div>'}</div><div class="form-actions"><button type="button" class="btn-ghost" data-close>إغلاق</button></div></div>`;
  };
  const el = openModal({ title: 'إدارة الأقسام المميزة', wide: true, className: 'featured-manager-modal', subtitle: 'المشرف فقط — اختر القسم والمرحلة قبل الحفظ', body: render() });
  const refresh = () => { $('.modal-body', el).innerHTML = render(); };
  const finish = message => { el.close(); setTimeout(() => toast(message), 220); };
  el.addEventListener('change', async event => { const input = event.target.closest('[data-featured-local-input]'); if (!input || !input.files?.length) return; const section = store.featuredSections({ all: true }).find(item => item.id === input.dataset.featuredLocalInput); try { for (const file of input.files) await directFiles.addFeatured(input.dataset.featuredLocalInput, file, section?.scopeKeys?.[0] || store.currentScopeKey()); refresh(); toast(`تمت إضافة ${input.files.length} ملف محلي ويمكنك متابعة الإضافة`); } catch { toast('تعذر حفظ الملف المحلي في هذا المتصفح.'); } });
  el.addEventListener('click', event => {
    const button = event.target.closest('[data-featured-add-section],[data-featured-save-section],[data-featured-delete-section],[data-featured-add-item],[data-featured-save-item],[data-featured-delete-item],[data-featured-local-delete],[data-featured-confirm-section]'); if (!button) return;
    const card = button.closest('[data-featured-card]'); const q = name => $(`[name="${name}"]`, card || el)?.value || '';
    if (button.hasAttribute('data-featured-add-section')) { const value = name => $(`[name="${name}"]`, el)?.value || ''; if (!store.addFeaturedSection({ title: value('new-title'), description: value('new-description'), scopeKey: value('new-scopeKey'), icon: value('new-icon'), color: value('new-color'), frame: value('new-frame'), visible: $(`[name="new-visible"]`, el)?.checked })) return toast('اكتب اسم القسم واختر القسم والمرحلة.'); finish('تمت إضافة القسم وسيتم عرضه حسب القسم والمرحلة المحددين.'); }
    else if (button.hasAttribute('data-featured-save-section')) { if (!store.updateFeaturedSection(button.dataset.featuredSaveSection, { title: q('title'), description: q('description'), scopeKey: q('scopeKey'), icon: q('icon'), color: q('color'), frame: q('frame'), visible: $(`[name="visible"]`, card)?.checked })) return toast('تعذر حفظ القسم.'); refresh(); toast('تم حفظ إعدادات القسم ويمكنك متابعة إضافة المحتوى.'); }
    else if (button.hasAttribute('data-featured-delete-section')) { if (!confirm('هل تريد حذف القسم وكل محتوياته؟')) return; store.removeFeaturedSection(button.dataset.featuredDeleteSection); finish('تم حذف القسم.'); }
    else if (button.hasAttribute('data-featured-add-item')) { const sectionId = button.dataset.featuredAddItem; const value = name => $(`[data-featured-card="${sectionId}"] .new [name="${name}"]`, el)?.value || ''; if (!store.addFeaturedItem(sectionId, { name: value('name'), type: value('type'), url: value('url'), description: value('description') })) return toast('تحقق من اسم العنصر والرابط الآمن.'); refresh(); toast('تمت إضافة الرابط ويمكنك متابعة الإضافة.'); }
    else if (button.hasAttribute('data-featured-local-delete')) { if (!confirm('حذف الملف المحلي من هذا المتصفح؟')) return; directFiles.remove(button.dataset.featuredLocalDelete).then(() => { refresh(); toast('تم حذف الملف المحلي ويمكنك متابعة الإضافة.'); }); }
    else if (button.hasAttribute('data-featured-confirm-section')) { finish('تم تأكيد حفظ الروابط والملفات في القسم.'); }
    else { const [sectionId, itemId] = button.dataset.featuredSaveItem?.split('|') || button.dataset.featuredDeleteItem.split('|'); const row = button.closest('[data-featured-item]'); if (button.hasAttribute('data-featured-delete-item')) { store.removeFeaturedItem(sectionId, itemId); refresh(); toast('تم حذف العنصر ويمكنك متابعة الإضافة.'); } else { const value = name => $(`[name="${name}"]`, row)?.value || ''; if (!store.updateFeaturedItem(sectionId, itemId, { name: value('name'), type: value('type'), url: value('url'), description: value('description') })) return toast('تحقق من اسم العنصر والرابط الآمن.'); refresh(); toast('تم حفظ العنصر ويمكنك متابعة الإضافة.'); } }
  });
}

export function openOrganizationManager() {
  if (!store.session.admin) return;
  const el = openModal({ title: 'إدارة الأقسام والمراحل', wide: true, className: 'organization-modal', subtitle: 'تُحفظ التغييرات تلقائيًا وتظهر للقوائم المنسدلة لجميع الزوار.', body: organizationBody() });
  const reopen = message => { el.close(); setTimeout(() => { if (store.session.admin) openOrganizationManager(); if (message) toast(message); }, 210); };
  const addDepartment = $('[data-org-add-department]', el);
  addDepartment.addEventListener('submit', event => { event.preventDefault(); const title = addDepartment.title.value.trim(); if (store.addDepartment({ title })) reopen('تمت إضافة القسم'); else toast('اكتب اسم القسم أولًا.'); });
  $$('[data-org-department]', el).forEach(form => form.addEventListener('submit', event => { event.preventDefault(); const title = form.title.value.trim(); if (store.updateDepartment(form.dataset.orgDepartment, { title })) reopen('تم حفظ اسم القسم'); else toast('اكتب اسم القسم أولًا.'); }));
  $$('[data-org-add-stage]', el).forEach(form => form.addEventListener('submit', event => { event.preventDefault(); const title = form.title.value.trim(); if (store.addStage(form.dataset.orgAddStage, { title })) reopen('تمت إضافة المرحلة'); else toast('اكتب اسم المرحلة أولًا.'); }));
  $$('[data-org-stage]', el).forEach(form => form.addEventListener('submit', event => { event.preventDefault(); const title = form.title.value.trim(); if (store.updateStage(form.dataset.orgStage, form.dataset.stageId, { title })) reopen('تم حفظ اسم المرحلة'); else toast('اكتب اسم المرحلة أولًا.'); }));
  $$('[data-org-settings]', el).forEach(button => button.addEventListener('click', () => openDepartmentSettings(button.dataset.orgSettings)));
  $$('[data-org-visibility-stage]', el).forEach(button => button.addEventListener('click', () => { const department = store.departments().find(item => item.id === button.dataset.orgVisibilityStage); const stage = department?.stages.find(item => item.id === button.dataset.stageId); if (!stage) return; const nextVisible = stage.visible === false; if (!store.setStageVisibility(button.dataset.orgVisibilityStage, button.dataset.stageId, nextVisible)) return; stage.visible = nextVisible; const form = button.closest('[data-org-stage]'); form?.classList.toggle('is-closed', !nextVisible); button.classList.toggle('closed', !nextVisible); button.innerHTML = `${ico(nextVisible ? 'close' : 'eye')} ${nextVisible ? 'إغلاق للزوار' : 'فتح للزوار'}`; toast(nextVisible ? 'تم فتح المرحلة للزوار' : 'تم إغلاق المرحلة للزوار'); }));
  $$('[data-org-delete-department]', el).forEach(button => button.addEventListener('click', () => { if (!confirm('سيُحذف القسم وجميع مراحله من القوائم. هل تريد المتابعة؟')) return; if (store.removeDepartment(button.dataset.orgDeleteDepartment)) reopen('تم حذف القسم'); else toast('لا يمكن حذف آخر قسم.'); }));
  $$('[data-org-delete-stage]', el).forEach(button => button.addEventListener('click', () => { if (!confirm('هل تريد حذف هذه المرحلة؟')) return; if (store.removeStage(button.dataset.orgDeleteStage, button.dataset.stageId)) reopen('تم حذف المرحلة'); }));
}
/* ───────────── تعديل بيانات عنصر وحذفه ───────────── */
const ITEM_META = {
  area: { label: 'المجال', fields: [['title', 'اسم المجال', 'input'], ['short', 'الوصف المختصر', 'textarea'], ['number', 'رقم المجال', 'input'], ['color', 'اللون', 'color']] },
  criterion: { label: 'المعيار', fields: [['title', 'اسم المعيار', 'input'], ['description', 'وصف المعيار', 'textarea']] },
  indicator: { label: 'المؤشر', fields: [['title', 'اسم المؤشر', 'input'], ['description', 'وصف المؤشر', 'textarea']] },
  evidence: { label: 'الشاهد', fields: [['name', 'اسم الشاهد', 'input'], ['type', 'نوع الملف', 'type']] },
  record: { label: 'السجل الإداري', fields: [['name', 'اسم السجل', 'input'], ['code', 'رمز السجل', 'input'], ['description', 'وصف مختصر', 'textarea'], ['responsible', 'اسم المسؤول', 'input'], ['color', 'اللون', 'color']] }
};
export function openItemEditor(key) {
  const ctx = resolveKey(key); const meta = ctx && ITEM_META[ctx.kind];
  if (!meta) return;
  const field = ([name, label, type]) => {
    const v = ctx.item[name] ?? '';
    if (type === 'textarea') return `<label>${label}<textarea name="${name}" rows="3">${h(v)}</textarea></label>`;
    if (type === 'color') return `<label>${label}<select name="${name}">${[...AREA_COLORS, ['violet', 'بنفسجي'], ['teal', 'تركوازي'], ['orange', 'برتقالي'], ['slate', 'رمادي أزرق']].map(([c, l]) => `<option value="${c}"${v === c ? ' selected' : ''}>${l}</option>`).join('')}</select></label>`;
    if (type === 'type') return `<label>${label}<select name="${name}">${[...new Set([...FILE_TYPES, v].filter(Boolean))].map(t => `<option${t === v ? ' selected' : ''}>${h(t)}</option>`).join('')}</select></label>`;
    return `<label>${label}<input name="${name}" value="${h(v)}" required></label>`;
  };
  const el = openModal({
    title: `تعديل ${meta.label}`, subtitle: ctx.path.map(h).join(' › '),
    body: `<form class="form" novalidate>${meta.fields.map(field).join('')}${ctx.kind === 'indicator' ? `<p class="form-tip">رمز المؤشر: <b dir="ltr">${h(ctx.item.code)}</b> (لا يمكن تغييره).</p>` : ''}<div class="form-actions"><button class="btn-primary" type="submit">${ico('check')} حفظ التعديل</button><button type="button" class="btn-ghost danger" data-del>${ico('trash')} حذف ${meta.label}</button></div></form>`
  });
  const form = $('form', el);
  form.addEventListener('submit', e => {
    e.preventDefault();
    const values = Object.fromEntries(meta.fields.map(([n]) => [n, form.elements[n].value]));
    const required = meta.fields[0][0];
    if (!values[required].trim()) { toast('الاسم مطلوب.'); return; }
    if (store.updateItem(key, values)) { el.close(); toast('تم حفظ التعديل'); }
  });
  $('[data-del]', el).addEventListener('click', () => { el.close(); confirmDelete(key); });
}
function childSummary(ctx) {
  const it = ctx.item;
  if (ctx.kind === 'area') { const c = it.criteria; const i = c.flatMap(x => x.indicators); return `${c.length} معايير و${i.length} مؤشرات و${i.flatMap(x => store.visibleEvidence(x)).length} شواهد`; }
  if (ctx.kind === 'criterion') return `${it.indicators.length} مؤشرات و${it.indicators.flatMap(x => store.visibleEvidence(x)).length} شواهد`;
  if (ctx.kind === 'indicator') return `${store.visibleEvidence(it).length} شواهد`;
  return '';
}
export function confirmDelete(key, after) {
  const ctx = resolveKey(key); const meta = ctx && ITEM_META[ctx.kind];
  if (!meta) return;
  const inner = childSummary(ctx);
  const el = openModal({
    title: `حذف ${meta.label}`, className: 'confirm',
    body: `<div class="confirm-body"><span class="confirm-icon">${ico('trash')}</span><p>سيتم حذف ${meta.label} «<b>${h(ctx.name)}</b>»${inner ? ` وكل ما بداخله (${inner})` : ''} نهائيًا من البوابة لجميع الزوار.</p></div><div class="form-actions"><button type="button" class="btn-primary danger-solid" data-yes>${ico('trash')} نعم، احذف</button><button type="button" class="btn-ghost" data-close>إلغاء</button></div>`
  });
  $('[data-yes]', el).addEventListener('click', () => { if (store.removeItem(key)) { el.close(); toast(`تم حذف ${meta.label}`); after?.(); } });
}
export function confirmDeleteIndicators(areaId, criterionId = '') {
  const area = store.data.find(item => item.id === areaId); const criterion = area?.criteria.find(item => item.id === criterionId);
  const criteria = criterion ? [criterion] : (area?.criteria || []);
  const count = criteria.reduce((sum, item) => sum + item.indicators.length, 0);
  if (!area || !count) { toast('لا توجد مؤشرات للحذف.'); return; }
  const label = criterion ? `المعيار «${criterion.title}»` : `المجال «${area.title}»`;
  const el = openModal({
    title: 'حذف المؤشرات', className: 'confirm',
    body: `<div class="confirm-body"><span class="confirm-icon">${ico('trash')}</span><p>سيتم حذف <b>${count}</b> مؤشرًا من ${h(label)} مع الشواهد والروابط التابعة لها. هل تريد المتابعة؟</p></div><div class="form-actions"><button type="button" class="btn-primary danger-solid" data-yes>${ico('trash')} نعم، احذف المؤشرات</button><button type="button" class="btn-ghost" data-close>إلغاء</button></div>`
  });
  $('[data-yes]', el).addEventListener('click', () => { const removed = store.removeIndicators(areaId, criterionId); if (removed) { el.close(); toast(`تم حذف ${removed} مؤشرًا`); } });
}
export function confirmDeleteEvidence(areaId) {
  const area = store.data.find(item => item.id === areaId);
  const indicators = area?.criteria.flatMap(criterion => criterion.indicators) || [];
  const count = indicators.reduce((sum, indicator) => sum + store.visibleEvidence(indicator).length + directFiles.forIndicator(indicator.code).length, 0);
  if (!area || !count) { toast('لا توجد شواهد مرتبطة بمؤشرات هذا المجال للحذف.'); return; }
  const el = openModal({
    title: 'حذف شواهد المجال', className: 'confirm',
    body: `<div class="confirm-body"><span class="confirm-icon">${ico('trash')}</span><p>سيتم حذف الشواهد المرتبطة بالمؤشرات الموجودة في المجال «<b>${h(area.title)}</b>» فقط. ستبقى المجالات والمعايير والمؤشرات كما هي. عدد الشواهد: <b>${count}</b>. هل تريد المتابعة؟</p></div><div class="form-actions"><button type="button" class="btn-primary danger-solid" data-yes>${ico('trash')} نعم، احذف الشواهد</button><button type="button" class="btn-ghost" data-close>إلغاء</button></div>`
  });
  $('[data-yes]', el).addEventListener('click', async () => {
    const result = store.removeEvidence(areaId);
    const directCount = await directFiles.removeForIndicators(result.codes);
    if (result.removed || directCount) { el.close(); toast(`تم حذف ${result.removed + directCount} شاهدًا من المجال`); }
  });
}
/* ───────────── الرؤية والرسالة والأهداف ───────────── */
export function openIdentityEditor() {
  const id = store.identity();
  const el = openModal({
    title: 'تعديل الرؤية والرسالة والأهداف', wide: true,
    body: `<form class="form" novalidate><label>الرؤية<textarea name="vision" rows="3">${h(id.vision)}</textarea></label><label>الرسالة<textarea name="mission" rows="4">${h(id.mission)}</textarea></label><label>الأهداف (هدف في كل سطر)<textarea name="goals" rows="9">${h((id.goals || []).join('\n'))}</textarea></label><div class="form-actions"><button class="btn-primary" type="submit">${ico('check')} حفظ</button></div></form>`
  });
  const form = $('form', el);
  form.addEventListener('submit', e => {
    e.preventDefault();
    const goals = form.goals.value.split('\n').map(x => x.trim()).filter(Boolean);
    if (!form.vision.value.trim() || !form.mission.value.trim() || !goals.length) { toast('الرؤية والرسالة وهدف واحد على الأقل مطلوبة.'); return; }
    if (store.updateIdentity({ vision: form.vision.value, mission: form.mission.value, goals })) { el.close(); toast('تم حفظ التعديل'); }
  });
}
/* ───────────── دخول المشرف ───────────── */
export function openLogin() {
  const el = openModal({
    title: 'دخول المشرف', subtitle: 'مخصص لمشرف البوابة فقط. يمكن لبقية الزوار الاطلاع دون تسجيل دخول.', className: 'login',
    body: `<form class="form" autocomplete="on"><div class="login-mark">${ico('shield')}</div><label>اسم المستخدم<input name="username" autocomplete="username" autocapitalize="none" spellcheck="false" required></label><label>كلمة المرور<input name="password" type="password" autocomplete="current-password" required></label><div class="hint bad" data-err hidden></div><div class="form-actions"><button class="btn-primary" type="submit">${ico('lock')} تسجيل الدخول</button></div></form>`
  });
  const form = $('form', el); const err = $('[data-err]', el); const btn = $('button[type=submit]', el);
  setTimeout(() => form.username.focus(), 80);
  form.addEventListener('submit', async e => {
    e.preventDefault();
    err.hidden = true; btn.disabled = true;
    const r = await store.login(form.username.value, form.password.value);
    btn.disabled = false;
    if (r.ok) { el.close(); state.edit = true; toast('مرحبًا بك. وضع التحرير مفعّل.'); store.refresh(); return; }
    err.textContent = r.error; err.hidden = false; form.password.value = ''; form.password.focus();
  });
}
export function openVisitorName() {
  const el = openModal({
    title: 'بيانات الزائر', subtitle: 'اسم تعريفي اختياري لهذا الجهاز فقط، ولا يمنح أي صلاحيات تحرير.',
    body: `<form class="form"><p class="form-tip">سيظهر الاسم في أعلى البوابة لتسهيل التعرف على الزائر. لا يُرسل إلى الخادم ولا يُستخدم لتسجيل الدخول.</p><label>اسم الزائر أو اسم المستخدم<input name="visitorName" maxlength="80" autocomplete="nickname" value="${h(store.visitorName())}" placeholder="مثال: لجنة الاعتماد"></label><div class="form-actions"><button class="btn-primary" type="submit">${ico('check')} حفظ الاسم</button><button class="btn-ghost" type="button" data-clear-visitor>مسح الاسم</button></div></form>`
  });
  const form = $('form', el);
  form.addEventListener('submit', event => { event.preventDefault(); store.setVisitorName(form.visitorName.value); el.close(); toast(form.visitorName.value.trim() ? 'تم حفظ اسم الزائر على هذا الجهاز' : 'تم مسح اسم الزائر'); });
  $('[data-clear-visitor]', el).addEventListener('click', () => { store.setVisitorName(''); el.close(); toast('تم مسح اسم الزائر'); });
}
export async function openVisitorActivity() {
  if (!store.session.admin) return;
  const el = openModal({ title: 'نشاط الزائرين', wide: true, subtitle: 'الأسماء التي اختار أصحابها تسجيلها، مع وقت الزيارة والسياق الذي كانوا يتصفحونه.', body: '<div class="activity-loading">جارٍ تحميل النشاط…</div>' });
  const rows = await store.loadVisitorActivity(200);
  if (!document.body.contains(el)) return;
  const unique = new Set(rows.map(row => row.visitorName)).size;
  const contextName = row => { const department = store.departments().find(item => item.id === row.departmentId); const stage = department?.stages.find(item => item.id === row.stageId); return [department?.title || row.departmentId, stage?.title || row.stageId].filter(Boolean).join(' • ') || 'غير محدد'; };
  const body = `<div class="visitor-activity"><div class="activity-summary"><div><b>${rows.length}</b><span>زيارة مسجلة</span></div><div><b>${unique}</b><span>زائرًا مسمى</span></div></div>${rows.length ? `<div class="activity-table-wrap"><table class="activity-table"><thead><tr><th>الزائر</th><th>السياق</th><th>الصفحة</th><th>وقت الزيارة</th></tr></thead><tbody>${rows.map(row => `<tr><td>${h(row.visitorName)}</td><td>${h(contextName(row))}</td><td dir="ltr">${h(row.page || '/')}</td><td dir="ltr">${h(new Date(row.createdAt).toLocaleString('ar-SA'))}</td></tr>`).join('')}</tbody></table></div>` : '<div class="empty-note">لا توجد زيارات مسجلة بعد.</div>'}</div>`;
  $('.modal-body', el).innerHTML = body;
}
/* ───────────── نسخة احتياطية (تصدير / استيراد) ───────────── */
export function openTransfer() {
  const json = JSON.stringify(store.exportCatalog(), null, 2);
  const el = openModal({
    title: 'نسخة احتياطية', wide: true,
    subtitle: 'احتفظ بنسخة من كل المجالات والروابط، أو استعدها عند الحاجة. يحتفظ الخادم أيضًا بآخر 60 نسخة تلقائيًا.',
    body: `<div class="seg"><button type="button" class="on" data-tab="export">تصدير</button><button type="button" data-tab="import">استيراد</button></div>
    <div data-pane="export"><textarea class="code-box" dir="ltr" readonly rows="10">${h(json)}</textarea><div class="form-actions"><button type="button" class="btn-primary" data-dl>${ico('download')} تنزيل الملف</button><button type="button" class="btn-ghost" data-cp>${ico('copy')} نسخ المحتوى</button></div></div>
    <div data-pane="import" hidden><textarea class="code-box" dir="ltr" rows="9" placeholder="الصق محتوى ملف JSON هنا، أو اختر ملفًا"></textarea><div class="form-actions"><label class="btn-ghost file-pick">${ico('upload')} اختيار ملف<input type="file" accept="application/json,.json" hidden></label><button type="button" class="btn-primary" data-imp>${ico('check')} استيراد</button></div><p class="form-tip">ملف النسخة الاحتياطية يستبدل المحتوى الحالي بالكامل. الملفات القديمة (روابط فقط) تُضاف إلى العناصر الموجودة.</p></div>`
  });
  $$('[data-tab]', el).forEach(btn => btn.addEventListener('click', () => { $$('[data-tab]', el).forEach(b => b.classList.toggle('on', b === btn)); $$('[data-pane]', el).forEach(p => { p.hidden = p.dataset.pane !== btn.dataset.tab; }); }));
  $('[data-dl]', el).addEventListener('click', () => { download(`tis-accreditation-${new Date().toISOString().slice(0, 10)}.json`, json); toast('تم تجهيز الملف للتنزيل'); });
  $('[data-cp]', el).addEventListener('click', async () => toast((await copyText(json)) ? 'تم نسخ المحتوى' : 'تعذر النسخ'));
  const area = $('[data-pane="import"] textarea', el);
  $('input[type=file]', el).addEventListener('change', async e => { const file = e.target.files[0]; if (file) area.value = await file.text(); });
  $('[data-imp]', el).addEventListener('click', () => {
    let parsed; try { parsed = JSON.parse(area.value); } catch { toast('تعذر قراءة الملف. تأكد من صحة صيغة JSON.'); return; }
    if (Array.isArray(parsed?.areas) && !confirm('سيستبدل هذا الملف كل المحتوى الحالي. هل تريد المتابعة؟')) return;
    const n = store.importCatalog(parsed); el.close(); toast(n ? 'تم الاستيراد' : 'لا توجد تغييرات جديدة في الملف');
  });
}

function spreadsheetHeaders(evidenceOnly = false) {
  return evidenceOnly
    ? ['القسم', 'المرحلة', 'المجال', 'المعيار', 'رمز المؤشر', 'المؤشر', 'رمز الشاهد', 'اسم الشاهد', 'نوع الشاهد', 'رابط الشاهد']
    : ['القسم', 'المرحلة', 'رقم المجال', 'المجال', 'وصف المجال', 'رابط المجال', 'المعيار', 'رابط المعيار', 'رمز المؤشر', 'المؤشر', 'رابط المؤشر', 'رمز الشاهد', 'اسم الشاهد', 'نوع الشاهد', 'رابط الشاهد'];
}
function writeSpreadsheet(name, rows, evidenceOnly = false, guide = []) {
  const sheet = XLSX.utils.aoa_to_sheet([spreadsheetHeaders(evidenceOnly), ...rows]);
  sheet['!cols'] = spreadsheetHeaders(evidenceOnly).map((_, index) => ({ wch: [24, 28, 14, 30, 44, 48, 38, 48, 18, 62, 48, 20, 60, 18, 52][index] || 28 }));
  const book = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(book, sheet, evidenceOnly ? 'الشواهد' : 'المؤشرات');
  if (guide.length) XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([['تعليمات'], ...guide]), 'تعليمات');
  XLSX.writeFile(book, name);
}
function currentSpreadsheetRows(evidenceOnly = false) {
  const context = store.browseContext(); const department = store.departments().find(d => d.id === context.departmentId); const stage = department?.stages?.find(s => s.id === context.stageId);
  const rows = [];
  store.data.forEach(area => area.criteria.forEach(criterion => criterion.indicators.forEach(indicator => {
    const evidences = store.visibleEvidence(indicator);
    const list = evidences.length ? evidences : [null];
    list.forEach(file => evidenceOnly
      ? rows.push([department?.title || '', stage?.title || '', area.title, criterion.title, indicator.code, indicator.title, file?.code || '', file?.name || '', file?.type || '', file ? store.effectiveLink(file.key) : ''])
      : rows.push([department?.title || '', stage?.title || '', area.number || '', area.title, area.short || '', store.effectiveLink(store.keys.area(area.id)), criterion.title, store.effectiveLink(store.keys.criterion(criterion.id)), indicator.code, indicator.title, store.effectiveLink(store.keys.indicator(indicator.code)), file?.code || '', file?.name || '', file?.type || '', file ? store.effectiveLink(file.key) : '']));
  })));
  return rows;
}
function downloadSpreadsheetTemplate(evidenceOnly = false) {
  const guide = evidenceOnly
    ? [['1', 'كل صف يمثل شاهدًا واحدًا. اكتب القسم والمرحلة كما تظهر في القوائم أو اتركهما فارغين للتطبيق على جميع السياقات.'], ['2', 'استخدم رمز المؤشر لتحديد المؤشر بدقة، ويمكن استخدام رمز الشاهد أو اسمه لتحديث الشاهد بدل إنشاء نسخة جديدة.'], ['3', 'روابط الشواهد يجب أن تبدأ بـ https://، وتُحفظ حسب القسم والمرحلة المحددين.']]
    : [['1', 'كل صف يمثل مؤشرًا ويمكن تكرار المؤشر عند وجود أكثر من شاهد.'], ['2', 'اترك القسم والمرحلة فارغين لتطبيق الصف على جميع الأقسام والمراحل.'], ['3', 'استخدم رمز المؤشر بالشكل الموجود في البوابة، وأضف رمز الشاهد أو اسمه ورابطه لتحديث الشواهد.'], ['4', 'نمط الدمج يحدث البيانات ويحافظ على العناصر غير الموجودة في الملف. نمط الاستبدال يحذف المجالات المستوردة في السياقات المحددة ثم يعيد بناء الصفوف.'], ['5', 'الروابط يجب أن تبدأ بـ https://.']];
  writeSpreadsheet(`${evidenceOnly ? 'قالب-المؤشرات-وروابط-الشواهد' : 'قالب-الاعتماد-الشامل'}-${new Date().toISOString().slice(0, 10)}.xlsx`, [], evidenceOnly, guide);
  toast('تم تنزيل قالب Excel');
}
export function openSpreadsheetImport() {
  if (!store.session.admin) return;
  let rows = [];
  const el = openModal({
    title: 'استيراد Excel شامل', wide: true,
    subtitle: `سيُحفظ المحتوى ضمن السياق الحالي: ${h(store.contextLabel())}.`,
    body: `<div class="spreadsheet-import"><div class="upload-drop"><div class="upload-icon">${ico('upload')}</div><b>اختر ملف Excel</b><span>يدعم المجالات والمعايير والمؤشرات والشواهد وروابط كل عنصر.</span><div class="upload-actions"><label class="btn-primary sm">${ico('upload')} اختيار الملف<input type="file" accept=".xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel" hidden></label><button type="button" class="btn-ghost sm" data-template>${ico('download')} قالب شامل</button><button type="button" class="btn-ghost sm" data-evidence-template>${ico('download')} قالب المؤشرات وروابط الشواهد فقط</button><button type="button" class="btn-ghost sm" data-export-current>${ico('download')} تصدير الحالي</button></div></div><div class="import-summary" data-summary>لم يتم اختيار ملف بعد.</div><label class="import-mode">نمط الاستيراد<select data-import-mode><option value="merge">دمج وتحديث — يحافظ على المحتوى والروابط الحالية</option><option value="replace">استبدال المجالات المستوردة في السياقات المحددة</option></select></label><div class="form-tip">أضف «رمز الشاهد» أو «اسم الشاهد» مع «رابط الشاهد» لتحديث الشواهد وروابطها. اترك القسم والمرحلة فارغين للتطبيق على جميع السياقات.</div><div class="form-actions"><button type="button" class="btn-primary" data-import disabled>${ico('check')} استيراد الصفوف</button><button type="button" class="btn-ghost" data-cancel>إلغاء</button></div></div>`
  });
  const input = $('input[type=file]', el); const summary = $('[data-summary]', el); const submit = $('[data-import]', el); const mode = $('[data-import-mode]', el);
  $('[data-template]', el).addEventListener('click', () => downloadSpreadsheetTemplate(false));
  $('[data-evidence-template]', el).addEventListener('click', () => downloadSpreadsheetTemplate(true));
  $('[data-export-current]', el).addEventListener('click', () => { writeSpreadsheet(`تصدير-بوابة-الاعتماد-${new Date().toISOString().slice(0, 10)}.xlsx`, currentSpreadsheetRows(false), false, [['1', 'هذا الملف تصدير للبيانات المعروضة في السياق الحالي ويمكن تعديله وإعادة استيراده.']]); toast('تم تصدير بيانات السياق الحالي'); });
  input.addEventListener('change', async event => {
    const file = event.target.files[0]; if (!file) return;
    try {
      if (file.size > 10 * 1024 * 1024) throw new Error('large');
      const workbook = XLSX.read(await file.arrayBuffer(), { type: 'array' }); const sheetName = workbook.SheetNames[0]; const matrix = XLSX.utils.sheet_to_json(workbook.Sheets[sheetName], { header: 1, defval: '' });
      const headerIndex = matrix.findIndex(row => row.some(cell => ['المجال', 'المعيار', 'المؤشر', 'رمز المؤشر'].includes(String(cell).trim()))); if (headerIndex < 0) throw new Error('missing headers');
      const headers = matrix[headerIndex].map(cell => String(cell).trim()); const indexOf = name => headers.findIndex(header => header === name);
      const ai = indexOf('المجال'), ci = indexOf('المعيار'), ii = indexOf('المؤشر') >= 0 ? indexOf('المؤشر') : indexOf('رمز المؤشر'); const di = indexOf('القسم'), si = indexOf('المرحلة'), ni = indexOf('رقم المجال'), xi = indexOf('وصف المجال'), al = indexOf('رابط المجال'), cl = indexOf('رابط المعيار'), ic = indexOf('رمز المؤشر'), il = indexOf('رابط المؤشر'), ec = indexOf('رمز الشاهد'), en = indexOf('اسم الشاهد'), et = indexOf('نوع الشاهد'), elink = indexOf('رابط الشاهد');
      if (ai < 0 || ci < 0 || ii < 0) throw new Error('missing headers');
      const hasScopeColumns = di >= 0 || si >= 0; let lastArea = '', lastCriterion = '';
      rows = matrix.slice(headerIndex + 1).map(row => {
        const nextArea = String(row[ai] ?? '').trim(); if (nextArea) { lastArea = nextArea; lastCriterion = ''; } const nextCriterion = String(row[ci] ?? '').trim(); if (nextCriterion) lastCriterion = nextCriterion;
        const department = di >= 0 ? String(row[di] ?? '').trim() : '', stage = si >= 0 ? String(row[si] ?? '').trim() : '';
        const areaLink = al >= 0 ? String(row[al] ?? '').trim() : '', criterionLink = cl >= 0 ? String(row[cl] ?? '').trim() : '', indicatorLink = il >= 0 ? String(row[il] ?? '').trim() : '';
        const hasLinkValue = Boolean(areaLink || criterionLink || indicatorLink || (elink >= 0 && row[elink])); const scopes = hasScopeColumns && !department && !stage && !hasLinkValue ? store.resolveImportScopes({ all: true }) : store.resolveImportScopes({ department, stage });
        return { area: lastArea, areaNumber: ni >= 0 ? String(row[ni] ?? '').trim() : '', areaDescription: xi >= 0 ? String(row[xi] ?? '').trim() : '', areaLink, criterion: lastCriterion, criterionLink, indicator: (ic >= 0 && String(row[ic] ?? '').trim() ? `${String(row[ic] ?? '').trim()} - ${String(row[ii] ?? '').trim()}` : row[ii]), indicatorLink, evidenceCode: ec >= 0 ? String(row[ec] ?? '').trim() : '', evidenceName: en >= 0 ? String(row[en] ?? '').trim() : '', evidenceType: et >= 0 ? String(row[et] ?? '').trim() : '', evidenceLink: elink >= 0 ? String(row[elink] ?? '').trim() : '', scopes };
      }).filter(row => String(row.area).trim() && String(row.criterion).trim() && String(row.indicator).trim());
      if (!rows.length) throw new Error('empty'); const areas = new Set(rows.map(row => String(row.area).trim())).size, criteria = new Set(rows.map(row => `${row.area}¦${row.criterion}`)).size, scopeCount = new Set(rows.flatMap(row => row.scopes || [])).size, evidenceCount = rows.filter(row => row.evidenceName || row.evidenceCode).length;
      summary.textContent = `تمت قراءة ${rows.length} صفًا ضمن ${criteria} معيارًا و${areas} مجالات و${evidenceCount} شواهد، موزعة على ${scopeCount} سياقًا.`; submit.disabled = false;
    } catch { rows = []; submit.disabled = true; summary.textContent = 'تعذر قراءة الملف. تأكد من الأعمدة الأساسية: المجال، المعيار، المؤشر أو رمز المؤشر.'; }
  });
  submit.addEventListener('click', () => { if (mode.value === 'replace' && !confirm('سيتم حذف المجالات المستوردة في السياقات المحددة ثم إعادة بنائها من الملف، بما يشمل الشواهد والروابط. هل تريد المتابعة؟')) return; const result = store.importSpreadsheet(rows, { mode: mode.value }); if (!result) return; el.close(); toast(`تم الاستيراد: ${result.indicators} مؤشر جديد، ${result.evidence} شاهد جديد، ${result.evidenceUpdated} شاهد محدث، ${result.updated} تحديث، ${result.invalidLinks} رابط غير صالح.`); });
  $('[data-cancel]', el).addEventListener('click', () => el.close());
}
export function showGuide() {
  openModal({ title: 'كيف أستخدم البوابة؟', subtitle: 'دليل مختصر للزوار والمشرفين.', body: `<div class="steps"><div><b>1</b><p>اختر القسم والمرحلة من القوائم العلوية، ثم افتح المجال للوصول إلى المعايير والمؤشرات والشواهد الخاصة بالسياق المحدد.</p></div><div><b>2</b><p>استخدم البحث السريع أو البحث داخل المجال، واضغط المؤشر لعرض الشواهد. زر «فتح» يعرض الرابط، وزر QR ينشئ رمزًا لأي مجال أو معيار أو مؤشر أو شاهد.</p></div><div><b>3</b><p>للمشرف: فعّل وضع التحرير لإضافة أو تعديل المجالات والمعايير والمؤشرات والشواهد والسجلات الإدارية، أو لإضافة وتعديل بيانات البوابة مثل الرأس والعبارة العلوية ورسالة الترحيب.</p></div><div><b>4</b><p>من «إدارة الأقسام والمراحل» أضف الأقسام والمراحل. ومن «استيراد Excel» ارفع القالب الشامل أو قالب المؤشرات وروابط الشواهد، أو صدّر بيانات السياق الحالي لتحديثها.</p></div><div><b>5</b><p>من إعدادات المجال يمكن حذف شواهد المجال فقط مع بقاء المجال والمعايير والمؤشرات. ويمكن حذف مؤشر واحد أو مؤشرات المجال أو مؤشرات معيار كامل بعد رسالة التأكيد.</p></div><div><b>6</b><p>استخدم النسخة الاحتياطية لحفظ المحتوى واستعادته، ولوحة الإحصائيات لعرض التقارير وتصديرها PDF، ومكتبة السجلات الإدارية لعرض سجلات المسؤولين وروابطها وتقاريرها.</p></div><div><b>7</b><p>رفع الملفات المباشرة متاح للتجربة داخل المتصفح، ويشمل PDF والصور والفيديو وDOCX وExcel. هذه الملفات التجريبية لا تُرسل إلى الخادم.</p></div></div>` });
}
