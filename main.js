import './styles.css';
import './ui.css';
import './report.css';
import { exportStatisticsPdf, exportAdministrativeRecordsPdf, statisticsPreview, administrativeStatisticsPreview } from './report.js';
import * as store from './store.js';
import * as directFiles from './direct-files.js';
import { warmLink } from './links.js';
import { $, $$, state, norm, toast, closeTopOverlay, resolveKey, openModal } from './ui.js';
import { motto, topbar, editBar, homeView, areaView } from './views.js';
import { openLink, openSearch, openLinkEditor, openAddModal, openDirectUpload, openTransfer, openSpreadsheetImport, openItemEditor, openIdentityEditor, openLogin, openVisitorName, openVisitorActivity, openOrganizationManager, openFeaturedSectionsManager, confirmDelete, confirmDeleteIndicators, confirmDeleteEvidence, showGuide, openQrDialog } from './overlays.js';

/* ───────────── التصيير ───────────── */
function render({ keepScroll = true } = {}) {
  if (!store.session.admin) state.edit = false;
  const y = window.scrollY;
  const area = state.areaId ? store.data.find(a => a.id === state.areaId) : null;
  const app = $('#app');
  app.classList.toggle('no-anim', keepScroll);
  app.innerHTML = `<div class="app-shell${state.edit ? ' is-editing' : ''}">${motto()}${topbar()}${state.edit ? editBar() : ''}<main class="page-wrap">${area ? areaView(area) : homeView()}</main>
    <footer class="footer"><span>بوابة اعتماد مدارس تبوك العالمية</span><span>${store.status.offline ? 'تعذر الاتصال بالخادم — يُعرض آخر محتوى محفوظ' : 'جميع الحقوق محفوظة لمدارس تبوك العالمية'}</span></footer></div>`;
  const bar = $('.topbar'); if (bar) document.documentElement.style.setProperty('--top-h', `${bar.offsetHeight}px`);
  if (keepScroll) window.scrollTo(0, y);
  if (!area) animateCounters();
}

