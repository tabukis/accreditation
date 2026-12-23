import * as store from './store.js';
import * as directFiles from './direct-files.js';
import { analyzeLink, escapeHtml as h } from './links.js';
import { ico, areaIco, pad, norm, state } from './ui.js';
import { sanitizeRichText } from './rich-text.js';

const typeLabel = t => h(t || 'رابط');
const rich = value => sanitizeRichText(value);

/* زر رابط: يفتح العارض، وفي وضع التحرير يظهر قلم التعديل بجواره */
export function linkBtn(key, url, label, { compact = false, kind = '' } = {}) {
  const info = analyzeLink(store.effectiveLink(key));
  const pen = state.edit ? `<button type="button" class="pen" data-edit-link="${h(key)}" aria-label="تعديل الرابط: ${h(label)}" title="تعديل الرابط">${ico('link')}</button>` : '';
  if (info.valid) {
    return `<span class="link-group"><button type="button" class="link-btn has-link ${info.provider}${compact ? ' compact' : ''}" data-open="${h(key)}" title="${h(info.providerLabel)}">${ico('folder')}<span class="lb-text">${h(label)}</span><i class="prov">${h(info.providerLabel)}</i>${ico('ext', 'lb-ext')}</button><button type="button" class="qr-mini" data-qr-link="${h(store.effectiveLink(key))}" data-qr-name="${h(label)}" aria-label="استخراج QR: ${h(label)}" title="استخراج QR">${ico('qr')}</button>${pen}</span>`;
  }
  const hint = state.edit ? 'إضافة رابط' : 'الرابط غير مضاف';
  return `<span class="link-group"><${state.edit ? `button type="button" data-edit-link="${h(key)}"` : 'span'} class="link-btn empty${compact ? ' compact' : ''}">${ico('folder')}<span class="lb-text">${h(label)}</span><i class="prov">${hint}</i></${state.edit ? 'button' : 'span'}></span>`;
}

/* أدوات المشرف لكل عنصر: تعديل البيانات وحذف العنصر */
function tools(key, what) {
  if (!state.edit) return '';
  return `<span class="item-tools"><button type="button" class="pen" data-edit-item="${h(key)}" aria-label="تعديل ${h(what)}" title="تعديل ${h(what)}">${ico('pencil')}</button><button type="button" class="pen danger" data-delete-item="${h(key)}" aria-label="حذف ${h(what)}" title="حذف ${h(what)}">${ico('trash')}</button></span>`;
}
/* ───────────── الرأس وشريط التحرير ───────────── */
export function motto() {
  const identity = store.identity();
  const star = '<svg class="motto-star" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l2.4 6.6L21 11l-6.6 2.4L12 20l-2.4-6.6L3 11l6.6 2.4z" fill="currentColor"/></svg>';
  return `<div class="motto" role="note"><span class="motto-line"></span>${star}<p><span>${rich(identity.motto)}</span></p>${star}<span class="motto-line"></span></div>`;
}

