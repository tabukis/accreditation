// تحليل الروابط: تحديد المصدر، وتجهيز رابط عرض مناسب داخل الشاشة الفرعية متى أمكن.
// بعض المصادر (خادم QuickConnect، مجلدات Dropbox) تمنع عرضها داخل مواقع أخرى،
// لذلك تُفتح مباشرة في تبويب جديد بدل شاشة فارغة.

export const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

export function normalizeUrl(raw) {
  let value = String(raw ?? '').trim();
  if (!value) return '';
  if (!/^[a-z][a-z0-9+.-]*:/i.test(value)) value = `https://${value}`;
  try {
    const url = new URL(value);
    if (!['http:', 'https:'].includes(url.protocol)) return '';
    return url.href;
  } catch { return ''; }
}

const imageExt = /\.(png|jpe?g|gif|webp|svg)(\?|#|$)/i;
const pdfExt = /\.pdf(\?|#|$)/i;
const videoExt = /\.(mp4|webm|mov)(\?|#|$)/i;

export function analyzeLink(raw) {
  const href = normalizeUrl(raw);
  if (!href) return { valid: false, href: '', provider: 'none', providerLabel: 'غير مضاف', embed: false };
  const url = new URL(href);
  const host = url.hostname.replace(/^www\./, '');
  const path = url.pathname;
  const base = { valid: true, href, host, embed: false, embedUrl: '', kind: 'link' };

  // Google Drive وGoogle Docs
  if (host === 'drive.google.com') {
    const folder = path.match(/\/folders\/([\w-]+)/);
    if (folder) return { ...base, provider: 'google', providerLabel: 'Google Drive', kind: 'folder', embed: true, embedUrl: `https://drive.google.com/embeddedfolderview?id=${folder[1]}#list` };
    const file = path.match(/\/file\/d\/([\w-]+)/) || (url.searchParams.get('id') ? [null, url.searchParams.get('id')] : null);
    if (file) return { ...base, provider: 'google', providerLabel: 'Google Drive', kind: 'file', embed: true, embedUrl: `https://drive.google.com/file/d/${file[1]}/preview` };
    return { ...base, provider: 'google', providerLabel: 'Google Drive' };
  }
  if (host === 'docs.google.com') {
    const doc = path.match(/^\/(document|spreadsheets|presentation|forms)\/d\/(?:e\/)?([\w-]+)/);
    if (doc) {
      const suffix = doc[1] === 'forms' ? 'viewform?embedded=true' : 'preview';
      return { ...base, provider: 'google', providerLabel: 'Google Docs', kind: 'file', embed: true, embedUrl: `https://docs.google.com/${doc[1]}/d/${path.includes('/d/e/') ? 'e/' : ''}${doc[2]}/${suffix}` };
    }
    return { ...base, provider: 'google', providerLabel: 'Google Docs' };
  }

  // Dropbox: الملفات المعروضة فقط، أما المجلدات فتُفتح في تبويب جديد
  if (/(^|\.)dropbox\.com$/.test(host) || host.endsWith('dropboxusercontent.com')) {
    const isFolder = /^\/(sh|scl\/fo)\//.test(path);
    const previewable = imageExt.test(path) || pdfExt.test(path) || videoExt.test(path);
    if (!isFolder && previewable) {
      const raw = new URL(href); raw.searchParams.delete('dl'); raw.searchParams.set('raw', '1');
      return { ...base, provider: 'dropbox', providerLabel: 'Dropbox', kind: 'file', embed: true, embedUrl: raw.href };
    }
    return { ...base, provider: 'dropbox', providerLabel: 'Dropbox', kind: isFolder ? 'folder' : 'file' };
  }

  // خادم التخزين (Synology QuickConnect) يمنع العرض داخل مواقع أخرى
  if (host.endsWith('quickconnect.to') || host.includes('synology')) return { ...base, provider: 'nas', providerLabel: 'خادم التخزين', kind: 'folder' };

  if (host.endsWith('onedrive.live.com') || host === '1drv.ms' || host.endsWith('sharepoint.com')) return { ...base, provider: 'microsoft', providerLabel: 'Microsoft OneDrive' };

  if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtu.be') {
    const id = host === 'youtu.be' ? path.slice(1) : url.searchParams.get('v');
    if (id) return { ...base, provider: 'video', providerLabel: 'YouTube', kind: 'video', embed: true, embedUrl: `https://www.youtube.com/embed/${id}` };
  }

  if (pdfExt.test(path) || imageExt.test(path) || videoExt.test(path)) return { ...base, provider: 'web', providerLabel: host, kind: 'file', embed: true, embedUrl: href };
  return { ...base, provider: 'web', providerLabel: host };
}

// تسخين الاتصال بمصدر الرابط عند اقتراب المستخدم منه ليفتح أسرع
const warmed = new Set();
export function warmLink(raw) {
  const info = analyzeLink(raw);
  if (!info.valid) return;
  const origin = new URL(info.embed ? info.embedUrl : info.href).origin;
  if (warmed.has(origin)) return;
  warmed.add(origin);
  const link = document.createElement('link');
  link.rel = 'preconnect'; link.href = origin; link.crossOrigin = '';
  document.head.appendChild(link);
}

export const providerIcon = provider => ({ google: '▲', dropbox: '◈', nas: '▣', microsoft: '◫', video: '▶', web: '↗', none: '○' }[provider] || '↗');
