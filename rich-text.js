const ALLOWED_TAGS = /^(strong|em|u|span|b|i|font)$/i;
const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

function safeStyle(style = '') {
  const color = normalizeColor(style.match(/(?:^|;)\s*color\s*:\s*([^;]+)\s*(?:;|$)/i)?.[1] || '');
  const size = style.match(/(?:^|;)\s*font-size\s*:\s*(\d{1,2})px\s*(?:;|$)/i)?.[1];
  return [color && `color:${color}`, size && `font-size:${Math.min(48, Math.max(10, Number(size)))}px`].filter(Boolean).join(';');
}

function normalizeColor(value = '') {
  const color = String(value).trim();
  if (/^#[0-9a-f]{3,8}$/i.test(color)) return color;
  const rgb = color.match(/^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})(?:\s*,\s*[\d.]+)?\s*\)$/i);
  if (!rgb) return '';
  return `#${rgb.slice(1, 4).map(channel => Math.min(255, Number(channel)).toString(16).padStart(2, '0')).join('')}`;
}

function safeFontSize(value = '') {
  const size = Number(value);
  if (!Number.isFinite(size)) return '';
  const px = ({ 1: 10, 2: 13, 3: 16, 4: 18, 5: 24, 6: 32, 7: 48 })[size] || size;
  return `${Math.min(48, Math.max(10, px))}px`;
}

export function sanitizeRichText(value = '') {
  let html = String(value ?? '').replace(CONTROL_CHARS, '');
  html = html.replace(/<!--[\s\S]*?-->/g, '');
  html = html.replace(/<\/?([a-z][\w-]*)([^>]*)>/gi, (full, tag, attrs) => {
    if (!ALLOWED_TAGS.test(tag)) return '';
    const normalizedTag = tag.toLowerCase();
    if (full.startsWith('</')) {
      if (normalizedTag === 'b') return '</strong>';
      if (normalizedTag === 'i') return '</em>';
      return `</${normalizedTag === 'font' ? 'span' : normalizedTag}>`;
    }
    if (normalizedTag === 'b') return '<strong>';
    if (normalizedTag === 'i') return '<em>';
    if (normalizedTag === 'font') {
      const color = normalizeColor(attrs.match(/\bcolor\s*=\s*["']([^"']*)["']/i)?.[1] || '');
      const size = safeFontSize(attrs.match(/\bsize\s*=\s*["']([^"']*)["']/i)?.[1] || '');
      const style = [color && `color:${color}`, size && `font-size:${size}`].filter(Boolean).join(';');
      return style ? `<span style="${style}">` : '<span>';
    }
    if (normalizedTag !== 'span') return `<${normalizedTag}>`;
    const style = safeStyle(attrs.match(/\bstyle\s*=\s*["']([^"']*)["']/i)?.[1] || '');
    return style ? `<span style="${style}">` : '<span>';
  });
  return html.trim();
}