function adminActions() {
  if (!store.session.admin) return `<button type="button" class="btn-login" data-action="open-login">${ico('lock')}<span>دخول المشرف</span></button>`;
  return `<button type="button" class="btn-edit ${state.edit ? 'on' : ''}" data-action="toggle-edit">${ico(state.edit ? 'check' : 'pencil')}<span>${state.edit ? 'إنهاء التحرير' : 'وضع التحرير'}</span></button><button type="button" class="btn-logout" data-action="logout" aria-label="تسجيل الخروج" title="تسجيل الخروج">${ico('logout')}</button>`;
}
function contextNav() {
  const departments = store.session.admin ? store.departments() : store.visibleDepartments(); const context = store.browseContext();
  const selected = departments.find(d => d.id === context.departmentId) || departments[0];
  return `<nav class="context-nav" aria-label="اختيار القسم والمرحلة">
    <label class="context-select"><span>القسم</span><select data-context="department" aria-label="القسم">${departments.map(d => `<option value="${h(d.id)}"${d.id === selected?.id ? ' selected' : ''}>${h(d.title)}</option>`).join('')}</select></label>
    <label class="context-select"><span>المرحلة</span><select data-context="stage" aria-label="المرحلة الدراسية"${selected?.stages?.length ? '' : ' disabled'}>${(selected?.stages || []).map(s => `<option value="${h(s.id)}"${s.id === context.stageId ? ' selected' : ''}>${h(s.title)}</option>`).join('')}</select></label>
  </nav>`;
}
export function topbar() {
  const identity = store.identity();
  return `<header class="topbar"><div class="topbar-inner">
    <a class="brand" href="#/" aria-label="الرئيسية"><img class="school-logo" src="/assets/school-logo.png" alt="${h(identity.portalName)}"><div><b>${h(identity.portalName)}</b><span>${h(identity.portalSubtitle)}</span></div></a>
    ${contextNav()}
    <button type="button" class="search-trigger" data-action="open-search">${ico('search')}<span>ابحث في المجالات والمعايير والمؤشرات والشواهد</span><kbd>/</kbd></button>
    <div class="topbar-actions"><button type="button" class="visitor-chip" data-action="set-visitor-name">${ico('user')}<span>${store.visitorName() ? h(store.visitorName()) : 'اسم الزائر'}</span></button>${adminActions()}</div>
  </div></header>`;
}

export function editBar() {
  return `<div class="edit-bar"><div class="edit-bar-inner">
    <div class="edit-title">${ico('shield')}<div><b>وضع المشرف${store.session.name ? ` — ${h(store.session.name)}` : ''}</b><span>السياق الحالي للروابط: ${h(store.contextLabel())} — تُحفظ التغييرات فورًا وتظهر لجميع الزوار.</span></div></div>
    <div class="edit-actions">
      <button type="button" data-action="manage-organization">${ico('learning')} إدارة الأقسام والمراحل</button>
      <button type="button" data-action="manage-featured">${ico('folder')} الأقسام المميزة</button>
      <button type="button" data-action="visitor-activity">${ico('chart')} نشاط الزائرين</button>
      <button type="button" data-action="add-content">${ico('plus')} إضافة محتوى</button>
      <button type="button" data-action="import-xlsx">${ico('upload')} استيراد Excel</button>
      <button type="button" data-action="transfer">${ico('download')} نسخة احتياطية</button>
      <button type="button" data-action="logout">${ico('logout')} خروج</button>
    </div>
  </div></div>`;
}
/* ───────────── الصفحة الرئيسية ───────────── */
function counts() {
  const data = store.data;
  const indicators = store.allIndicators().length;
  const direct = store.allIndicators().reduce((sum, { indicator }) => sum + directFiles.forIndicator(indicator.code).length, 0);
  return { areas: data.length, criteria: store.allCriteria().length, indicators, evidence: store.allEvidence().length + direct };
}

function ring(pct) {
  const r = 38; const c = 2 * Math.PI * r;
  return `<svg class="ring" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="${r}" class="ring-bg"/><circle cx="50" cy="50" r="${r}" class="ring-fg" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${(c * (1 - pct / 100)).toFixed(1)}"/></svg>`;
}

function identitySection() {
  const identity = store.identity();
  const g = identity.goals.map((t, i) => `<li class="goal reveal" style="--i:${i}"><span class="goal-no">${String(i + 1).padStart(2, '0')}</span><p>${h(t)}</p></li>`).join('');
  return `<section id="identity" class="section identity">
    <div class="section-head"><div><span class="kicker">هويتنا</span><h2>رؤيتنا ورسالتنا وأهدافنا</h2><p>ما نسعى إليه في مدارس تبوك العالمية، وما نلتزم به في كل ما نقدمه.</p></div>${state.edit ? `<button type="button" class="btn-ghost sm" data-action="edit-identity">${ico('pencil')} تعديل الرؤية والرسالة والأهداف</button>` : ''}</div>
    <div class="vm-grid">
      <article class="vm-card vision reveal"><span class="vm-icon">${ico('eye')}</span><h3>الرؤية</h3><p>${h(identity.vision)}</p></article>
      <article class="vm-card mission reveal"><span class="vm-icon">${ico('target')}</span><h3>الرسالة</h3><p>${h(identity.mission)}</p></article>
    </div>
    <div class="goals-head"><h3>أهداف المدرسة</h3><span></span></div>
    <ol class="goals-grid">${g}</ol>
  </section>`;
}

