import * as store from './store.js';

const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const hasLink = url => Boolean(url && String(url).trim());

export function collectStatistics(data) {
  const areas = data.map(area => {
    const indicators = area.criteria.flatMap(c => c.indicators);
    return {
      number: area.number,
      title: area.title,
      color: area.color,
      criteria: area.criteria.length,
      indicators: indicators.length,
      evidence: indicators.reduce((sum, i) => sum + store.visibleEvidence(i).length, 0),
      linked: hasLink(store.effectiveLink(store.keys.area(area.id)))
    };
  });
  const criteria = data.flatMap(area => area.criteria.map(c => ({
    area: area.title,
    title: c.title,
    indicators: c.indicators.length,
    evidence: c.indicators.reduce((sum, i) => sum + store.visibleEvidence(i).length, 0),
    linked: hasLink(store.effectiveLink(store.keys.criterion(c.id)))
  })));
  const indicators = data.flatMap(area => area.criteria.flatMap(c => c.indicators.map(i => ({ ...i, files: store.visibleEvidence(i), area, criterion: c, linked: hasLink(store.effectiveLink(store.keys.indicator(i.code))), linkedEvidence: store.visibleEvidence(i).filter(f => hasLink(store.effectiveLink(f.key))).length }))));
  const administrativeRecords = store.allAdministrativeRecords();
  return {
    areas,
    criteria,
    indicators,
    administrativeRecords,
    totals: {
      areas: areas.length,
      criteria: criteria.length,
      indicators: indicators.length,
      evidence: indicators.reduce((sum, i) => sum + i.files.length, 0),
      linkedAreas: areas.filter(a => a.linked).length,
      linkedCriteria: criteria.filter(c => c.linked).length,
      linkedIndicators: indicators.filter(i => i.linked).length,
      linkedEvidence: indicators.reduce((sum, i) => sum + i.linkedEvidence, 0)
    }
  };
}

const status = value => value ? 'مضاف' : 'غير مضاف';

function indicatorPage(rows, first) {
  const body = rows.map((i, idx) => `<tr><td>${idx + 1}</td><td>${esc(i.area.title)}</td><td>${esc(i.criterion.title)}</td><td dir="ltr">${esc(i.code)}</td><td>${esc(i.title)}</td><td>${i.files.length}</td><td>${i.linkedEvidence} / ${i.files.length}</td><td>${status(i.linked)}</td></tr>`).join('');
  return `<h2>${first ? 'تفصيل المؤشرات والشواهد' : 'تفصيل المؤشرات والشواهد (تابع)'}</h2><table class="report-table"><thead><tr><th>م</th><th>المجال</th><th>المعيار</th><th>الرمز</th><th>المؤشر</th><th>الشواهد</th><th>روابط الشواهد</th><th>رابط المؤشر</th></tr></thead><tbody>${body}</tbody></table>`;
}

export function statisticsPreview(data) {
  const report = collectStatistics(data);
  const { totals } = report;
  const indicatorRows = report.indicators.map(i => `<tr><td>${esc(i.area.title)}</td><td>${esc(i.criterion.title)}</td><td dir="ltr">${esc(i.code)}</td><td>${esc(i.title)}</td><td>${i.files.length}</td><td>${i.linkedEvidence} / ${i.files.length}</td><td>${status(i.linked)}</td></tr>`).join('');
  const criteriaRows = report.criteria.map(c => `<tr><td>${esc(c.area)}</td><td>${esc(c.title)}</td><td>${c.indicators}</td><td>${c.evidence}</td><td>${status(c.linked)}</td></tr>`).join('');
  const areaRows = report.areas.map(a => `<tr><td>${esc(a.number)}</td><td>${esc(a.title)}</td><td>${a.criteria}</td><td>${a.indicators}</td><td>${a.evidence}</td><td>${status(a.linked)}</td></tr>`).join('');
  return `<div class="report-preview" dir="rtl">
    <p class="report-lead">السياق الحالي: <b>${esc(store.contextLabel())}</b>. التقرير وصفي، ويعرض بنية الاعتماد وحالة الروابط دون تقييم لمستوى الإنجاز.</p>
    <div class="report-cards"><div class="report-card"><b>${totals.areas}</b><span>مجالات</span></div><div class="report-card"><b>${totals.criteria}</b><span>معايير</span></div><div class="report-card"><b>${totals.indicators}</b><span>مؤشرات</span></div><div class="report-card"><b>${totals.evidence}</b><span>شواهد</span></div><div class="report-card"><b>${totals.linkedEvidence} / ${totals.evidence}</b><span>شواهد مرتبطة</span></div></div>
    <h3>ملخص المجالات</h3><table class="report-table"><thead><tr><th>م</th><th>المجال</th><th>المعايير</th><th>المؤشرات</th><th>الشواهد</th><th>الرابط</th></tr></thead><tbody>${areaRows}</tbody></table>
    <h3>تفصيل المعايير</h3><table class="report-table"><thead><tr><th>المجال</th><th>المعيار</th><th>المؤشرات</th><th>الشواهد</th><th>الرابط</th></tr></thead><tbody>${criteriaRows}</tbody></table>
    <h3>تفصيل المؤشرات والشواهد</h3><table class="report-table"><thead><tr><th>المجال</th><th>المعيار</th><th>الرمز</th><th>المؤشر</th><th>الشواهد</th><th>روابط الشواهد</th><th>رابط المؤشر</th></tr></thead><tbody>${indicatorRows}</tbody></table>
  </div>`;
}

