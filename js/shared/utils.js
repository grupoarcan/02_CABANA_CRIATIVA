export function slugify(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

export function normalizeImageUrl(url) {
  const raw = String(url || '').trim();
  if (!raw) return 'https://i.imgur.com/qa9Fr0D.jpeg';

  if (raw.includes('imgur.com/') && !raw.includes('i.imgur.com/')) {
    const clean = raw.split('?')[0].split('#')[0].replace(/\/+$/, '');
    const id = clean.split('/').pop();

    if (id && !id.includes('.')) {
      return `https://i.imgur.com/${id}.jpg`;
    }
  }

  return raw;
}

export function normalizeWhatsAppNumber(value) {
  return String(value || '').replace(/\D+/g, '');
}

export function normalizeInstagramValue(value) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  if (/^https?:\/\//i.test(raw)) return raw;
  const cleaned = raw.replace(/^@+/, '').replace(/^instagram\.com\//i, '').replace(/^www\.instagram\.com\//i, '').replace(/^https?:\/\/instagram\.com\//i, '').replace(/^https?:\/\/www\.instagram\.com\//i, '').replace(/^\/+|\/+$/g, '');
  return cleaned ? `https://www.instagram.com/${cleaned}` : '';
}

export function normalizeSiteUrl(value) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  if (/^https?:\/\//i.test(raw)) return raw;
  return `https://${raw.replace(/^\/+/, '')}`;
}

export function normalizeWhatsAppLink(value) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  if (/^https?:\/\//i.test(raw)) return raw;
  const cleaned = raw.replace(/^\/+/, '').replace(/^chat\.whatsapp\.com\//i, '').replace(/^whatsapp\.com\/channel\//i, '').replace(/^whatsapp\.com\//i, '');
  if (raw.toLowerCase().includes('channel') || /^[A-Za-z0-9]{20,}$/.test(cleaned)) {
    return `https://whatsapp.com/channel/${cleaned}`;
  }
  return `https://chat.whatsapp.com/${cleaned}`;
}

export function safeJsonParse(value, fallback = null) {
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
}
