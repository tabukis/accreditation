import { seedCatalog } from './seed.js';
import { identity as defaultIdentity } from './identity.js';
import { normalizeUrl } from './links.js';
import { cloneDepartments, scopeKey } from './organization.js';

/* المخزن: البيانات تأتي من الخادم للجميع، والتعديل مسموح للمشرف فقط (يتحقق الخادم من الجلسة). */
const CACHE_KEY = 'schoolaccred-catalog-v4';
const CONTEXT_KEY = 'schoolaccred-browse-context-v1';
const VISITOR_KEY = 'schoolaccred-visitor-name-v1';
const listeners = new Set();
let catalog = seedCatalog();
let version = 0;
let notifier = () => {};
let browse = { departmentId: 'boys', stageId: '' };
export let data = [];
export const session = { admin: false, name: '' };
export const status = { loaded: false, offline: false, saving: false };
export const visitor = { name: '' };

export const keys = {
  area: id => `area:${id}`,
  criterion: id => `criterion:${id}`,
  indicator: code => `indicator:${code}`,
  evidence: (code, id) => `evidence:${code}|${id}`,
  record: id => `record:${id}`
};
const FEATURED_COLORS = ['teal', 'orange', 'blue', 'green', 'violet', 'gold'];
const FEATURED_FRAMES = ['solid', 'soft', 'dashed'];
const FEATURED_ICONS = ['leadership', 'learning', 'environment', 'target', 'shield', 'folder', 'file', 'eye'];

try {
  const cached = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null');
  if (cached?.data?.areas) { catalog = normalizeCatalog(cached.data); version = cached.version || 0; }
} catch { /* تجاهل الكاش التالف */ }
try {
  const saved = JSON.parse(localStorage.getItem(CONTEXT_KEY) || 'null');
  if (saved && typeof saved === 'object') browse = { ...browse, ...saved };
} catch { /* تجاهل السياق التالف */ }
try { visitor.name = String(localStorage.getItem(VISITOR_KEY) || '').trim().slice(0, 80); } catch { /* التخزين اختياري */ }

function normalizeCatalog(value) {
  const next = value && typeof value === 'object' ? value : seedCatalog();
  next.identity = { ...defaultIdentity, ...(next.identity || {}) };
  if (!Array.isArray(next.departments) || !next.departments.length) next.departments = cloneDepartments();
  next.departments = next.departments.map(department => ({ ...department, visible: department.visible !== false, stages: (department.stages || []).map(stage => ({ ...stage, visible: stage.visible !== false })) }));
  if (!Array.isArray(next.adminRecords)) next.adminRecords = [];
  if (!Array.isArray(next.featuredSections)) next.featuredSections = [];
  const seenFeatured = new Set();
  next.featuredSections = next.featuredSections.filter(section => section && typeof section === 'object').map((section, index) => {
    const id = String(section.id || `featured-${index + 1}`); if (seenFeatured.has(id)) return null; seenFeatured.add(id);
    const seenItems = new Set();
    const items = Array.isArray(section.items) ? section.items.filter(item => item && typeof item === 'object').map((item, itemIndex) => {
      const itemId = String(item.id || `${id}-item-${itemIndex + 1}`); if (seenItems.has(itemId)) return null; seenItems.add(itemId);
      return { id: itemId, name: String(item.name || '').trim(), type: String(item.type || 'رابط').trim(), description: String(item.description || '').trim(), url: normalizeUrl(item.url || '') || '' };
    }).filter(item => item?.name && item.url) : [];
    const scopeKeys = Array.isArray(section.scopeKeys) ? [...new Set(section.scopeKeys.map(String).filter(Boolean))] : [];
    return { id, title: String(section.title || '').trim(), description: String(section.description || '').trim(), icon: FEATURED_ICONS.includes(section.icon) ? section.icon : 'learning', color: FEATURED_COLORS.includes(section.color) ? section.color : 'teal', frame: FEATURED_FRAMES.includes(section.frame) ? section.frame : 'solid', visible: section.visible !== false, ...(scopeKeys.length ? { scopeKeys } : {}), items };
  }).filter(section => section?.title);
  const fallbackDepartment = next.departments[0];
  const fallbackScope = fallbackDepartment?.stages?.[0] ? `${fallbackDepartment.id}:${fallbackDepartment.stages[0].id}` : fallbackDepartment?.id || 'boys';
  const migrate = (item, property) => {
    if (!item.links || typeof item.links !== 'object' || Array.isArray(item.links)) item.links = {};
    const remapped = {};
    Object.entries(item.links).sort(([a], [b]) => Number(a.includes(':')) - Number(b.includes(':'))).forEach(([key, record]) => {
      const [departmentId] = key.split(':');
      const department = next.departments.find(d => d.id === departmentId);
      const target = !key.includes(':') && department?.stages?.[0] ? `${department.id}:${department.stages[0].id}` : key;
      remapped[target] = record;
    });
    item.links = remapped;
    if (!Object.keys(item.links).length && item[property]) item.links[fallbackScope] = { [property]: item[property] };
    item[property] = '';
  };
  (next.areas || []).forEach(area => {
    migrate(area, 'folderUrl');
    (area.criteria || []).forEach(criterion => {
      migrate(criterion, 'folderUrl');
      (criterion.indicators || []).forEach(indicator => {
        migrate(indicator, 'folderUrl');
        (indicator.files || []).forEach(file => migrate(file, 'url'));
      });
    });
  });
  const seenRecords = new Set();
  next.adminRecords = next.adminRecords.filter(record => record && typeof record === 'object').map((record, index) => ({
    id: String(record.id || `record-${index + 1}`), name: String(record.name || '').trim(), code: String(record.code || '').trim(),
    description: String(record.description || '').trim(), responsible: String(record.responsible || '').trim(),
    color: String(record.color || 'violet'), ...(Array.isArray(record.scopeKeys) ? { scopeKeys: record.scopeKeys } : {}), folderUrl: '', links: record.links && typeof record.links === 'object' && !Array.isArray(record.links) ? record.links : {}
  })).filter(record => {
    if (!record.name) return false;
    const scopes = Array.isArray(record.scopeKeys) && record.scopeKeys.length ? [...record.scopeKeys].sort().join(',') : '*';
    const identity = `${record.name.toLocaleLowerCase('ar')}|${record.code.toLocaleLowerCase('ar')}|${scopes}`;
    if (seenRecords.has(identity)) return false;
    seenRecords.add(identity); return true;
  });
  return next;
}