function administrativeRecordsSection() {
  const records = store.allAdministrativeRecords();
  const linked = records.filter(record => Boolean(store.effectiveLink(store.keys.record(record.id)))).length;
  const statPanel = `<div class="admin-record-stats"><div class="admin-record-stat"><b>${records.length}</b><span>سجلًا إداريًا</span></div><div class="admin-record-stat"><b>${linked}</b><span>روابط السجل</span></div><div class="admin-record-report-actions"><button type="button" class="btn-ghost sm" data-action="open-admin-report">${ico('chart')} عرض التقرير</button><button type="button" class="pdf-btn admin-pdf-btn" data-action="export-admin-pdf">${ico('pdf')}<span>تصدير التقرير PDF</span></button></div></div>`;
  return `<section id="administrative-records" class="section admin-records-section"><div class="section-head"><div><span class="kicker">السجلات الإدارية</span><h2>مكتبة السجلات والمسؤوليات</h2><p>قسم مستقل للسجلات الإدارية، يعرض ما يخص القسم والمرحلة المحددين فقط.</p></div><div class="admin-records-head-actions">${state.edit ? `<button type="button" class="btn-primary sm" data-add="record">${ico('plus')} إضافة سجل</button>` : ''}</div></div>${statPanel}<div class="admin-records-grid">${records.length ? records.map(record => `<article class="admin-record-card ${h(record.color || 'violet')} reveal"><div class="admin-record-top"><span class="admin-record-icon">${ico('shield')}</span>${record.code ? `<b dir="ltr">${h(record.code)}</b>` : ''}${tools(store.keys.record(record.id), 'السجل الإداري')}</div><h3>${h(record.name)}</h3><p>${h(record.description || 'سجل إداري معتمد للمدرسة.')}</p><div class="admin-record-meta"><span>${ico('user')} ${h(record.responsible || 'المسؤول غير محدد')}</span></div><div class="admin-record-actions">${linkBtn(store.keys.record(record.id), record.folderUrl, 'فتح السجل', { compact: true })}</div></article>`).join('') : '<div class="empty-note">لا توجد سجلات إدارية مضافة لهذا السياق بعد.</div>'}</div></section>`;
}

const featuredIconForType = type => type === 'فيديو' || String(type).startsWith('video/') ? 'eye' : type === 'رابط' ? 'link' : type === 'صورة' || String(type).startsWith('image/') ? 'target' : 'file';
function featuredItemView(item) {
  if (item.local) return `<button type="button" class="featured-item" data-featured-local-open="${h(item.id)}"><span class="featured-item-icon">${ico(featuredIconForType(item.type))}</span><span class="featured-item-copy"><b>${h(item.name)}</b><small>ملف محلي في هذا المتصفح</small></span><span class="featured-type">${h(item.type || 'ملف')}</span>${ico('ext', 'featured-ext')}</button>`;
  return `<a class="featured-item" href="${h(item.url)}" target="_blank" rel="noopener noreferrer"><span class="featured-item-icon">${ico(featuredIconForType(item.type))}</span><span class="featured-item-copy"><b>${h(item.name)}</b>${item.description ? `<small>${h(item.description)}</small>` : ''}</span><span class="featured-type">${typeLabel(item.type)}</span>${ico('ext', 'featured-ext')}</a>`;
}
function featuredSectionsSection() {
  const sections = store.featuredSections().filter(section => state.edit || section.visible !== false);
  if (!sections.length) return state.edit ? `<section class="section featured-empty"><div class="section-head"><div><span class="kicker">مساحة المدرسة</span><h2>الأقسام المميزة</h2><p>أضف مكتبة الهيئة الإدارية أو الكنترول أو المعامل والروبوتكس من لوحة المشرف.</p></div><button type="button" class="btn-primary sm" data-action="manage-featured">${ico('plus')} إضافة قسم مميز</button></div></section>` : '';
  return `<section id="featured-sections" class="section featured-sections"><div class="section-head"><div><span class="kicker">مساحة المدرسة</span><h2>أقسام تميز مدارسنا</h2><p>مكتبات ومرافق وبرامج مدرسية مختارة، للوصول السريع إلى الملفات والفيديوهات والروابط.</p></div>${state.edit ? `<button type="button" class="btn-primary sm" data-action="manage-featured">${ico('pencil')} إدارة الأقسام المميزة</button>` : ''}</div><div class="featured-grid">${sections.map((section, index) => { const localItems = directFiles.forFeatured(section.id).map(file => ({ ...file, local: true })); const items = [...section.items, ...localItems]; return `<article class="featured-card feature-${h(section.color)} frame-${h(section.frame)}${section.visible === false ? ' is-hidden-feature' : ''} reveal" style="--i:${index}"><div class="featured-card-head"><span class="featured-icon">${ico(section.icon)}</span><span class="featured-count">${items.length} عناصر${section.visible === false ? ' • مخفي' : ''}</span></div><h3>${h(section.title)}</h3>${section.description ? `<p>${h(section.description)}</p>` : ''}<div class="featured-items">${items.map(featuredItemView).join('') || '<span class="featured-empty-note">ستضاف الملفات والروابط هنا قريبًا.</span>'}</div></article>`; }).join('')}</div></section>`;
}

