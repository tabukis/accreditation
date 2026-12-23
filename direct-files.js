import * as store from './store.js';

const DB_NAME = 'schoolaccred-direct-files-demo';
const STORE_NAME = 'files';
const memory = new Map();
const listeners = new Set();
let ready = false;

function emit() { listeners.forEach(fn => fn()); }
export const subscribe = fn => { listeners.add(fn); return () => listeners.delete(fn); };
export const isReady = () => ready;

function openDb() {
  return new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) return reject(new Error('IndexedDB غير متاح'));
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE_NAME, { keyPath: 'id' });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('تعذر فتح مخزن الملفات'));
  });
}

export async function load() {
  try {
    const db = await openDb();
    const rows = await new Promise((resolve, reject) => {
      const request = db.transaction(STORE_NAME).objectStore(STORE_NAME).getAll();
      request.onsuccess = () => resolve(request.result || []);
      request.onerror = () => reject(request.error);
    });
    rows.forEach(row => memory.set(row.id, row));
  } catch (error) {
    console.warn('Direct file demo storage unavailable:', error);
  }
  ready = true;
  emit();
}

export function forIndicator(code) {
  const scope = store.currentScopeKey();
  return [...memory.values()]
    .filter(file => file.scopeKey === scope && file.indicatorCode === code)
    .sort((a, b) => a.createdAt - b.createdAt);
}

export function forFeatured(sectionId, scopeKey = store.currentScopeKey()) {
  const scope = scopeKey;
  return [...memory.values()]
    .filter(file => file.featuredSectionId === sectionId && file.scopeKey === scope)
    .sort((a, b) => a.createdAt - b.createdAt);
}

export function get(id) { return memory.get(id) || null; }

export async function add(indicatorCode, file) {
  const id = `direct-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  const row = {
    id,
    indicatorCode,
    scopeKey: store.currentScopeKey(),
    name: file.name,
    type: file.type || 'application/octet-stream',
    size: file.size,
    createdAt: Date.now(),
    blob: file
  };
  const db = await openDb();
  await new Promise((resolve, reject) => {
    const request = db.transaction(STORE_NAME, 'readwrite').objectStore(STORE_NAME).put(row);
    request.onsuccess = resolve;
    request.onerror = () => reject(request.error);
  });
  memory.set(id, row);
  emit();
  return row;
}

export async function addFeatured(sectionId, file, scopeKey = store.currentScopeKey()) {
  const id = `featured-direct-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  const row = { id, featuredSectionId: sectionId, scopeKey, name: file.name, type: file.type || 'application/octet-stream', size: file.size, createdAt: Date.now(), blob: file };
  const db = await openDb();
  await new Promise((resolve, reject) => { const request = db.transaction(STORE_NAME, 'readwrite').objectStore(STORE_NAME).put(row); request.onsuccess = resolve; request.onerror = () => reject(request.error); });
  memory.set(id, row); emit(); return row;
}

export async function remove(id) {
  const db = await openDb();
  await new Promise((resolve, reject) => {
    const request = db.transaction(STORE_NAME, 'readwrite').objectStore(STORE_NAME).delete(id);
    request.onsuccess = resolve;
    request.onerror = () => reject(request.error);
  });
  memory.delete(id);
  emit();
}

export async function removeForIndicators(codes) {
  const wanted = new Set(codes);
  const rows = [...memory.values()].filter(file => file.scopeKey === store.currentScopeKey() && wanted.has(file.indicatorCode));
  await Promise.all(rows.map(file => remove(file.id)));
  return rows.length;
}

export function open(row) {
  if (!row?.blob) return false;
  const url = URL.createObjectURL(row.blob);
  const win = window.open(url, '_blank');
  if (!win) window.location.href = url;
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return true;
}

export function formatSize(bytes) {
  if (!Number.isFinite(bytes)) return '';
  if (bytes < 1024) return `${bytes} بايت`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} كيلوبايت`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} ميجابايت`;
}

export const accept = '.pdf,.png,.jpg,.jpeg,.webp,.gif,.mp4,.webm,.doc,.docx,.xls,.xlsx';
