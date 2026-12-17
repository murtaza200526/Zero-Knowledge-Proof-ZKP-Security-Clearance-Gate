// The member's own verification history. Stored only in this browser: the
// server never keeps a per-person history.
const KEY = 'zkgate.history.v1';
const MAX = 50;

export function loadHistory() {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export function addHistory(entry) {
  const item = { id: crypto.randomUUID(), at: Date.now(), ...entry };
  const list = [item, ...loadHistory()].slice(0, MAX);
  localStorage.setItem(KEY, JSON.stringify(list));
  window.dispatchEvent(new Event('zkgate:history'));
  return item;
}

export function clearHistory() {
  localStorage.removeItem(KEY);
  window.dispatchEvent(new Event('zkgate:history'));
}