export function administrativeStatisticsPreview() {
  const records = store.allAdministrativeRecords();
  const linked = records.filter(record => hasLink(store.effectiveLink(store.keys.record(record.id)))).length;
  const rows = records.map(record => `<tr><td>${esc(record.code || '—')}</td><td>${esc(record.name)}</td><td>${esc(record.responsible || '—')}</td><td>${esc(record.description || '—')}</td><td>${status(hasLink(store.effectiveLink(store.keys.record(record.id))))}</td></tr>`).join('');
  return `<div class="report-preview admin-report-preview" dir="rtl"><p class="report-lead">السياق الحالي: <b>${esc(store.contextLabel())}</b>. هذا تقرير مستقل للسجلات الإدارية ولا يدخل ضمن إحصائيات مجالات الاعتماد.</p><div class="report-cards"><div class="report-card admin-report-card"><b>${records.length}</b><span>إجمالي السجلات</span></div><div class="report-card admin-report-card"><b>${linked}</b><span>سجلات مرتبطة</span></div><div class="report-card admin-report-card"><b>${records.length - linked}</b><span>تحتاج رابطًا</span></div></div><h3>تفصيل السجلات الإدارية</h3><table class="report-table"><thead><tr><th>الرمز</th><th>اسم السجل</th><th>المسؤول</th><th>الوصف</th><th>الرابط</th></tr></thead><tbody>${rows || '<tr><td colspan="5">لا توجد سجلات إدارية في هذا السياق.</td></tr>'}</tbody></table></div>`;
}

const pageShell = (body, pageNo, pageTotal, dateText) => `
  <section class="report-page">
    <header class="report-header">
      <img src="/assets/school-logo.png" alt="" />
      <div><strong>مدارس تبوك العالمية</strong><span>التقرير الإحصائي لبوابة الاعتماد المدرسي</span></div>
      <time>${esc(dateText)}</time>
    </header>
    ${body}
    <footer class="report-footer"><span>بوابة اعتماد مدارس تبوك العالمية</span><span>صفحة ${pageNo} من ${pageTotal}</span></footer>
  </section>`;

function summaryPage(report) {
  const { totals, areas } = report;
  const cards = [
    ['المجالات الرئيسية', totals.areas],
    ['المعايير', totals.criteria],
    ['المؤشرات', totals.indicators],
    ['الشواهد والملفات', totals.evidence],
    ['الشواهد المرتبطة', `${totals.linkedEvidence} / ${totals.evidence}`]
  ].map(([label, value]) => `<div class="report-card"><b>${value}</b><span>${label}</span></div>`).join('');
  const rows = areas.map(a => `
    <tr><td>${esc(a.number)}</td><td>${esc(a.title)}</td><td>${a.criteria}</td><td>${a.indicators}</td><td>${a.evidence}</td><td>${a.linked ? 'مضاف' : 'غير مضاف'}</td></tr>`).join('');
  return `
    <h1>التقرير الإحصائي — ${esc(store.contextLabel())}</h1>
    <p class="report-lead">يعرض هذا التقرير هيكل مجالات الاعتماد ومعاييره ومؤشراته وشواهده، إضافةً إلى حالة إضافة روابط المجلدات في القسم والمرحلة المحددين. وهو تقرير وصفي لا يتضمن تقييمًا لمستوى الإنجاز.</p>
    <div class="report-cards">${cards}</div>
    <h2>ملخص المجالات</h2>
    <table class="report-table"><thead><tr><th>م</th><th>المجال</th><th>المعايير</th><th>المؤشرات</th><th>الشواهد</th><th>رابط المجلد</th></tr></thead><tbody>${rows}</tbody></table>
    <h2>تغطية روابط المجلدات</h2>
    <div class="report-links">
      <div><b dir="ltr">${totals.linkedAreas} / ${totals.areas}</b><span>مجالات مرتبطة بمجلد</span></div>
      <div><b dir="ltr">${totals.linkedCriteria} / ${totals.criteria}</b><span>معايير مرتبطة بمجلد</span></div>
      <div><b dir="ltr">${totals.linkedIndicators} / ${totals.indicators}</b><span>مؤشرات مرتبطة بمجلد</span></div>
    </div>`;
}

function criteriaPage(rows, first) {
  const body = rows.map((c, idx) => `
    <tr><td>${idx + 1}</td><td>${esc(c.area)}</td><td>${esc(c.title)}</td><td>${c.indicators}</td><td>${c.evidence}</td><td>${c.linked ? 'مضاف' : 'غير مضاف'}</td></tr>`).join('');
  return `
    <h2>${first ? 'تفصيل المعايير' : 'تفصيل المعايير (تابع)'}</h2>
    <table class="report-table"><thead><tr><th>م</th><th>المجال</th><th>المعيار</th><th>المؤشرات</th><th>الشواهد</th><th>رابط المجلد</th></tr></thead><tbody>${body}</tbody></table>`;
}