export function homeView() {
  const identity = store.identity();
  const s = counts(); const cov = store.coverage();
  const pct = cov.total ? Math.round(cov.linked / cov.total * 100) : 0;
  return `
  <section class="hero reveal">
    <div class="hero-copy">
      <div class="eyebrow">العام الدراسي ${h(identity.academicYear)} <span>•</span> ${h(store.contextLabel())}</div>
      <h1>${rich(identity.heroTitle || 'الاعتماد المدرسي،')}<br><em>${rich(identity.heroHighlight || 'بوضوح في كل خطوة.')}</em></h1>
      <p>${rich(identity.heroDescription || 'مساحة واحدة تجمع المجالات والمعايير والمؤشرات والشواهد، لتصل إلى المجلد أو الملف الذي تبحث عنه بنقرة واحدة.')}</p>
      <div class="welcome-note"><span class="welcome-mark">✦</span><div><strong>${rich(identity.welcomeTitle)}</strong><span>${rich(identity.welcomeText)}</span></div></div>
      <div class="hero-actions"><a class="btn-primary" href="#areas" data-action="scroll-areas">استعرض المجالات ${ico('arrow')}</a><a class="btn-ghost" href="#identity" data-action="scroll-identity">${ico('eye')} رؤيتنا وأهدافنا</a><button type="button" class="btn-ghost" data-action="open-search">${ico('search')} بحث سريع</button><button type="button" class="btn-ghost" data-action="show-guide">${ico('info')} كيف أستخدم البوابة؟</button></div>
    </div>
    <div class="hero-panel">
      <div class="stat-grid">
        <div class="stat"><b data-count="${s.areas}">${s.areas}</b><span>مجالات رئيسية</span></div>
        <div class="stat"><b data-count="${s.criteria}">${s.criteria}</b><span>معايير</span></div>
        <div class="stat"><b data-count="${s.indicators}">${s.indicators}</b><span>مؤشرات</span></div>
        <div class="stat"><b data-count="${s.evidence}">${s.evidence}</b><span>شواهد</span></div>
      </div>
      <div class="coverage"><div class="ring-wrap">${ring(pct)}<b>${pct}%</b></div><div><strong>الروابط المضافة</strong><span>${cov.linked} من ${cov.total} رابطًا</span><small>مجلدات المجالات والمعايير والمؤشرات وملفات الشواهد</small></div></div>
    </div>
  </section>

  ${identitySection()}

  ${featuredSectionsSection()}

  <section id="areas" class="section">
    <div class="section-head"><div><span class="kicker">مسار الاعتماد</span><h2>اختر مجالًا للبدء</h2><p>افتح المجال للوصول إلى معاييره ومؤشراته وشواهده، أو اعرض المعايير سريعًا من البطاقة.</p></div>${state.edit ? `<button type="button" class="btn-primary sm" data-add="area">${ico('plus')} إضافة مجال</button>` : ''}</div>
    <div class="areas-grid">${store.data.map(areaCard).join('')}</div>
  </section>
  ${chartSection(s)}
  ${administrativeRecordsSection()}`;
}