function repairBrowse() {
  const allowed = session.admin ? catalog.departments : visibleDepartments();
  const department = allowed.find(d => d.id === browse.departmentId) || allowed[0] || catalog.departments[0];
  browse.departmentId = department?.id || '';
  if (!department?.stages?.some(s => s.id === browse.stageId && (session.admin || s.visible !== false))) browse.stageId = department?.stages?.find(s => session.admin || s.visible !== false)?.id || '';
}

function rebuild() {
  catalog = normalizeCatalog(catalog);
  repairBrowse();
  const scope = currentScopeKey();
  data = catalog.areas.filter(area => !Array.isArray(area.scopeKeys) || !area.scopeKeys.length || area.scopeKeys.includes(scope)).sort((a, b) => {
    const order = value => { const n = Number.parseInt(String(value ?? '').trim(), 10); return Number.isFinite(n) ? n : Number.MAX_SAFE_INTEGER; };
    return order(a.number) - order(b.number) || String(a.title).localeCompare(String(b.title), 'ar');
  });
  data.forEach(area => area.criteria.forEach(criterion => criterion.indicators.forEach(indicator => indicator.files.forEach(file => {
    Object.defineProperty(file, 'key', { value: keys.evidence(indicator.code, file.id), enumerable: false, configurable: true, writable: true });
  }))));
}
function emit() { rebuild(); listeners.forEach(fn => fn()); }
function cache() { try { localStorage.setItem(CACHE_KEY, JSON.stringify({ version, data: catalog })); } catch { /* التخزين معطل */ } }
export const subscribe = fn => { listeners.add(fn); return () => listeners.delete(fn); };
export const onNotice = fn => { notifier = fn; };
export const refresh = () => emit();
export const identity = () => catalog.identity;
export const departments = () => catalog.departments;
export const visibleDepartments = () => catalog.departments.filter(department => department.visible !== false).map(department => ({ ...department, stages: (department.stages || []).filter(stage => stage.visible !== false) }));
export const visitorName = () => visitor.name;
export const browseContext = () => ({ ...browse });
export const currentScopeKey = () => scopeKey(browse.departmentId, browse.stageId);
const cleanImportValue = value => String(value ?? '').trim().toLocaleLowerCase('ar');
export function resolveImportScopes({ department = '', stage = '', all = false } = {}) {
  const departmentsList = catalog.departments || [];
  const allScopes = departmentsList.flatMap(departmentItem => departmentItem.stages?.length
    ? departmentItem.stages.map(stageItem => `${departmentItem.id}:${stageItem.id}`)
    : [departmentItem.id]);
  if (all || (!String(department).trim() && !String(stage).trim() && arguments[0]?.all)) return allScopes.length ? allScopes : [currentScopeKey()];
  const departmentValue = cleanImportValue(department);
  const stageValue = cleanImportValue(stage);
  const candidates = departmentValue
    ? departmentsList.filter(item => cleanImportValue(item.id) === departmentValue || cleanImportValue(item.title) === departmentValue)
    : departmentsList;
  if (stageValue) {
    const matches = candidates.flatMap(departmentItem => (departmentItem.stages || [])
      .filter(stageItem => cleanImportValue(stageItem.id) === stageValue || cleanImportValue(stageItem.title) === stageValue)
      .map(stageItem => `${departmentItem.id}:${stageItem.id}`));
    if (matches.length) return matches;
  }
  if (departmentValue && candidates.length) {
    return candidates.flatMap(departmentItem => departmentItem.stages?.length
      ? departmentItem.stages.map(stageItem => `${departmentItem.id}:${stageItem.id}`)
      : [departmentItem.id]);
  }
  return [currentScopeKey()];
}
export function contextLabel() {
  const department = catalog.departments.find(d => d.id === browse.departmentId);
  const stage = department?.stages.find(s => s.id === browse.stageId);
  return `${department?.title || 'كل الأقسام'} • ${stage?.title || 'المرحلة غير محددة'}`;
}
export function setBrowseContext(departmentId, stageId = '') {
  const allowed = session.admin ? catalog.departments : visibleDepartments();
  const department = allowed.find(d => d.id === departmentId) || allowed[0] || catalog.departments[0];
  browse.departmentId = department?.id || '';
  browse.stageId = department?.stages?.some(s => s.id === stageId && (session.admin || s.visible !== false)) ? stageId : department?.stages?.find(s => session.admin || s.visible !== false)?.id || '';
  try { localStorage.setItem(CONTEXT_KEY, JSON.stringify(browse)); } catch { /* التخزين اختياري */ }
  emit();
}
export function setVisitorName(name) {
  visitor.name = String(name || '').trim().slice(0, 80);
  try { if (visitor.name) localStorage.setItem(VISITOR_KEY, visitor.name); else localStorage.removeItem(VISITOR_KEY); } catch { /* التخزين اختياري */ }
  if (visitor.name) recordVisitorActivity();
  emit(); return true;
}

