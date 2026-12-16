import bundledKnowledge from '../data/verified-knowledge.json' with { type: 'json' };
import { normalizeText, tokenize, applyHonorific } from '../utils/vietnamese.js';

const CUSTOM_KB_KEY = 'chau_ngoan_custom_kb_v1';
const DELETED_KB_KEY = 'chau_ngoan_deleted_kb_v1';

const kbMemoryStore = new Map();

function getStorageSafe() {
  try {
    if (typeof globalThis.localStorage !== 'undefined' && typeof globalThis.localStorage.getItem === 'function') {
      globalThis.localStorage.getItem('__kb_test__');
      return globalThis.localStorage;
    }
  } catch {
    // fallback to in-memory
  }
  return null;
}

function readStorage(key, fallback) {
  try {
    const s = getStorageSafe();
    const raw = s ? s.getItem(key) : kbMemoryStore.get(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeStorage(key, value) {
  const serialized = JSON.stringify(value);
  kbMemoryStore.set(key, serialized);
  try {
    const s = getStorageSafe();
    if (s) s.setItem(key, serialized);
  } catch {
    // ignore quota errors
  }
}

function mapCategoryLabel(category) {
  const map = {
    dien_thoai: 'Điện thoại & Ứng dụng',
    dien_tu: 'Đồ điện tử gia dụng',
    mon_an: 'Món ăn & Dinh dưỡng',
    an_toan: 'An toàn & Phòng chống lừa đảo',
    kiem_chung: 'Kiểm chứng thông tin',
    khac: 'Đời sống hằng ngày',
  };
  return map[category] || 'Đời sống hằng ngày';
}

export function listKnowledgeEntries(category = '') {
  const custom = readStorage(CUSTOM_KB_KEY, []);
  const deleted = new Set(readStorage(DELETED_KB_KEY, []));
  const customMap = new Map(custom.map((item) => [item.id, item]));

  const merged = [
    ...custom.filter((c) => !deleted.has(c.id)),
    ...bundledKnowledge.filter((b) => !deleted.has(b.id) && !customMap.has(b.id)),
  ];

  if (!category || category === 'all') return merged;
  return merged.filter((item) => item.category === category);
}

export function getKnowledgeById(id) {
  return listKnowledgeEntries().find((item) => item.id === id) || null;
}

export function saveKnowledgeEntry(payload) {
  const custom = readStorage(CUSTOM_KB_KEY, []);
  const id = payload.id || `family-${Date.now()}`;
  const entry = {
    id,
    category: payload.category || 'khac',
    categoryLabel: mapCategoryLabel(payload.category),
    title: String(payload.title || '').trim(),
    summary: String(payload.summary || '').trim(),
    keywords: Array.isArray(payload.keywords)
      ? payload.keywords.map((k) => String(k).trim()).filter(Boolean)
      : String(payload.keywords || '').split(',').map((k) => k.trim()).filter(Boolean),
    steps: Array.isArray(payload.steps)
      ? payload.steps.map((s) => String(s).trim()).filter(Boolean)
      : String(payload.steps || '').split('\n').map((s) => s.trim()).filter(Boolean),
    importantNote: String(payload.importantNote || '').trim(),
    sourceName: String(payload.sourceName || 'Gia đình đã kiểm duyệt').trim(),
    sourceUrl: String(payload.sourceUrl || '').trim(),
    verifiedBy: 'Con cháu / Quản trị trên máy',
    verifiedAt: new Date().toISOString().slice(0, 10),
  };

  const idx = custom.findIndex((c) => c.id === id);
  if (idx >= 0) custom[idx] = entry;
  else custom.unshift(entry);
  writeStorage(CUSTOM_KB_KEY, custom);

  const deleted = readStorage(DELETED_KB_KEY, []).filter((d) => d !== id);
  writeStorage(DELETED_KB_KEY, deleted);
  return entry;
}

export function deleteKnowledgeEntry(id) {
  const custom = readStorage(CUSTOM_KB_KEY, []).filter((c) => c.id !== id);
  writeStorage(CUSTOM_KB_KEY, custom);
  const deleted = Array.from(new Set([...readStorage(DELETED_KB_KEY, []), id]));
  writeStorage(DELETED_KB_KEY, deleted);
}

export function searchKnowledge(query = '') {
  const all = listKnowledgeEntries();
  const normQuery = normalizeText(query);
  const queryTokens = tokenize(query);
  if (!normQuery || queryTokens.length === 0) return { bestMatch: null, related: [] };

  const scored = all.map((entry) => {
    let score = 0;
    const normTitle = normalizeText(entry.title);
    const normKeywords = (entry.keywords || []).map((k) => normalizeText(k));

    for (const kw of normKeywords) {
      if (!kw) continue;
      if (normQuery.includes(kw)) score += 12 + kw.split(' ').length * 2;
      else if (kw.includes(normQuery) && normQuery.length >= 5) score += 10;
    }

    if (normTitle.includes(normQuery) && normQuery.length >= 6) score += 10;

    const titleTokens = new Set(tokenize(entry.title));
    const kwTokens = new Set(normKeywords.flatMap((k) => tokenize(k)));
    const summaryTokens = new Set(tokenize(entry.summary || ''));

    let matched = 0;
    for (const t of queryTokens) {
      if (kwTokens.has(t)) {
        score += 4;
        matched += 1;
      } else if (titleTokens.has(t)) {
        score += 3;
        matched += 1;
      } else if (summaryTokens.has(t)) {
        score += 1.5;
        matched += 1;
      }
    }

    const coverage = queryTokens.length > 0 ? matched / queryTokens.length : 0;
    score += coverage * 6;
    return { entry, score, coverage };
  });

  scored.sort((a, b) => b.score - a.score);
  const top = scored[0];
  const related = scored.filter((s) => s.score >= 7).slice(0, 3).map((s) => s.entry);
  const isStrong = top && (top.score >= 15 || (top.score >= 11 && top.coverage >= 0.55));
  return { bestMatch: isStrong ? top.entry : null, related };
}

export function formatKnowledgeStepByStep(entry, stepIndex = 0, honorific = 'bác') {
  const total = entry.steps.length;
  const safeIndex = Math.max(0, Math.min(stepIndex, total - 1));
  const isFirst = safeIndex === 0;
  const isLast = safeIndex === total - 1;
  const visualId = Array.isArray(entry.stepVisuals) ? entry.stepVisuals[safeIndex] || null : null;

  const lines = [];
  if (isFirst && total > 1) {
    lines.push(`**${entry.title}** (${total} bước):`);
  }

  lines.push(total > 1 ? `👉 **Bước ${safeIndex + 1}/${total}:** ${entry.steps[safeIndex]}` : entry.steps[safeIndex]);

  if (isLast) {
    lines.push('', '✅ Xong rồi ạ!');
    if (entry.importantNote) {
      lines.push(`💡 ${entry.importantNote}`);
    }
  } else {
    lines.push('', 'Bác làm xong chưa ạ? Xong thì nhắn **"Tiếp"** nhé!');
  }

  return {
    reply: applyHonorific(lines.join('\n'), honorific),
    visualId,
    isLast,
    totalSteps: total,
    currentStep: safeIndex + 1,
  };
}

export function formatKnowledgeFull(entry, honorific = 'bác') {
  const visualId = Array.isArray(entry.stepVisuals) ? entry.stepVisuals.find(Boolean) || null : null;
  const lines = [`**${entry.title}:**`, ''];
  entry.steps.forEach((step, idx) => {
    lines.push(`${idx + 1}. ${step}`);
  });
  if (entry.importantNote) {
    lines.push('', `💡 ${entry.importantNote}`);
  }
  return {
    reply: applyHonorific(lines.join('\n'), honorific),
    visualId,
  };
}