function areaCard(area, idx) {
  const indicators = area.criteria.flatMap(c => c.indicators);
  const evidence = indicators.reduce((sum, i) => sum + store.visibleEvidence(i).length + directFiles.forIndicator(i.code).length, 0);
  const open = state.expandedAreas[area.id] ? ' open' : '';
  return `<article class="area-card ${h(area.color || 'blue')} reveal" style="--i:${idx}">
    <div class="area-top"><span class="area-number">${h(area.number)}</span><span class="area-icon">${areaIco(area.id)}</span>${tools(store.keys.area(area.id), 'المجال')}</div>
    <h3>${h(area.title)}</h3><p>${h(area.short)}</p>
    <div class="area-meta"><span><b>${area.criteria.length}</b> معايير</span><span><b>${indicators.length}</b> مؤشرات</span><span><b>${evidence}</b> شواهد</span></div>
    <div class="area-actions"><a class="btn-primary sm" href="#/area/${h(area.id)}">فتح المجال ${ico('arrow')}</a>${linkBtn(store.keys.area(area.id), area.folderUrl, 'مجلد المجال', { compact: true })}</div>
    <button type="button" class="area-toggle" data-toggle-area="${h(area.id)}" aria-expanded="${!!open}"><span>المعايير والمؤشرات</span>${ico('chevron', 'chev')}</button>
    <div class="accordion${open}"><div class="accordion-inner"><div class="mini-list">${area.criteria.map(c => `<div class="mini-criterion"><div class="mini-head"><a href="#/area/${h(area.id)}/${h(c.id)}"><strong>${h(c.title)}</strong><small>${h(c.description)}</small></a>${linkBtn(store.keys.criterion(c.id), c.folderUrl, 'مجلد المعيار', { compact: true })}</div><div class="chips">${c.indicators.map(i => `<a class="chip" href="#/area/${h(area.id)}/${h(i.code)}"><b>${h(i.code)}</b> ${h(i.title)}</a>`).join('')}</div></div>`).join('')}</div></div></div>
  </article>`;
}

function chartSection(s) {
  const data = store.data;
  const counts = data.map(a => a.criteria.flatMap(c => c.indicators).length);
  const max = Math.max(...counts, 1);
  return `<section class="section chart-section reveal"><div class="chart-head"><div><span class="kicker">لوحة إحصائية</span><h2>توزيع المؤشرات حسب المجالات</h2><p>عرض وصفي لهيكل البوابة، وليس تقييمًا للإنجاز.</p></div><div class="chart-actions"><div class="chart-total"><b>${s.indicators}</b><span>مؤشرًا</span></div><button type="button" class="btn-ghost sm" data-action="open-report">${ico('chart')}<span>عرض التقرير</span></button><button type="button" class="pdf-btn" data-action="export-pdf">${ico('pdf')}<span>تصدير التقرير PDF</span></button></div></div>
  <div class="chart-bars">${data.map((a, i) => `<div class="chart-row"><div class="chart-label"><span>${h(a.title)}</span><b>${counts[i]}</b></div><div class="chart-track"><i class="chart-fill ${h(a.color || 'blue')}" style="width:${Math.round(counts[i] / max * 100)}%"></i></div></div>`).join('')}</div></section>`;
}