export const featuredSections = ({ all = false } = {}) => (catalog.featuredSections || []).filter(section => all || !Array.isArray(section.scopeKeys) || !section.scopeKeys.length || section.scopeKeys.includes(currentScopeKey()));
export function addFeaturedSection({ title, description, icon, color, frame, visible = true, scopeKey } = {}) {
  if (!guardAdmin()) return null;
  const value = String(title || '').trim(); if (!value) return null;
  const id = uid('featured');
  const scope = String(scopeKey || '').trim();
  catalog.featuredSections.push({ id, title: value, description: String(description || '').trim(), icon: FEATURED_ICONS.includes(icon) ? icon : 'learning', color: FEATURED_COLORS.includes(color) ? color : 'teal', frame: FEATURED_FRAMES.includes(frame) ? frame : 'solid', visible: visible !== false, ...(scope ? { scopeKeys: [scope] } : {}), items: [] });
  commit(); return id;
}
export function updateFeaturedSection(id, fields = {}) {
  if (!guardAdmin()) return false;
  const section = catalog.featuredSections.find(item => item.id === id); const title = String(fields.title || '').trim(); if (!section || !title) return false;
  section.title = title; section.description = String(fields.description || '').trim(); section.visible = fields.visible !== false; if (fields.scopeKey) section.scopeKeys = [String(fields.scopeKey).trim()]; if (FEATURED_ICONS.includes(fields.icon)) section.icon = fields.icon; if (FEATURED_COLORS.includes(fields.color)) section.color = fields.color; if (FEATURED_FRAMES.includes(fields.frame)) section.frame = fields.frame;
  commit(); return true;
}
export function removeFeaturedSection(id) {
  if (!guardAdmin()) return false;
  const index = catalog.featuredSections.findIndex(item => item.id === id); if (index < 0) return false; catalog.featuredSections.splice(index, 1); commit(); return true;
}
export function addFeaturedItem(sectionId, fields = {}) {
  if (!guardAdmin()) return false;
  const section = catalog.featuredSections.find(item => item.id === sectionId); const name = String(fields.name || '').trim(); const url = normalizeUrl(fields.url || ''); if (!section || !name || !url) return false;
  section.items.push({ id: uid('featured-item'), name, type: String(fields.type || 'رابط').trim(), description: String(fields.description || '').trim(), url }); commit(); return true;
}
export function updateFeaturedItem(sectionId, itemId, fields = {}) {
  if (!guardAdmin()) return false;
  const section = catalog.featuredSections.find(item => item.id === sectionId); const item = section?.items.find(entry => entry.id === itemId); const name = String(fields.name || '').trim(); const url = normalizeUrl(fields.url || ''); if (!item || !name || !url) return false;
  item.name = name; item.type = String(fields.type || 'رابط').trim(); item.description = String(fields.description || '').trim(); item.url = url; commit(); return true;
}
export function removeFeaturedItem(sectionId, itemId) {
  if (!guardAdmin()) return false;
  const section = catalog.featuredSections.find(item => item.id === sectionId); const index = section?.items.findIndex(entry => entry.id === itemId); if (!section || index < 0) return false; section.items.splice(index, 1); commit(); return true;
}
export async function recordVisitorActivity() {
  if (!visitor.name) return false;
  try {
    const r = await api('/api/visitor-activity', { method: 'POST', body: { visitorName: visitor.name, departmentId: browse.departmentId, stageId: browse.stageId, page: `${location.pathname}${location.hash}` } });
    return r.ok;
  } catch { return false; }
}
export async function loadVisitorActivity(limit = 200) {
  try { const r = await api(`/api/admin/visitor-activity?limit=${encodeURIComponent(limit)}`); return r.ok ? (r.json.rows || []) : []; }
  catch { return []; }
}

