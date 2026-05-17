export function formatCurrency(value, locale = 'pt-BR', currency = 'BRL') {
  const safeValue = Number(value) || 0;
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
  }).format(safeValue);
}

export function toNumber(value) {
  if (typeof value === 'number') return value;
  return parseFloat(String(value || '0').replace(',', '.')) || 0;
}

export function formatPercent(value, digits = 0) {
  const safeValue = Number(value) || 0;
  return `${safeValue.toFixed(digits)}%`;
}

export function formatDate(value, locale = 'pt-BR') {
  if (!value) return '';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat(locale).format(date);
}

export function formatDateTime(value, locale = 'pt-BR') {
  if (!value) return '';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat(locale, {
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(date);
}

export function slugify(text) {
  return String(text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function truncate(text, max = 80) {
  const value = String(text || '');
  if (value.length <= max) return value;
  return `${value.slice(0, max).trim()}…`;
}