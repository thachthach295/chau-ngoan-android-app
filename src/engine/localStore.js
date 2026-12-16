const SETTINGS_KEY = 'chau_ngoan_settings_v1';
const SESSION_KEY = 'chau_ngoan_session_v1';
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
    // Node.js or restricted WebView without localStorage
  }
  return null;
}

function readJson(key, fallback) {
  try {
    const store = getBrowserStorage();
    const raw = store ? store.getItem(key) : memoryStore.get(key);
    return raw ? { ...fallback, ...JSON.parse(raw) } : structuredClone(fallback);
  } catch {
    return structuredClone(fallback);
  }
}

function readList(key) {
  try {
    const store = getBrowserStorage();
    const raw = store ? store.getItem(key) : memoryStore.get(key);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function writeJson(key, value) {
  const serialized = JSON.stringify(value);
  memoryStore.set(key, serialized);
  try {
    const store = getBrowserStorage();
    if (store) store.setItem(key, serialized);
  } catch {
    // ignore storage errors
  }
}

export function getSettings() {
  return readJson(SETTINGS_KEY, DEFAULT_SETTINGS);
}

export function updateSettings(patch = {}) {
  const next = { ...getSettings(), ...patch };
  writeJson(SETTINGS_KEY, next);
  return next;
}

export function getSession() {
  return readJson(SESSION_KEY, DEFAULT_SESSION);
}

export function updateSession(patch = {}) {
  const next = { ...getSession(), ...patch };
  writeJson(SESSION_KEY, next);
  return next;
}

export function appendHistory(role, text, inputType = 'text') {
  const session = getSession();
  const history = Array.isArray(session.history) ? [...session.history] : [];
  history.push({
    role,
    text: String(text || '').slice(0, 1500),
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
  writeJson(AUDIT_KEY, logs.slice(0, 150));
}

export function getAuditLogs(limit = 50) {
  return readList(AUDIT_KEY).slice(0, limit);
}
