import * as store from './store.js';

export const $ = (selector, root = document) => root.querySelector(selector);
export const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
export const norm = value => String(value ?? '').toLowerCase().replace(/[\u064B-\u0652\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه');
export const pad = n => String(n).padStart(2, '0');

export const state = { areaId: null, target: '', openIndicators: {}, expandedAreas: {}, edit: false, counted: false };

const ICONS = {
  search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
  pencil: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/>',
  ext: '<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
  close: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/>',
  upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m17 8-5-5-5 5"/><path d="M12 3v12"/>',
  plus: '<path d="M12 5v14"/><path d="M5 12h14"/>',
  chevron: '<path d="m6 9 6 6 6-6"/>',
  arrow: '<path d="m15 18-6-6 6-6"/>',
  file: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9Z"/><path d="M14 3v6h6"/>',
  trash: '<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="m19 6-1 14H6L5 6"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>',
  lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/>',
  shield: '<path d="M12 3 4 6v6c0 5 3.4 8.4 8 9 4.6-.6 8-4 8-9V6Z"/><path d="m9 12 2 2 4-4"/>',
  home: '<path d="m3 11 9-8 9 8"/><path d="M5 10v10h14V10"/>',
  check: '<path d="m5 12 5 5L20 7"/>',
  reset: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>',
  info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>',
  paste: '<rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/>',
  eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.2"/>',
  pdf: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9Z"/><path d="M14 3v6h6"/><path d="M8 15h8"/><path d="M8 18h5"/>',
  qr: '<path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4z"/><path d="M14 14h2v2h-2zM18 14h2v2h-2zM14 18h2v2h-2zM18 18h2v2h-2z"/>',
  leadership: '<path d="M4 22V4"/><path d="M4 4h13l-2 4 2 4H4"/>',
  learning: '<path d="M2 4h6a4 4 0 0 1 4 4v13a3 3 0 0 0-3-3H2Z"/><path d="M22 4h-6a4 4 0 0 0-4 4v13a3 3 0 0 1 3-3h7Z"/>',
  outcomes: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  environment: '<path d="M3 21h18"/><path d="M5 21V7l7-4 7 4v14"/><path d="M9 21v-6h6v6"/><path d="M9 10h.01M15 10h.01M12 10h.01"/>'
};
export const areaIco = id => ico(['leadership','learning','outcomes','environment'].includes(id) ? id : 'target');
export const ico = (name, cls = '') => `<svg class="ico ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ICONS.file}</svg>`;

/* العثور على العنصر وسياقه من المفتاح */
export function resolveKey(key) {
  const sep = key.indexOf(':');
  const kind = key.slice(0, sep); const rest = key.slice(sep + 1);
  if (kind === 'area') {
    const a = store.data.find(x => x.id === rest);
    return a && { key, kind, item: a, url: store.effectiveLink(key), label: `مجلد ${a.title}`, name: a.title, path: [a.title], siblings: [] };
  }
  if (kind === 'criterion') {
    const hit = store.allCriteria().find(x => x.criterion.id === rest);
    return hit && { key, kind, item: hit.criterion, url: store.effectiveLink(key), label: `مجلد ${hit.criterion.title}`, name: hit.criterion.title, path: [hit.area.title, hit.criterion.title], siblings: [] };
  }
  if (kind === 'indicator' || kind === 'evidence') {
    const [code, fileId] = kind === 'indicator' ? [rest, ''] : rest.split('|');
    const hit = store.allIndicators().find(x => x.indicator.code === code);
    if (!hit) return null;
    const { indicator, criterion, area } = hit;
    const path = [area.title, criterion.title, `${indicator.code} ${indicator.title}`];
    const siblings = [{ key: store.keys.indicator(code), label: 'مجلد المؤشر كاملًا', type: 'مجلد', url: store.effectiveLink(store.keys.indicator(code)) }, ...store.visibleEvidence(indicator).map(f => ({ key: f.key, label: f.name, type: f.type, url: store.effectiveLink(f.key) }))];
    if (kind === 'indicator') return { key, kind, item: indicator, url: store.effectiveLink(key), label: `مجلد المؤشر ${indicator.code}`, name: indicator.title, path, siblings };
    const file = indicator.files.find(f => f.id === fileId);
    return file && store.isEvidenceVisible(file) && { key, kind, item: file, url: store.effectiveLink(key), label: file.name, name: file.name, path, siblings };
  }
  if (kind === 'record') {
    const record = store.allAdministrativeRecords().find(item => item.id === rest);
    return record && { key, kind, item: record, url: store.effectiveLink(key), label: record.name, name: record.name, path: ['السجلات الإدارية', record.name], siblings: [] };
  }
  return null;
}

/* تنبيه سريع */
export function toast(message) {
  const root = $('#overlay-root');
  const el = document.createElement('div');
  el.className = 'toast'; el.textContent = message;
  root.appendChild(el);
  requestAnimationFrame(() => el.classList.add('show'));
  setTimeout(() => { el.classList.remove('show'); setTimeout(() => el.remove(), 300); }, 3600);
}

/* نافذة عامة */
export function openModal({ title, subtitle = '', body = '', wide = false, className = '' }) {
  const root = $('#overlay-root');
  const el = document.createElement('div');
  el.className = 'modal-layer';
  el.innerHTML = `<section class="modal ${wide ? 'wide' : ''} ${className}" role="dialog" aria-modal="true"><header class="modal-head"><div><h2>${title}</h2>${subtitle ? `<p>${subtitle}</p>` : ''}</div><button type="button" class="icon-btn" data-close aria-label="إغلاق">${ico('close')}</button></header><div class="modal-body">${body}</div></section>`;
  const close = () => { el.classList.remove('show'); setTimeout(() => el.remove(), 180); };
  el.addEventListener('click', e => { if (e.target === el || e.target.closest('[data-close]')) close(); });
  root.appendChild(el);
  requestAnimationFrame(() => el.classList.add('show'));
  el.close = close;
  return el;
}

export function closeTopOverlay() {
  const layers = $$('#overlay-root > .modal-layer, #overlay-root > .viewer, #overlay-root > .search-layer');
  const top = layers[layers.length - 1];
  if (!top) return false;
  if (top.close) top.close(); else top.remove();
  document.body.classList.toggle('no-scroll', $$('#overlay-root > .viewer').length > 0);
  return true;
}

export function download(filename, text, type = 'application/json') {
  const blob = new Blob([text], { type: `${type};charset=utf-8` });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

export async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch {
    const ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select(); let ok = false;
    try { ok = document.execCommand('copy'); } catch { /* لا شيء */ }
    ta.remove(); return ok;
  }
}
