const SETTINGS_KEY = 'chau_ngoan_settings_v2';
const LEGACY_SETTINGS_KEY = 'chau_ngoan_settings_v1';
const SESSION_KEY = 'chau_ngoan_session_v2';
const AUDIT_KEY = 'chau_ngoan_audit_v1';

const DEFAULT_SETTINGS = {
  geminiApiKey: (typeof import.meta !== 'undefined' && import.meta.env?.VITE_GEMINI_API_KEY) || '',
  geminiModel: 'gemini-2.5-flash',
  honorific: 'bác',
  pacingMode: 'step_by_step',
  fontSize: 'large',
  autoTts: false,
  micMode: 'auto',
};

const DEFAULT_SESSION = {
  defaultLocation: null,
  activeTutorial: null,
  activeNews: null,
  activeWeatherTomorrow: null,
  history: [],
};

const memoryStore = new Map();

function getBrowserStorage() {
  try {
    if (typeof globalThis.localStorage !== 'undefined' && typeof globalThis.localStorage.getItem === 'function') {
      globalThis.localStorage.getItem('__test__');
      return globalThis.localStorage;
    }
  } catch {
    // fallback in-memory
  }
  return null;
}

function readRaw(key) {
  const store = getBrowserStorage();
  return store ? store.getItem(key) : memoryStore.get(key);
}

function writeRaw(key, val) {
  memoryStore.set(key, val);
  try {
    const store = getBrowserStorage();
    if (store) store.setItem(key, val);
  } catch {
    // ignore quota errors
  }
}

function readJson(key, fallback) {
  try {
    const raw = readRaw(key);
    return raw ? { ...fallback, ...JSON.parse(raw) } : structuredClone(fallback);
  } catch {
    return structuredClone(fallback);
  }
}

function readList(key) {
  try {
    const raw = readRaw(key);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function getSettings() {
  const rawV2 = readRaw(SETTINGS_KEY);
  if (rawV2) {
    return readJson(SETTINGS_KEY, DEFAULT_SETTINGS);
  }
  // Giữ lại Gemini API Key / cỡ chữ / xưng hô cũ nhưng luôn bật mặc định chia từng bước nhỏ
  const legacyRaw = readRaw(LEGACY_SETTINGS_KEY);
  if (legacyRaw) {
    try {
      const old = JSON.parse(legacyRaw);
      const migrated = {
        ...DEFAULT_SETTINGS,
        geminiApiKey: old.geminiApiKey || DEFAULT_SETTINGS.geminiApiKey,
        honorific: old.honorific || DEFAULT_SETTINGS.honorific,
        fontSize: old.fontSize || DEFAULT_SETTINGS.fontSize,
        autoTts: Boolean(old.autoTts),
        micMode: old.micMode || DEFAULT_SETTINGS.micMode,
        pacingMode: 'step_by_step',
      };
      writeRaw(SETTINGS_KEY, JSON.stringify(migrated));
      return migrated;
    } catch {
      // ignore
    }
  }
  return structuredClone(DEFAULT_SETTINGS);
}

export function updateSettings(patch = {}) {
  const next = { ...getSettings(), ...patch };
  writeRaw(SETTINGS_KEY, JSON.stringify(next));
  return next;
}

export function getSession() {
  return readJson(SESSION_KEY, DEFAULT_SESSION);
}

export function updateSession(patch = {}) {
  const next = { ...getSession(), ...patch };
  writeRaw(SESSION_KEY, JSON.stringify(next));
  return next;
}

export function appendHistory(role, text, inputType = 'text') {
  const session = getSession();
  const history = Array.isArray(session.history) ? [...session.history] : [];
  history.push({
    role,
    text: String(text || '').slice(0, 1200),
    inputType,
    timestamp: new Date().toISOString(),
  });
  updateSession({ history: history.slice(-14) });
}

export function resetSession() {
  const current = getSession();
  updateSession({
    defaultLocation: current.defaultLocation,
    activeTutorial: null,
    activeNews: null,
    activeWeatherTomorrow: null,
    history: [],
  });
}

export function recordAuditLog(entry) {
  const logs = readList(AUDIT_KEY);
  logs.unshift({
    id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    ...entry,
  });
  writeRaw(AUDIT_KEY, JSON.stringify(logs.slice(0, 150)));
}

export function getAuditLogs(limit = 50) {
  return readList(AUDIT_KEY).slice(0, limit);
}