function administrativeReportPage(records, dateText) {
  const linked = records.filter(record => hasLink(store.effectiveLink(store.keys.record(record.id)))).length;
  const cards = [['إجمالي السجلات', records.length], ['السجلات المرتبطة', linked], ['تحتاج رابطًا', records.length - linked]].map(([label, value]) => `<div class="report-card admin-report-card"><b>${value}</b><span>${label}</span></div>`).join('');
  const rows = records.map((record, index) => `<tr><td>${index + 1}</td><td>${esc(record.code || '—')}</td><td>${esc(record.name)}</td><td>${esc(record.responsible || '—')}</td><td>${esc(record.description || '—')}</td><td>${status(hasLink(store.effectiveLink(store.keys.record(record.id))))}</td></tr>`).join('');
  return `<h1>تقرير السجلات الإدارية — ${esc(store.contextLabel())}</h1><p class="report-lead">تقرير مستقل للسجلات الإدارية في القسم والمرحلة المحددين، ولا يدخل ضمن إحصائيات مجالات الاعتماد.</p><div class="report-cards">${cards}</div><h2>تفصيل السجلات الإدارية</h2><table class="report-table"><thead><tr><th>م</th><th>الرمز</th><th>اسم السجل</th><th>المسؤول</th><th>الوصف</th><th>الرابط</th></tr></thead><tbody>${rows || '<tr><td colspan="6">لا توجد سجلات إدارية في هذا السياق.</td></tr>'}</tbody></table>`;
}

export async function exportAdministrativeRecordsPdf(onState = () => {}) {
  onState(true);
  const host = document.createElement('div'); host.className = 'report-host'; host.setAttribute('dir', 'rtl');
  try {
    const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import('html2canvas'), import('jspdf')]);
    const dateText = new Intl.DateTimeFormat('ar-SA', { dateStyle: 'long' }).format(new Date());
    host.innerHTML = pageShell(administrativeReportPage(store.allAdministrativeRecords(), dateText), 1, 1, dateText); document.body.appendChild(host);
    await (document.fonts?.ready || Promise.resolve()); await Promise.all([...host.querySelectorAll('img')].map(img => img.complete ? Promise.resolve() : new Promise(resolve => { img.onload = img.onerror = resolve; })));
    const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
    const canvas = await html2canvas(host.querySelector('.report-page'), { scale: 2, backgroundColor: '#ffffff', useCORS: true, logging: false });
    pdf.addImage(canvas.toDataURL('image/jpeg', 0.95), 'JPEG', 0, 0, 210, 297, undefined, 'FAST');
    pdf.save(`tabuk-administrative-records-${new Date().toISOString().slice(0, 10)}.pdf`);
  } finally { host.remove(); onState(false); }
}

export async function exportStatisticsPdf(data, onState = () => {}) {
  onState(true);
  const host = document.createElement('div');
  host.className = 'report-host';
  host.setAttribute('dir', 'rtl');
  try {
    const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import('html2canvas'), import('jspdf')]);
    const report = collectStatistics(data);
    const dateText = new Intl.DateTimeFormat('ar-SA', { dateStyle: 'long' }).format(new Date());
    const chunks = [];
    for (let i = 0; i < report.criteria.length; i += 13) chunks.push(report.criteria.slice(i, i + 13));
    const indicatorChunks = [];
    for (let i = 0; i < report.indicators.length; i += 11) indicatorChunks.push(report.indicators.slice(i, i + 11));
    const bodies = [summaryPage(report), ...chunks.map((rows, index) => criteriaPage(rows, index === 0)), ...indicatorChunks.map((rows, index) => indicatorPage(rows, index === 0))];
    host.innerHTML = bodies.map((body, index) => pageShell(body, index + 1, bodies.length, dateText)).join('');
    document.body.appendChild(host);
    await (document.fonts?.ready || Promise.resolve());
    await Promise.all([...host.querySelectorAll('img')].map(img => img.complete ? Promise.resolve() : new Promise(resolve => { img.onload = img.onerror = resolve; })));

    const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
    const pages = [...host.querySelectorAll('.report-page')];
    for (let i = 0; i < pages.length; i += 1) {
      const canvas = await html2canvas(pages[i], { scale: 2, backgroundColor: '#ffffff', useCORS: true, logging: false });
      if (i > 0) pdf.addPage();
      pdf.addImage(canvas.toDataURL('image/jpeg', 0.95), 'JPEG', 0, 0, 210, 297, undefined, 'FAST');
    }
    const stamp = new Date().toISOString().slice(0, 10);
    pdf.save(`tabuk-accreditation-statistics-${stamp}.pdf`);
  } finally {
    host.remove();
    onState(false);
  }
}
