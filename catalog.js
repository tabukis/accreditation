// التحقق من بيانات الكتالوج وتنظيفها قبل حفظها. الخادم لا يثق بأي بيانات قادمة من المتصفح.
import { cloneDepartments } from '../src/organization.js';
import { sanitizeRichText } from '../src/rich-text.js';
export const COLORS = ['coral', 'blue', 'gold', 'green'];
const FEATURED_COLORS = ['teal', 'orange', 'blue', 'green', 'violet', 'gold'];
const FEATURED_FRAMES = ['solid', 'soft', 'dashed'];
const FEATURED_ICONS = ['leadership', 'learning', 'environment', 'target', 'shield', 'folder', 'file', 'eye'];
const ID_RE = /^[A-Za-z0-9_-]{1,48}$/;
const SCOPE_RE = /^[A-Za-z0-9_-]{1,48}(?::[A-Za-z0-9_-]{1,48})?$/;
const MAX_BYTES = 900 * 1024;

class Invalid extends Error {}
const fail = msg => { throw new Invalid(msg); };

const text = (value, max, { required = false, field = 'حقل' } = {}) => {
  if (value === undefined || value === null) value = '';
  if (typeof value !== 'string') fail(`${field}: قيمة غير صالحة`);
  const clean = value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim();
  if (required && !clean) fail(`${field}: مطلوب`);
  if (clean.length > max) fail(`${field}: أطول من المسموح (${max})`);
  return clean;
};