/* ───────────── صفحة المجال ───────────── */
export function areaView(area) {
  const indicators = area.criteria.flatMap(c => c.indicators);
  const evidence = indicators.reduce((sum, i) => sum + store.visibleEvidence(i).length + directFiles.forIndicator(i.code).length, 0);
  return `<div class="${h(area.color || 'blue')}">
  <nav class="breadcrumb" aria-label="مسار التنقل"><a href="#/">${ico('home')} الرئيسية</a><span>/</span><b>${h(area.title)}</b></nav>
  <div class="area-tabs reveal">${store.data.map(a => `<a class="area-tab ${h(a.color || 'blue')}${a.id === area.id ? ' active' : ''}" href="#/area/${h(a.id)}">${areaIco(a.id)}<span>${h(a.title)}</span></a>`).join('')}</div>
  <section class="area-hero ${h(area.color || 'blue')} reveal">
    <div class="area-hero-icon">${areaIco(area.id)}</div>
    <div class="area-hero-copy"><span class="kicker">المجال ${h(area.number)}</span><h1>${h(area.title)}</h1><p>${h(area.short)}</p>
      <div class="area-meta light"><span><b>${area.criteria.length}</b> معايير</span><span><b>${indicators.length}</b> مؤشرات</span><span><b>${evidence}</b> شواهد</span></div></div>
    <div class="area-hero-tools">${linkBtn(store.keys.area(area.id), area.folderUrl, 'مجلد المجال كاملًا')}${state.edit ? `<button type="button" class="btn-ghost light" data-add="criterion" data-area="${h(area.id)}">${ico('plus')} إضافة معيار</button><button type="button" class="btn-ghost light danger" data-delete-evidence-area="${h(area.id)}">${ico('trash')} حذف شواهد المجال</button><button type="button" class="btn-ghost light danger" data-delete-indicators-area="${h(area.id)}">${ico('trash')} حذف مؤشرات المجال</button><button type="button" class="btn-ghost light" data-edit-item="${h(store.keys.area(area.id))}">${ico('pencil')} تعديل المجال</button><button type="button" class="btn-ghost light danger" data-delete-item="${h(store.keys.area(area.id))}">${ico('trash')} حذف المجال</button>` : ''}</div>
  </section>
  <div class="area-toolbar"><div class="field-search">${ico('search')}<input id="area-filter" type="search" placeholder="ابحث داخل ${h(area.title)}..." autocomplete="off"></div><div class="toolbar-btns"><button type="button" class="btn-ghost sm" data-action="expand-all">فتح الكل</button><button type="button" class="btn-ghost sm" data-action="collapse-all">طيّ الكل</button></div></div>
  <div class="criteria-list">${area.criteria.map((c, i) => criterionBlock(c, area, i)).join('')}</div>
  <div class="empty-filter" hidden>${ico('search')}<b>لا توجد نتائج مطابقة</b><span>جرّب كلمة أخرى أو امسح البحث.</span></div></div>`;
}

function criterionBlock(c, area, idx) {
  const text = norm([c.title, c.description, ...c.indicators.flatMap(i => [i.code, i.title, i.description, ...store.visibleEvidence(i).map(f => f.name)])].join(' '));
  return `<article class="criterion reveal" id="crit-${h(c.id)}" data-text="${h(text)}" style="--i:${idx}">
    <header class="criterion-head"><span class="criterion-index">${pad(idx + 1)}</span><div class="criterion-title"><h3>${h(c.title)}</h3><p>${h(c.description)}</p></div>
      <div class="criterion-tools"><span class="pill">${c.indicators.length} مؤشرات</span>${linkBtn(store.keys.criterion(c.id), c.folderUrl, 'مجلد المعيار')}${state.edit && c.indicators.length ? `<button type="button" class="pen danger" data-delete-indicators-criterion="${h(area.id)}" data-criterion="${h(c.id)}" aria-label="حذف مؤشرات المعيار" title="حذف مؤشرات المعيار">${ico('trash')}</button>` : ''}${tools(store.keys.criterion(c.id), 'المعيار')}</div></header>
    <div class="indicator-list">${c.indicators.map(i => indicatorRow(i)).join('') || '<div class="empty-note">لا توجد مؤشرات في هذا المعيار بعد.</div>'}</div>
    ${state.edit ? `<div class="add-row"><button type="button" class="btn-ghost sm" data-add="indicator" data-criterion="${h(c.id)}">${ico('plus')} إضافة مؤشر إلى هذا المعيار</button></div>` : ''}
  </article>`;
}

