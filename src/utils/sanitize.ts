

const HTML_ESCAPE: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
  '`': '&#96;',
};

export const escapeHtml = (value: string): string =>
  value.replace(/[&<>"'`]/g, (c) => HTML_ESCAPE[c] ?? c);

export const stripHtml = (value: string): string =>
  value.replace(/<[^>]*>/g, '').replace(/\s{2,}/g, ' ').trim();

export const sanitizeText = (value: unknown, maxLength = 500): string => {
  if (typeof value !== 'string') return '';
  return stripHtml(value).slice(0, maxLength);
};

const UNSAFE_PROTOCOLS = /^\s*(javascript|vbscript|file):/i;

const RASTER_DATAURL = /^data:image\/(?!svg)(?:[a-z0-9_.+-]+);base64,/i;

export const sanitizeUrl = (value: unknown): string => {
  if (typeof value !== 'string') return '';
  const v = value.trim();
  if (!v) return '';
  if (UNSAFE_PROTOCOLS.test(v)) return '';
  if (/^(https?:)?\/\//i.test(v)) return v;
  if (RASTER_DATAURL.test(v)) return v;
  if (v.startsWith('data:')) return '';
  if (v.startsWith('/') || v.startsWith('.')) return v;
  return v;
};

export const isValidEmail = (value: unknown): boolean => {
  if (typeof value !== 'string') return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value.trim());
};