const visibleRichText = value => String(value)
  .replace(/<[^>]*>/g, '')
  .replace(/&nbsp;|&#160;/gi, ' ')
  .replace(/&amp;/gi, '&')
  .replace(/&lt;/gi, '<')
  .replace(/&gt;/gi, '>')
  .replace(/&quot;|&#34;/gi, '"')
  .replace(/&#39;|&apos;/gi, "'");

const richText = (value, max, field) => {
  const clean = sanitizeRichText(value);
  if (visibleRichText(clean).length > max) fail(`${field}: أطول من المسموح (${max})`);
  return clean;
};

function url(value, field) {
  const v = text(value, 2000, { field });
  if (!v) return '';
  let u;
  try { u = new URL(v); } catch { fail(`${field}: رابط غير صالح`); }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') fail(`${field}: يجب أن يبدأ الرابط بـ https://`);
  if (u.username || u.password) fail(`${field}: لا تضع بيانات دخول داخل الرابط`);
  return v;
}

function id(value, seen, field) {
  if (typeof value !== 'string' || !ID_RE.test(value)) fail(`${field}: معرّف غير صالح`);
  if (seen.has(value)) fail(`${field}: معرّف مكرر (${value})`);
  seen.add(value);
  return value;
}

const list = (value, max, field) => {
  if (!Array.isArray(value)) fail(`${field}: قائمة غير صالحة`);
  if (value.length > max) fail(`${field}: عدد العناصر أكبر من المسموح`);
  return value;
};

function scopeList(value, validScopes, field) {
  if (value === undefined) return undefined;
  if (!Array.isArray(value) || value.length > 40) fail(`${field}: قائمة سياقات غير صالحة`);
  const clean = [...new Set(value)];
  clean.forEach(scope => { if (!SCOPE_RE.test(scope) || !validScopes.has(scope)) fail(`${field}: سياق غير صالح`); });
  return clean;
}

function scopedLinks(value, legacyValue, field, property, fallbackScope, validScopes, firstStageScopes = new Map()) {
  const source = value === undefined ? {} : value;
  if (!source || typeof source !== 'object' || Array.isArray(source)) fail(`${field}: خريطة غير صالحة`);
  const entries = Object.entries(source);
  if (entries.length > 40) fail(`${field}: عدد السياقات أكبر من المسموح`);
  const clean = {};
  entries.sort(([a], [b]) => Number(a.includes(':')) - Number(b.includes(':'))).forEach(([scope, record]) => {
    if (!SCOPE_RE.test(scope) || !validScopes.has(scope)) fail(`${field}: سياق غير صالح`);
    if (!record || typeof record !== 'object' || Array.isArray(record)) fail(`${field}: قيمة سياق غير صالحة`);
    const target = firstStageScopes.get(scope) || scope;
    clean[target] = { [property]: url(record[property], `${field} — ${scope}`) };
  });
  // الروابط القديمة تُحفظ في أول قسم مرة واحدة بدل تكرارها في جميع السياقات.
  if (!entries.length && legacyValue) clean[fallbackScope] = { [property]: url(legacyValue, `${field} — ${fallbackScope}`) };
  return clean;
}

export function sanitizeCatalog(input) {
  try {
    if (!input || typeof input !== 'object') fail('بيانات غير صالحة');
    const departmentSource = Array.isArray(input.departments) && input.departments.length ? input.departments : cloneDepartments();
    const departmentIds = new Set(); const stageIds = new Set();
    const departments = list(departmentSource, 8, 'الأقسام').map(department => {
      if (!department || typeof department !== 'object') fail('قسم غير صالح');
      return {
        id: id(department.id, departmentIds, 'القسم'),
        title: text(department.title, 100, { required: true, field: 'اسم القسم' }), visible: department.visible !== false,
        stages: list(department.stages ?? [], 20, 'المراحل الدراسية').map(stage => {
          if (!stage || typeof stage !== 'object') fail('مرحلة دراسية غير صالحة');
          return {
            id: id(stage.id, stageIds, 'المرحلة الدراسية'),
            title: text(stage.title, 100, { required: true, field: 'اسم المرحلة الدراسية' }), visible: stage.visible !== false
          };
        })
      };
    });
    if (!departments.length) fail('يجب إضافة قسم واحد على الأقل');
    const validScopes = new Set(departments.flatMap(department => [department.id, ...department.stages.map(stage => `${department.id}:${stage.id}`)]));
    const fallbackScope = departments[0].id;
    const firstStageScopes = new Map(departments.filter(department => department.stages.length).map(department => [department.id, `${department.id}:${department.stages[0].id}`]));
    const areaIds = new Set(); const critIds = new Set(); const codes = new Set();
    const areas = list(input.areas, 12, 'المجالات').map((a, ai) => {
      if (!a || typeof a !== 'object') fail('مجال غير صالح');
      const color = COLORS.includes(a.color) ? a.color : COLORS[ai % COLORS.length];
      const areaScopes = scopeList(a.scopeKeys, validScopes, 'نطاق المجال');
      return {
        id: id(a.id, areaIds, 'المجال'), number: text(a.number, 4, { field: 'رقم المجال' }),
        title: text(a.title, 120, { required: true, field: 'اسم المجال' }), short: text(a.short, 300, { field: 'وصف المجال' }),
        color, ...(areaScopes ? { scopeKeys: areaScopes } : {}), folderUrl: '', links: scopedLinks(a.links, a.folderUrl, 'روابط المجال', 'folderUrl', fallbackScope, validScopes, firstStageScopes),
        criteria: list(a.criteria ?? [], 40, 'المعايير').map(c => {
          if (!c || typeof c !== 'object') fail('معيار غير صالح');
          return {
            id: id(c.id, critIds, 'المعيار'), title: text(c.title, 160, { required: true, field: 'اسم المعيار' }),
            description: text(c.description, 600, { field: 'وصف المعيار' }), folderUrl: '', links: scopedLinks(c.links, c.folderUrl, 'روابط المعيار', 'folderUrl', fallbackScope, validScopes, firstStageScopes),
            indicators: list(c.indicators ?? [], 60, 'المؤشرات').map(i => {
              if (!i || typeof i !== 'object') fail('مؤشر غير صالح');
              const fileIds = new Set();
              return {
                code: id(i.code, codes, 'رمز المؤشر'), title: text(i.title, 200, { required: true, field: 'اسم المؤشر' }),
                description: text(i.description, 600, { field: 'وصف المؤشر' }), folderUrl: '', links: scopedLinks(i.links, i.folderUrl, 'روابط المؤشر', 'folderUrl', fallbackScope, validScopes, firstStageScopes),
                files: list(i.files ?? [], 80, 'الشواهد').map(f => {
                  if (!f || typeof f !== 'object') fail('شاهد غير صالح');
                  const fileScopes = scopeList(f.scopeKeys, validScopes, 'نطاق الشاهد');
                  return { id: id(f.id, fileIds, 'الشاهد'), code: text(f.code, 48, { field: 'رمز الشاهد' }), name: text(f.name, 200, { required: true, field: 'اسم الشاهد' }), type: text(f.type, 30, { field: 'نوع الشاهد' }) || 'رابط', url: '', ...(fileScopes ? { scopeKeys: fileScopes } : {}), links: scopedLinks(f.links, f.url, 'روابط الشاهد', 'url', fallbackScope, validScopes, firstStageScopes) };
                })
              };
            })
          };
        })
      };
    });
    const idn = input.identity && typeof input.identity === 'object' ? input.identity : {};
    const identity = {
      portalName: text(idn.portalName, 120, { field: 'اسم البوابة' }), portalSubtitle: text(idn.portalSubtitle, 160, { field: 'العنوان الفرعي للبوابة' }),
      motto: richText(idn.motto, 200, 'العبارة العلوية'), academicYear: text(idn.academicYear, 40, { field: 'العام الدراسي' }),
      heroTitle: richText(idn.heroTitle, 200, 'عنوان الواجهة'), heroHighlight: richText(idn.heroHighlight, 200, 'العبارة المميزة'), heroDescription: richText(idn.heroDescription, 600, 'وصف الواجهة'),
      welcomeTitle: richText(idn.welcomeTitle, 200, 'عنوان الترحيب'), welcomeText: richText(idn.welcomeText, 600, 'رسالة الترحيب'),
      vision: text(idn.vision, 600, { field: 'الرؤية' }), mission: text(idn.mission, 1200, { field: 'الرسالة' }),
      goals: list(idn.goals ?? [], 20, 'الأهداف').map(g => text(g, 300, { required: true, field: 'هدف' }))
    };
    const recordIds = new Set();
    const adminRecords = list(input.adminRecords ?? [], 100, 'السجلات الإدارية').map(record => {
      if (!record || typeof record !== 'object') fail('سجل إداري غير صالح');
      const recordScopes = scopeList(record.scopeKeys, validScopes, 'نطاق السجل الإداري');
      return { id: id(record.id, recordIds, 'السجل الإداري'), name: text(record.name, 200, { required: true, field: 'اسم السجل' }), code: text(record.code, 48, { field: 'رمز السجل' }), description: text(record.description, 600, { field: 'وصف السجل' }), responsible: text(record.responsible, 160, { field: 'اسم المسؤول' }), color: text(record.color || 'violet', 30, { field: 'لون السجل' }), ...(recordScopes ? { scopeKeys: recordScopes } : {}), folderUrl: '', links: scopedLinks(record.links, record.folderUrl, 'روابط السجل الإداري', 'folderUrl', fallbackScope, validScopes, firstStageScopes) };
    });
    const featuredIds = new Set();
    const featuredSections = list(input.featuredSections ?? [], 30, 'الأقسام المميزة').map(section => {
      if (!section || typeof section !== 'object') fail('قسم مميز غير صالح');
      const sectionId = id(section.id, featuredIds, 'معرّف القسم المميز');
      const sectionScopes = scopeList(section.scopeKeys, validScopes, 'نطاق القسم المميز');
      const itemIds = new Set();
      const items = list(section.items ?? [], 100, 'عناصر القسم المميز').map(item => {
        if (!item || typeof item !== 'object') fail('عنصر قسم مميز غير صالح');
        return { id: id(item.id, itemIds, 'معرّف عنصر القسم المميز'), name: text(item.name, 200, { required: true, field: 'اسم عنصر القسم المميز' }), type: text(item.type, 40, { field: 'نوع عنصر القسم المميز' }) || 'رابط', description: text(item.description, 600, { field: 'وصف عنصر القسم المميز' }), url: url(item.url, 'رابط عنصر القسم المميز') };
      });
      return { id: sectionId, title: text(section.title, 160, { required: true, field: 'اسم القسم المميز' }), description: text(section.description, 600, { field: 'وصف القسم المميز' }), icon: FEATURED_ICONS.includes(section.icon) ? section.icon : 'learning', color: FEATURED_COLORS.includes(section.color) ? section.color : 'teal', frame: FEATURED_FRAMES.includes(section.frame) ? section.frame : 'solid', visible: section.visible !== false, ...(sectionScopes ? { scopeKeys: sectionScopes } : {}), items };
    });
    const clean = { identity, departments, areas, adminRecords, featuredSections };
    if (Buffer.byteLength(JSON.stringify(clean)) > MAX_BYTES) fail('حجم البيانات أكبر من المسموح');
    return { ok: true, data: clean };
  } catch (error) {
    if (error instanceof Invalid) return { ok: false, error: error.message };
    throw error;
  }
}