function animateCounters() {
  const nodes = $$('[data-count]');
  if (state.counted) return;
  state.counted = true;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  nodes.forEach(node => {
    const end = Number(node.dataset.count); const t0 = performance.now();
    const tick = now => { const p = Math.min(1, (now - t0) / 800); node.textContent = Math.round(end * (1 - Math.pow(1 - p, 3))); if (p < 1) requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  });
}

/* ───────────── التوجيه ───────────── */
function applyRoute() {
  const m = location.hash.match(/^#\/area\/([^/]+)(?:\/(.+))?$/);
  state.areaId = m ? decodeURIComponent(m[1]) : null;
  state.target = m && m[2] ? decodeURIComponent(m[2]) : '';
  if (state.areaId && !store.data.some(a => a.id === state.areaId)) { state.areaId = null; state.target = ''; }
  if (state.target && store.allIndicators().some(x => x.indicator.code === state.target)) state.openIndicators[state.target] = true;
  render({ keepScroll: false });
  if (state.target) {
    const el = document.getElementById(`ind-${state.target}`) || document.getElementById(`crit-${state.target}`);
    if (el) { requestAnimationFrame(() => el.scrollIntoView({ behavior: 'smooth', block: 'center' })); el.classList.add('flash'); setTimeout(() => el.classList.remove('flash'), 2200); return; }
  }
  window.scrollTo(0, 0);
}

/* ───────────── تصفية داخل المجال ───────────── */
function filterArea(value) {
  const words = norm(value).trim().split(/\s+/).filter(Boolean);
  let shown = 0;
  $$('.criterion').forEach(block => {
    let any = false;
    $$('.indicator', block).forEach(row => {
      const ok = words.every(w => row.dataset.text.includes(w));
      row.hidden = !ok; any = any || ok;
      if (words.length && ok) { row.classList.add('open'); $('.accordion', row).classList.add('open'); }
    });
    const blockOk = !words.length || any || words.every(w => block.dataset.text.includes(w));
    block.hidden = !blockOk; if (blockOk) shown++;
  });
  $('.empty-filter').hidden = shown > 0;
}

function setAllIndicators(open) {
  $$('.indicator').forEach(row => { row.classList.toggle('open', open); $('.accordion', row).classList.toggle('open', open); const code = row.id.replace('ind-', ''); state.openIndicators[code] = open; });
}

/* ───────────── الأحداث ───────────── */
document.addEventListener('click', async event => {
  const t = event.target;
  const qrLink = t.closest('[data-qr-link]');
  if (qrLink) { event.preventDefault(); event.stopPropagation(); openQrDialog(qrLink.dataset.qrLink, qrLink.dataset.qrName || 'الرابط'); return; }
  const open = t.closest('[data-open]');
  if (open) { event.preventDefault(); event.stopPropagation(); openLink(open.dataset.open); return; }
  const directOpen = t.closest('[data-direct-open]');
  if (directOpen) { event.preventDefault(); event.stopPropagation(); directFiles.open(directFiles.get(directOpen.dataset.directOpen)); return; }
  const featuredLocalOpen = t.closest('[data-featured-local-open]');
  if (featuredLocalOpen) { event.preventDefault(); event.stopPropagation(); directFiles.open(directFiles.get(featuredLocalOpen.dataset.featuredLocalOpen)); return; }
  const directDelete = t.closest('[data-direct-delete]');
  if (directDelete) { event.preventDefault(); event.stopPropagation(); if (confirm('حذف هذا الملف من التخزين التجريبي المحلي؟')) directFiles.remove(directDelete.dataset.directDelete).catch(() => toast('تعذر حذف الملف التجريبي')); return; }
  const edit = t.closest('[data-edit-link]');
  if (edit) { event.preventDefault(); event.stopPropagation(); openLinkEditor(edit.dataset.editLink); return; }
  const editItem = t.closest('[data-edit-item]');
  if (editItem) { event.preventDefault(); event.stopPropagation(); openItemEditor(editItem.dataset.editItem); return; }
  const bulkArea = t.closest('[data-delete-indicators-area]');
  if (bulkArea) { event.preventDefault(); event.stopPropagation(); confirmDeleteIndicators(bulkArea.dataset.deleteIndicatorsArea); return; }
  const evidenceArea = t.closest('[data-delete-evidence-area]');
  if (evidenceArea) { event.preventDefault(); event.stopPropagation(); confirmDeleteEvidence(evidenceArea.dataset.deleteEvidenceArea); return; }
  const bulkCriterion = t.closest('[data-delete-indicators-criterion]');
  if (bulkCriterion) { event.preventDefault(); event.stopPropagation(); confirmDeleteIndicators(bulkCriterion.dataset.deleteIndicatorsCriterion, bulkCriterion.dataset.criterion); return; }
  const delItem = t.closest('[data-delete-item]');
  if (delItem) {
    event.preventDefault(); event.stopPropagation();
    const key = delItem.dataset.deleteItem;
    confirmDelete(key, () => { if (key.startsWith('area:') && state.areaId === key.slice(5)) location.hash = '#/'; });
    return;
  }
  const add = t.closest('[data-add]');
  if (add) { openAddModal(add.dataset.add, { area: add.dataset.area, criterion: add.dataset.criterion, indicator: add.dataset.indicator }); return; }
  const directUpload = t.closest('[data-direct-upload]');
  if (directUpload) { openDirectUpload(directUpload.dataset.directUpload); return; }
  const toggleArea = t.closest('[data-toggle-area]');
  if (toggleArea) {
    const id = toggleArea.dataset.toggleArea; state.expandedAreas[id] = !state.expandedAreas[id];
    toggleArea.setAttribute('aria-expanded', state.expandedAreas[id]);
    toggleArea.closest('.area-card').querySelector('.accordion').classList.toggle('open', state.expandedAreas[id]);
    return;
  }
  const toggleInd = t.closest('[data-toggle-indicator]');
  if (toggleInd) {
    const row = toggleInd.closest('.indicator'); const isOpen = row.classList.toggle('open');
    $('.accordion', row).classList.toggle('open', isOpen); toggleInd.setAttribute('aria-expanded', isOpen);
    state.openIndicators[toggleInd.dataset.toggleIndicator] = isOpen; return;
  }
  const action = t.closest('[data-action]');
  if (!action) return;
  switch (action.dataset.action) {
    case 'set-visitor-name': openVisitorName(); break;
    case 'visitor-activity': openVisitorActivity(); break;
    case 'open-search': openSearch(); break;
    case 'open-login': openLogin(); break;
    case 'logout': await store.logout(); state.edit = false; toast('تم تسجيل الخروج'); break;
    case 'edit-identity': openIdentityEditor(); break;
    case 'toggle-edit': state.edit = !state.edit; render(); if (state.edit) toast('وضع التحرير مفعّل.'); break;
    case 'manage-organization': openOrganizationManager(); break;
    case 'manage-featured': openFeaturedSectionsManager(); break;
    case 'add-content': openAddModal('criterion'); break;
    case 'transfer': openTransfer(); break;
    case 'import-xlsx': openSpreadsheetImport(); break;
    case 'show-guide': showGuide(); break;
    case 'open-report': openModal({ title: `التقرير الإحصائي — ${store.contextLabel()}`, wide: true, subtitle: 'تقرير مستقل لمجالات الاعتماد في السياق المحدد.', body: statisticsPreview(store.data) }); break;
    case 'open-admin-report': openModal({ title: `تقرير السجلات الإدارية — ${store.contextLabel()}`, wide: true, subtitle: 'تقرير مستقل لا يدخل ضمن إحصائيات مجالات الاعتماد.', body: administrativeStatisticsPreview() }); break;
    case 'export-admin-pdf': { const original = action.innerHTML; try { await exportAdministrativeRecordsPdf(busy => { action.disabled = busy; action.innerHTML = busy ? '<span>جارٍ تجهيز التقرير…</span>' : original; }); } catch (error) { console.error(error); action.disabled = false; action.innerHTML = original; toast('تعذر إنشاء تقرير السجلات PDF. حاول مرة أخرى.'); } break; }
    case 'scroll-identity': event.preventDefault(); $('#identity')?.scrollIntoView({ behavior: 'smooth' }); break;
    case 'scroll-areas': event.preventDefault(); $('#areas')?.scrollIntoView({ behavior: 'smooth' }); break;
    case 'expand-all': setAllIndicators(true); break;
    case 'collapse-all': setAllIndicators(false); break;
    case 'export-pdf': {
      const original = action.innerHTML;
      try { await exportStatisticsPdf(store.data, busy => { action.disabled = busy; action.innerHTML = busy ? '<span>جارٍ تجهيز التقرير…</span>' : original; }); }
      catch (error) { console.error(error); action.disabled = false; action.innerHTML = original; toast('تعذر إنشاء ملف PDF. حاول مرة أخرى.'); }
      break;
    }
    default: break;
  }
});

document.addEventListener('input', e => { if (e.target.id === 'area-filter') filterArea(e.target.value); });

document.addEventListener('change', e => {
  const field = e.target.closest('[data-context]');
  if (!field) return;
  const current = store.browseContext();
  store.setBrowseContext(field.dataset.context === 'department' ? field.value : current.departmentId, field.dataset.context === 'stage' ? field.value : '');
});

document.addEventListener('keydown', e => {
  const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName);
  if (e.key === 'Escape') { if (closeTopOverlay()) e.preventDefault(); return; }
  if ((e.key === '/' && !typing) || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k')) { e.preventDefault(); openSearch(); return; }
  const head = e.target.closest?.('[data-toggle-indicator]');
  if (head && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); head.click(); }
});

// تسخين الاتصال بمصدر الرابط عند لمس الزر أو المرور عليه ليفتح أسرع
const warm = e => { const el = e.target.closest?.('[data-open]'); if (!el) return; const ctx = resolveKey(el.dataset.open); if (ctx?.url) warmLink(ctx.url); };
document.addEventListener('pointerover', warm, { passive: true });
document.addEventListener('touchstart', warm, { passive: true });

window.addEventListener('hashchange', applyRoute);
window.addEventListener('resize', () => { const bar = $('.topbar'); if (bar) document.documentElement.style.setProperty('--top-h', `${bar.offsetHeight}px`); });
store.subscribe(() => { if (document.body.dataset.ready) render(); });
directFiles.subscribe(() => { if (document.body.dataset.ready) render(); });

store.onNotice((type, message) => {
  const text = {
    saved: 'تم الحفظ', auth: 'انتهت جلسة المشرف. سجّل الدخول من جديد.',
    conflict: 'تم تعديل البيانات من جلسة أخرى، فأُعيد تحميل آخر نسخة. كرّر تعديلك إن لزم.',
    rejected: message, network: 'تعذر الاتصال بالخادم. لم يُحفظ آخر تغيير، حاول مرة أخرى.'
  }[type];
  if (type === 'saved') return;
  if (text) toast(text);
});
Promise.all([store.load(), directFiles.load()]).then(() => { document.body.dataset.ready = '1'; applyRoute(); });
render({ keepScroll: false });