/* ───────────── الاتصال بالخادم ───────────── */
async function api(path, { method = 'GET', body } = {}) {
  const init = { method, credentials: 'same-origin', headers: {} };
  if (method !== 'GET') { init.headers['Content-Type'] = 'application/json'; init.headers['X-Portal-Request'] = '1'; init.body = JSON.stringify(body ?? {}); }
  const response = await fetch(path, init);
  let json = null; try { json = await response.json(); } catch { /* لا يوجد جسم */ }
  return { ok: response.ok, status: response.status, json: json || {} };
}
export async function load() {
  const [cat, sess] = await Promise.allSettled([api('/api/catalog'), api('/api/session')]);
  if (cat.status === 'fulfilled' && cat.value.ok && cat.value.json.data?.areas) {
    catalog = normalizeCatalog(cat.value.json.data); version = cat.value.json.version; status.offline = false; cache();
  } else status.offline = true;
  if (sess.status === 'fulfilled' && sess.value.ok) { session.admin = Boolean(sess.value.json.admin); session.name = sess.value.json.name || ''; }
  status.loaded = true; emit(); if (visitor.name) recordVisitorActivity();
}
export async function login(username, password) {
  try {
    const r = await api('/api/login', { method: 'POST', body: { username, password } });
    if (!r.ok) return { ok: false, error: r.json.error || 'تعذر تسجيل الدخول' };
    session.admin = true; session.name = r.json.name || username; emit(); return { ok: true };
  } catch { return { ok: false, error: 'تعذر الاتصال بالخادم. حاول مرة أخرى.' }; }
}
export async function logout() {
  try { await api('/api/logout', { method: 'POST' }); } catch { /* نُنهي الجلسة محليًا على أي حال */ }
  session.admin = false; session.name = ''; emit();
}