function indicatorRow(i) {
  const open = state.openIndicators[i.code] ? ' open' : '';
  const direct = directFiles.forIndicator(i.code);
  const files = [...store.visibleEvidence(i).map(file => ({ file, direct: false })), ...direct.map(file => ({ file, direct: true }))];
  const text = norm([i.code, i.title, i.description, ...store.visibleEvidence(i).map(f => f.name)].join(' '));
  return `<div class="indicator${open}" id="ind-${h(i.code)}" data-text="${h(text)}">
    <div class="indicator-head" data-toggle-indicator="${h(i.code)}" role="button" tabindex="0" aria-expanded="${!!open}">
      <span class="code">${h(i.code)}</span>
      <div class="indicator-text"><h4>${h(i.title)}</h4><p>${h(i.description)}</p></div>
      <div class="indicator-side"><span class="ev-count">${ico('file')} ${store.visibleEvidence(i).length + directFiles.forIndicator(i.code).length} شواهد</span>${linkBtn(store.keys.indicator(i.code), i.folderUrl, 'مجلد المؤشر', { compact: true })}${tools(store.keys.indicator(i.code), 'المؤشر')}<span class="chev-wrap">${ico('chevron', 'chev')}</span></div>
    </div>
    <div class="accordion${open}"><div class="accordion-inner"><ul class="evidence-list">${files.map(({ file, direct: isDirect }) => isDirect ? directEvidenceRow(file) : evidenceRow(i, file)).join('') || '<li class="empty-note">لا توجد شواهد لهذا المؤشر بعد.</li>'}</ul>${state.edit ? `<div class="add-row"><button type="button" class="btn-ghost sm" data-add="evidence" data-indicator="${h(i.code)}">${ico('plus')} إضافة شاهد</button><button type="button" class="btn-primary sm" data-direct-upload="${h(i.code)}">${ico('upload')} رفع ملف مباشر</button></div>` : ''}</div></div>
  </div>`;
}

function evidenceRow(indicator, f) {
  const info = analyzeLink(store.effectiveLink(f.key));
  const sub = info.valid ? `${info.providerLabel}${info.embed ? ' · يُعرض داخل البوابة' : ' · يُفتح في تبويب جديد'}` : 'لم يُضف الرابط بعد';
  const action = info.valid
    ? `<button type="button" class="open-btn" data-open="${h(f.key)}">فتح ${ico('ext')}</button>`
    : (state.edit ? `<button type="button" class="open-btn add" data-edit-link="${h(f.key)}">${ico('plus')} إضافة رابط</button>` : '<span class="open-btn disabled">بدون رابط</span>');
  const pen = state.edit && info.valid ? `<button type="button" class="pen" data-edit-link="${h(f.key)}" aria-label="تعديل الرابط" title="تعديل الرابط">${ico('pencil')}</button>` : '';
  return `<li class="evidence${info.valid ? '' : ' no-link'}"><span class="file-type">${typeLabel(f.type)}</span><div class="evidence-name"><b>${h(f.name)}</b><small>${h(sub)}</small></div>${action}${pen}${tools(f.key, 'الشاهد')}</li>`;
}

function directEvidenceRow(file) {
  const size = directFiles.formatSize(file.size);
  const label = file.type.split('/').pop()?.toUpperCase() || 'ملف';
  return `<li class="evidence direct-evidence"><span class="file-type">${typeLabel(label)}</span><div class="evidence-name"><b>${h(file.name)}</b><small>ملف مباشر تجريبي · ${h(size)} · محفوظ على هذا المتصفح فقط</small></div><button type="button" class="open-btn" data-direct-open="${h(file.id)}">معاينة ${ico('ext')}</button>${state.edit ? `<button type="button" class="pen danger" data-direct-delete="${h(file.id)}" aria-label="حذف الملف المباشر" title="حذف الملف المباشر">${ico('trash')}</button>` : ''}</li>`;
}
