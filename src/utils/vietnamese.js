const STOP_WORDS = new Set([
  'cho', 'hoi', 'toi', 'minh', 'bac', 'ong', 'ba', 'co', 'chu', 'chau', 'em', 'anh', 'chi',
  'voi', 'nha', 'nhe', 'a', 'oi', 'la', 'gi', 'nao', 'sao', 'the', 'nay', 'kia', 'do',
  'co', 'khong', 'duoc', 'hay', 'va', 'hoac', 'cua', 'tren', 'duoi', 'trong', 'ngoai',
  'muon', 'can', 'giup', 'chi', 'day', 'huong', 'dan', 'cach', 'lam', 'nhu', 'the', 'nao',
  'tu', 'den', 've', 'mot', 'nhung', 'cac', 'cai', 'chiec', 'bi', 'dang', 'da', 'se',
]);

export function removeVietnameseTones(str = '') {
  return String(str)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D');
}

export function normalizeText(str = '') {
  return removeVietnameseTones(str)
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function tokenize(str = '', { removeStopWords = true } = {}) {
  const normalized = normalizeText(str);
  if (!normalized) return [];
  const tokens = normalized.split(' ').filter(Boolean);
  if (!removeStopWords) return tokens;
  return tokens.filter((t) => t.length > 1 && !STOP_WORDS.has(t));
}

export function capitalizeHonorific(honorific = 'bác') {
  const clean = String(honorific || 'bác').trim().toLowerCase();
  if (!clean) return 'Bác';
  return clean.charAt(0).toUpperCase() + clean.slice(1);
}

export function applyHonorific(text, honorific = 'bác') {
  const lower = String(honorific || 'bác').trim().toLowerCase();
  if (lower === 'bác') return text;
  const upper = capitalizeHonorific(lower);
  return text.replace(/\bBác\b/g, upper).replace(/\bbác\b/g, lower);
}