/* الحفظ: طابور متسلسل يرسل المستند كاملًا مع رقم النسخة (تحكم تزامن متفائل) */
let dirty = false; let running = false;
function queueSave() { dirty = true; if (!running) flush(); }
async function flush() {
  running = true; status.saving = true; listeners.forEach(fn => fn());
  while (dirty) {
    dirty = false;
    try {
      const r = await api('/api/admin/catalog', { method: 'PUT', body: { version, data: catalog } });
      if (r.ok) { version = r.json.version; cache(); notifier('saved'); continue; }
      dirty = false;
      if (r.status === 401) { session.admin = false; session.name = ''; await reloadCatalog(); notifier('auth'); }
      else if (r.status === 409) { await reloadCatalog(); notifier('conflict'); }
      else { await reloadCatalog(); notifier('rejected', r.json.error || 'تعذر حفظ التغيير'); }
    } catch { dirty = false; notifier('network'); }
  }
  running = false; status.saving = false; emit();
}
async function reloadCatalog() {
  try {
    const r = await api('/api/catalog');
    if (r.ok && r.json.data?.areas) { catalog = normalizeCatalog(r.json.data); version = r.json.version; cache(); }
  } catch { /* نُبقي النسخة الحالية */ }
}
function commit() { emit(); queueSave(); }
const uid = prefix => `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
const stableId = (prefix, value) => {
  let hash = 2166136261;
  for (const char of String(value)) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  return `${prefix}-${(hash >>> 0).toString(36)}`;
};

/* ───────────── البحث عن العناصر ───────────── */
export const allCriteria = () => data.flatMap(area => area.criteria.map(criterion => ({ criterion, area })));
export const allIndicators = () => allCriteria().flatMap(({ criterion, area }) => criterion.indicators.map(indicator => ({ indicator, criterion, area })));
export function isEvidenceVisible(file) {
  const scopes = Array.isArray(file?.scopeKeys) ? file.scopeKeys : null;
  if (scopes) return scopes.includes(currentScopeKey());
  const linkedScopes = file?.links && typeof file.links === 'object' && !Array.isArray(file.links) ? Object.keys(file.links) : [];
  return !linkedScopes.length || linkedScopes.includes(currentScopeKey());
}
export const visibleEvidence = indicator => (indicator?.files || []).filter(isEvidenceVisible);
export const allEvidence = () => allIndicators().flatMap(ctx => visibleEvidence(ctx.indicator).map(file => ({ file, ...ctx })));
export const allAdministrativeRecords = () => (catalog.adminRecords || []).filter(record => !Array.isArray(record.scopeKeys) || !record.scopeKeys.length || record.scopeKeys.includes(currentScopeKey()));
function locate(key) {
  const sep = key.indexOf(':'); const kind = key.slice(0, sep); const rest = key.slice(sep + 1);
  if (kind === 'area') { const item = data.find(a => a.id === rest); return item && { kind, item, list: catalog.areas }; }
  if (kind === 'criterion') { const hit = allCriteria().find(x => x.criterion.id === rest); return hit && { kind, item: hit.criterion, list: hit.area.criteria }; }
  if (kind === 'indicator') { const hit = allIndicators().find(x => x.indicator.code === rest); return hit && { kind, item: hit.indicator, list: hit.criterion.indicators }; }
  if (kind === 'evidence') {
    const [code, id] = rest.split('|');
    const hit = allIndicators().find(x => x.indicator.code === code);
    const file = hit?.indicator.files.find(f => f.id === id);
    return file && { kind, item: file, list: hit.indicator.files };
  }
  if (kind === 'record') {
    const item = allAdministrativeRecords().find(record => record.id === rest);
    return item && { kind, item, list: catalog.adminRecords };
  }
  return null;
}
function linkValue(item, property) {
  const record = item?.links?.[currentScopeKey()];
  return record && typeof record[property] === 'string' ? record[property] : '';
}
function setLinkValue(item, property, value) {
  if (!item.links || typeof item.links !== 'object' || Array.isArray(item.links)) item.links = {};
  const key = currentScopeKey();
  item.links[key] = { ...(item.links[key] || {}), [property]: value };
}
export const effectiveLink = key => { const hit = locate(key); return hit ? linkValue(hit.item, hit.kind === 'evidence' ? 'url' : 'folderUrl') : ''; };
export const linkFor = key => effectiveLink(key);

/* ───────────── التعديل (للمشرف فقط) ───────────── */
function guardAdmin() { if (!session.admin) { notifier('auth'); return false; } return true; }
export function setLink(key, raw) {
  if (!guardAdmin()) return false;
  const value = String(raw ?? '').trim();
  const url = value ? normalizeUrl(value) : '';
  if (value && !url) return false;
  const hit = locate(key); if (!hit) return false;
  setLinkValue(hit.item, hit.kind === 'evidence' ? 'url' : 'folderUrl', url);
  if (hit.kind === 'evidence' || hit.kind === 'record') {
    if (!Array.isArray(hit.item.scopeKeys)) hit.item.scopeKeys = [];
    if (!hit.item.scopeKeys.includes(currentScopeKey())) hit.item.scopeKeys.push(currentScopeKey());
  }
  commit(); return true;
}
const FIELDS = { area: ['title', 'short', 'number', 'color'], criterion: ['title', 'description'], indicator: ['title', 'description'], evidence: ['name', 'type'], record: ['name', 'code', 'description', 'responsible', 'color'] };
export function updateItem(key, fields) {
  if (!guardAdmin()) return false;
  const hit = locate(key); if (!hit) return false;
  FIELDS[hit.kind].forEach(f => { if (typeof fields[f] === 'string') hit.item[f] = fields[f].trim(); });
  commit(); return true;
}
export function addArea({ title, short, color }) {
  if (!guardAdmin()) return null;
  const id = uid('area');
  catalog.areas.push({ id, number: String(catalog.areas.length + 1).padStart(2, '0'), title: title.trim(), short: (short || '').trim(), color: color || 'blue', folderUrl: '', links: {}, criteria: [] });
  commit(); return id;
}
export function addDepartment({ title }) {
  if (!guardAdmin()) return null;
  const value = String(title || '').trim(); if (!value) return null;
  const id = uid('dept');
  catalog.departments.push({ id, title: value, visible: true, stages: [] });
  commit(); return id;
}
export function updateDepartment(id, { title }) {
  if (!guardAdmin()) return false;
  const department = catalog.departments.find(d => d.id === id); const value = String(title || '').trim();
  if (!department || !value) return false;
  department.title = value; commit(); return true;
}
export function setDepartmentVisibility(id, visible) {
  if (!guardAdmin()) return false;
  const department = catalog.departments.find(d => d.id === id); if (!department) return false;
  if (!visible && catalog.departments.filter(item => item.visible !== false).length <= 1) { notifier('rejected', 'يجب إبقاء قسم واحد مفتوحًا على الأقل للزوار.'); return false; }
  department.visible = Boolean(visible); commit(); return true;
}
export function removeDepartment(id) {
  if (!guardAdmin() || catalog.departments.length <= 1) return false;
  const index = catalog.departments.findIndex(d => d.id === id); if (index < 0) return false;
  catalog.departments.splice(index, 1); commit(); return true;
}
export function addStage(departmentId, { title }) {
  if (!guardAdmin()) return null;
  const department = catalog.departments.find(d => d.id === departmentId); const value = String(title || '').trim();
  if (!department || !value) return null;
  const id = uid('stage'); department.stages.push({ id, title: value, visible: true });
  commit(); return id;
}
export function updateStage(departmentId, stageId, { title }) {
  if (!guardAdmin()) return false;
  const department = catalog.departments.find(d => d.id === departmentId); const stage = department?.stages.find(s => s.id === stageId); const value = String(title || '').trim();
  if (!stage || !value) return false;
  stage.title = value; commit(); return true;
}
export function setStageVisibility(departmentId, stageId, visible) {
  if (!guardAdmin()) return false;
  const department = catalog.departments.find(d => d.id === departmentId); const stage = department?.stages.find(s => s.id === stageId); if (!stage) return false;
  if (!visible && department.stages.filter(item => item.visible !== false).length <= 1) { notifier('rejected', 'يجب إبقاء مرحلة واحدة مفتوحة على الأقل داخل القسم.'); return false; }
  stage.visible = Boolean(visible); commit(); return true;
}
export function removeStage(departmentId, stageId) {
  if (!guardAdmin()) return false;
  const department = catalog.departments.find(d => d.id === departmentId); if (!department) return false;
  const index = department.stages.findIndex(s => s.id === stageId); if (index < 0) return false;
  department.stages.splice(index, 1); commit(); return true;
}
export function addCriterion(areaId, { title, description }) {
  if (!guardAdmin()) return null;
  const area = data.find(a => a.id === areaId); if (!area) return null;
  const id = uid('crit');
  area.criteria.push({ id, title: title.trim(), description: (description || '').trim(), folderUrl: '', links: {}, indicators: [] });
  commit(); return id;
}
export function addIndicator(criterionId, { code, title, description }) {
  if (!guardAdmin()) return null;
  const hit = allCriteria().find(x => x.criterion.id === criterionId); if (!hit) return null;
  const c = code.trim();
  if (!/^[A-Za-z0-9_-]{1,48}$/.test(c) || allIndicators().some(x => x.indicator.code === c)) return null;
  hit.criterion.indicators.push({ code: c, title: title.trim(), description: (description || '').trim(), folderUrl: '', links: {}, files: [] });
  commit(); return c;
}
export function removeIndicators(areaId, criterionId = '') {
  if (!guardAdmin()) return 0;
  const area = data.find(item => item.id === areaId); if (!area) return 0;
  const criteria = criterionId ? area.criteria.filter(item => item.id === criterionId) : area.criteria;
  const removed = criteria.reduce((sum, criterion) => { const count = criterion.indicators.length; criterion.indicators = []; return sum + count; }, 0);
  if (removed) commit();
  return removed;
}
export function removeEvidence(areaId) {
  if (!guardAdmin()) return { removed: 0, codes: [] };
  const area = data.find(item => item.id === areaId); if (!area) return { removed: 0, codes: [] };
  const codes = []; let removed = 0;
  area.criteria.forEach(criterion => criterion.indicators.forEach(indicator => {
    const retained = indicator.files.filter(file => !isEvidenceVisible(file));
    const count = indicator.files.length - retained.length;
    if (count) { codes.push(indicator.code); removed += count; indicator.files = retained; }
  }));
  if (removed) commit();
  return { removed, codes };
}
export function addEvidence(code, { name, type, url }) {
  if (!guardAdmin()) return null;
  const hit = allIndicators().find(x => x.indicator.code === code); if (!hit) return null;
  const link = url && url.trim() ? normalizeUrl(url.trim()) : '';
  if (url && url.trim() && !link) return null;
  const id = uid('e');
  const file = { id, name: name.trim(), type: type || 'رابط', url: '', links: {}, scopeKeys: [currentScopeKey()] };
  hit.indicator.files.push(file);
  if (link) setLinkValue(file, 'url', link);
  commit(); return id;
}
export function addAdministrativeRecord({ name, code, description, responsible, color, url }) {
  if (!guardAdmin()) return null;
  const cleanName = String(name || '').trim(); if (!cleanName) return null;
  const value = String(url || '').trim(); const link = value ? normalizeUrl(value) : ''; if (value && !link) return null;
  const normalizedName = cleanName.toLocaleLowerCase('ar'); const normalizedCode = String(code || '').trim().toLocaleLowerCase('ar');
  const duplicate = (catalog.adminRecords || []).find(item => item.name.toLocaleLowerCase('ar') === normalizedName && String(item.code || '').trim().toLocaleLowerCase('ar') === normalizedCode && (!Array.isArray(item.scopeKeys) || item.scopeKeys.includes(currentScopeKey())));
  if (duplicate) return duplicate.id;
  const id = uid('record'); const record = { id, name: cleanName, code: String(code || '').trim(), description: String(description || '').trim(), responsible: String(responsible || '').trim(), color: String(color || 'violet'), folderUrl: '', links: {}, scopeKeys: [currentScopeKey()] };
  catalog.adminRecords.push(record); if (link) setLinkValue(record, 'folderUrl', link); commit(); return id;
}
export function updateAdministrativeRecord(id, fields) { return updateItem(`record:${id}`, fields); }
export function removeAdministrativeRecord(id) { return removeItem(`record:${id}`); }

/* استيراد صفوف Excel: يدمج أو يستبدل الهيكل المستورد مع إبقاء الروابط مستقلة. */
export function importSpreadsheet(rows, { mode = 'merge' } = {}) {
  if (!guardAdmin() || !Array.isArray(rows)) return null;
  const result = { areas: 0, criteria: 0, indicators: 0, evidence: 0, evidenceUpdated: 0, updated: 0, removed: 0, skipped: 0, invalidLinks: 0 };
  const colors = ['coral', 'blue', 'gold', 'green'];
  const targetScope = currentScopeKey();
  const importScopes = [...new Set(rows.flatMap(row => Array.isArray(row.scopes) && row.scopes.length ? row.scopes : [targetScope]))];
  if (mode === 'replace') {
    const before = catalog.areas.length;
    catalog.areas = catalog.areas.filter(area => !(Array.isArray(area.scopeKeys) && area.scopeKeys.some(scope => importScopes.includes(scope))));
    result.removed = before - catalog.areas.length;
  }
  rows.forEach(row => {
    const areaTitle = String(row.area || '').trim();
    const criterionTitle = String(row.criterion || '').trim();
    const rawIndicator = String(row.indicator || '').trim();
    if (!areaTitle || !criterionTitle || !rawIndicator) { result.skipped += 1; return; }
    const scopes = Array.isArray(row.scopes) && row.scopes.length ? row.scopes : [targetScope];
    scopes.forEach(scope => {
      let area = catalog.areas.find(item => item.title === areaTitle);
      const areaDescription = String(row.areaDescription || '').trim();
      const areaNumber = String(row.areaNumber || '').trim();
      if (!area) {
        area = { id: stableId('import-area', `${areaTitle}|${scope}`), number: /^\d{1,4}$/.test(areaNumber) ? areaNumber : String(catalog.areas.length + 1).padStart(2, '0'), title: areaTitle, short: areaDescription || 'مستورد من Excel', color: colors[catalog.areas.length % colors.length], scopeKeys: [scope], folderUrl: '', links: {}, criteria: [] };
        while (catalog.areas.some(item => item.id === area.id)) area.id = uid('area');
        catalog.areas.push(area); result.areas += 1;
      } else if (Array.isArray(area.scopeKeys) && !area.scopeKeys.includes(scope)) {
        area.scopeKeys.push(scope);
      }
      if (/^\d{1,4}$/.test(areaNumber) && area.number !== areaNumber) { area.number = areaNumber; result.updated += 1; }
      if (areaDescription && area.short !== areaDescription) { area.short = areaDescription; result.updated += 1; }
      const setImportedLink = (item, property, raw) => {
        const value = String(raw || '').trim();
        if (!value) return;
        const url = normalizeUrl(value);
        if (!url) { result.invalidLinks += 1; return; }
        if (!item.links || typeof item.links !== 'object' || Array.isArray(item.links)) item.links = {};
        item.links[scope] = { ...(item.links[scope] || {}), [property]: url };
      };
      setImportedLink(area, 'folderUrl', row.areaLink);
      let criterion = area.criteria.find(item => item.title === criterionTitle);
      if (!criterion) {
        criterion = { id: stableId('import-criterion', `${area.id}|${criterionTitle}`), title: criterionTitle, description: '', folderUrl: '', links: {}, indicators: [] };
        while (area.criteria.some(item => item.id === criterion.id)) criterion.id = uid('crit');
        area.criteria.push(criterion); result.criteria += 1;
      }
      setImportedLink(criterion, 'folderUrl', row.criterionLink);
      const match = rawIndicator.match(/^([A-Za-z0-9]+(?:-[A-Za-z0-9]+)*)\s*[-–—]\s*(.+)$/);
      const parsedCode = match?.[1] || `STD-${stableId('x', `${areaTitle}|${criterionTitle}|${rawIndicator}`).slice(2)}`;
      const title = match?.[2]?.trim() || rawIndicator;
      const currentIndicator = criterion.indicators.find(indicator => indicator.code === parsedCode);
      if (currentIndicator) {
        if (currentIndicator.title !== title) { currentIndicator.title = title; result.updated += 1; }
        else result.skipped += 1;
        setImportedLink(currentIndicator, 'folderUrl', row.indicatorLink);
        const evidenceName = String(row.evidenceName || row.evidenceCode || '').trim();
        if (evidenceName) {
          let evidence = currentIndicator.files.find(file => (row.evidenceCode && file.code === row.evidenceCode) || file.name === evidenceName);
          if (!evidence) { evidence = { id: stableId('import-evidence', `${parsedCode}|${row.evidenceCode || evidenceName}`), code: String(row.evidenceCode || '').trim(), name: evidenceName, type: String(row.evidenceType || 'رابط').trim() || 'رابط', url: '', links: {}, scopeKeys: [scope] }; while (currentIndicator.files.some(file => file.id === evidence.id)) evidence.id = uid('e'); currentIndicator.files.push(evidence); result.evidence += 1; }
          else { if (row.evidenceType && evidence.type !== row.evidenceType) { evidence.type = row.evidenceType; result.evidenceUpdated += 1; } if (!Array.isArray(evidence.scopeKeys)) evidence.scopeKeys = []; if (!evidence.scopeKeys.includes(scope)) evidence.scopeKeys.push(scope); }
          if (row.evidenceLink) setImportedLink(evidence, 'url', row.evidenceLink);
        }
        return;
      }
      const existing = catalog.areas.flatMap(item => item.criteria.flatMap(entry => entry.indicators)).find(indicator => indicator.code === parsedCode);
      if (existing) {
        if (existing.title !== title) { existing.title = title; result.updated += 1; }
        else result.skipped += 1;
        setImportedLink(existing, 'folderUrl', row.indicatorLink);
        return;
      }
      criterion.indicators.push({ code: parsedCode, title, description: '', folderUrl: '', links: {}, files: [] });
      setImportedLink(criterion.indicators[criterion.indicators.length - 1], 'folderUrl', row.indicatorLink);
      const createdIndicator = criterion.indicators[criterion.indicators.length - 1];
      const evidenceName = String(row.evidenceName || row.evidenceCode || '').trim();
      if (evidenceName) { const evidence = { id: stableId('import-evidence', `${parsedCode}|${row.evidenceCode || evidenceName}`), code: String(row.evidenceCode || '').trim(), name: evidenceName, type: String(row.evidenceType || 'رابط').trim() || 'رابط', url: '', links: {}, scopeKeys: [scope] }; createdIndicator.files.push(evidence); if (row.evidenceLink) setImportedLink(evidence, 'url', row.evidenceLink); result.evidence += 1; }
      result.indicators += 1;
    });
  });
  if (result.areas || result.criteria || result.indicators || result.evidence || result.evidenceUpdated || result.updated || result.removed) commit();
  return result;
}
export function removeItem(key) {
  if (!guardAdmin()) return false;
  let hit = locate(key);
  if (!hit && key.startsWith('area:')) {
    const item = catalog.areas.find(area => area.id === key.slice(5));
    if (item) hit = { item, list: catalog.areas };
  }
  if (!hit) return false;
  hit.list.splice(hit.list.indexOf(hit.item), 1);
  commit(); return true;
}
export function updateIdentity({ vision, mission, goals }) {
  if (!guardAdmin()) return false;
  catalog.identity = { ...defaultIdentity, ...(catalog.identity || {}), vision: String(vision || '').trim(), mission: String(mission || '').trim(), goals: (goals || []).map(g => String(g).trim()).filter(Boolean) };
  commit(); return true;
}
export function updatePortalData(fields) {
  if (!guardAdmin()) return false;
  const current = { ...defaultIdentity, ...(catalog.identity || {}) };
  ['portalName', 'portalSubtitle', 'motto', 'academicYear', 'heroTitle', 'heroHighlight', 'heroDescription', 'welcomeTitle', 'welcomeText'].forEach(name => {
    if (typeof fields?.[name] === 'string') current[name] = fields[name].trim();
  });
  if (!current.portalName || !current.portalSubtitle || !current.welcomeTitle || !current.welcomeText) return false;
  catalog.identity = current;
  commit(); return true;
}

/* ───────────── نسخة احتياطية ───────────── */
export function exportCatalog() { return { format: 'tis-accreditation', version: 4, ...JSON.parse(JSON.stringify(catalog)) }; }
// يدعم ملف النسخة الاحتياطية الحالي (استبدال كامل) والصيغة القديمة (روابط فقط)
export function importCatalog(json) {
  if (!guardAdmin()) return 0;
  if (Array.isArray(json?.areas)) {
    catalog = normalizeCatalog({ identity: json.identity || catalog.identity, departments: json.departments, areas: json.areas, adminRecords: json.adminRecords || catalog.adminRecords });
    commit();
    return allIndicators().length + data.length;
  }
  let count = 0;
  const set = (key, raw) => { const url = normalizeUrl(raw); const hit = locate(key); if (url && hit) { setLinkValue(hit.item, hit.kind === 'evidence' ? 'url' : 'folderUrl', url); count++; } };
  Object.entries(json?.areas || {}).forEach(([id, v]) => set(keys.area(id), v?.folderUrl));
  Object.entries(json?.criteria || {}).forEach(([id, v]) => set(keys.criterion(id), v?.folderUrl));
  Object.entries(json?.indicators || {}).forEach(([code, v]) => set(keys.indicator(code), v?.folderUrl));
  Object.entries(json?.evidence || {}).forEach(([code, items]) => Object.entries(items || {}).forEach(([name, raw]) => {
    const hit = allIndicators().find(x => x.indicator.code === code)?.indicator.files.find(f => f.name === name);
    if (hit) set(keys.evidence(code, hit.id), raw);
  }));
  if (count) commit();
  return count;
}

export function coverage() {
  const has = v => Boolean(v && String(v).trim());
  const folders = [...data.map(a => effectiveLink(keys.area(a.id))), ...allCriteria().map(c => effectiveLink(keys.criterion(c.criterion.id))), ...allIndicators().map(i => effectiveLink(keys.indicator(i.indicator.code)))];
  const evidence = allEvidence();
  const total = folders.length + evidence.length;
  const evidenceLinks = evidence.map(e => effectiveLink(e.file.key));
  const linked = folders.filter(has).length + evidenceLinks.filter(has).length;
  return { total, linked, evidenceTotal: evidence.length, evidenceLinked: evidenceLinks.filter(has).length };
}

rebuild();
