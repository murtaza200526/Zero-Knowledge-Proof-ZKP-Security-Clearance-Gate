// Encrypted credential vault kept in localStorage.
//
// The identity secret is the one value that must never leave this device. It is
// stored only as AES-GCM ciphertext, under a key derived from the member's
// passphrase with PBKDF2-SHA-256. The decrypted vault exists only in memory.


const STORAGE_KEY = 'zkgate.vault.v1';
const PBKDF2_ITERATIONS = 310_000;
export const MIN_PASSPHRASE_LENGTH = 10;

const enc = new TextEncoder();
const dec = new TextDecoder();

const b64 = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes)));
const unb64 = (str) => Uint8Array.from(atob(str), (c) => c.charCodeAt(0));

async function deriveKey(passphrase, salt, iterations = PBKDF2_ITERATIONS) {
  const base = await crypto.subtle.importKey('raw', enc.encode(passphrase), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

export function vaultExists(storage = localStorage) {
  return storage.getItem(STORAGE_KEY) !== null;
}

export async function sealVault(data, passphrase, storage = localStorage) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(passphrase, salt);
  const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(data)));
  storage.setItem(
    STORAGE_KEY,
    JSON.stringify({ v: 1, kdf: 'PBKDF2-SHA256', iterations: PBKDF2_ITERATIONS, salt: b64(salt), iv: b64(iv), ct: b64(ciphertext) }),
  );
}

export class VaultLockedError extends Error {}

export async function openVault(passphrase, storage = localStorage) {
  const raw = storage.getItem(STORAGE_KEY);
  if (!raw) throw new VaultLockedError('No vault on this device yet.');
  return unseal(JSON.parse(raw), passphrase);
}

async function unseal(box, passphrase) {
  const key = await deriveKey(passphrase, unb64(box.salt), box.iterations);
  try {
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(box.iv) }, key, unb64(box.ct));
    return JSON.parse(dec.decode(plain));
  } catch {
    throw new VaultLockedError('That passphrase does not unlock this vault.');
  }
}

const BACKUP_FORMAT = 'zkgate-backup';
export const MAX_BACKUP_BYTES = 1_000_000;

/** The sealed vault as a file. It is the same ciphertext as on disk: useless without the passphrase. */
export function exportBackup(storage = localStorage) {
  const raw = storage.getItem(STORAGE_KEY);
  if (!raw) throw new Error('There is no vault to back up.');
  return JSON.stringify({ format: BACKUP_FORMAT, createdAt: new Date().toISOString(), vault: JSON.parse(raw) }, null, 2);
}

const isB64 = (v) => typeof v === 'string' && /^[A-Za-z0-9+/]+={0,2}$/.test(v);
const isCredential = (c) =>
  typeof c?.id === 'string' && /^\d{1,78}$/.test(c.secret) && /^0x[0-9a-f]{64}$/.test(c.commitment) && typeof c.createdAt === 'number';

/**
 * Restores a backup onto a device that has no vault. The file is untrusted until
 * AES-GCM has authenticated it, so its shape and KDF cost are checked first, and
 * nothing is written unless it decrypts. Returns the decrypted vault.
 */
export async function restoreBackup(text, passphrase, storage = localStorage) {
  if (storage.getItem(STORAGE_KEY)) throw new Error('This browser already has a vault.');
  let box;
  try {
    const file = JSON.parse(text);
    if (file.format === BACKUP_FORMAT) box = file.vault;
  } catch {
    // Reported below with every other malformed file.
  }
  const sane =
    box?.v === 1 && isB64(box.salt) && isB64(box.iv) && isB64(box.ct) &&
    Number.isInteger(box.iterations) && box.iterations >= PBKDF2_ITERATIONS && box.iterations <= 2_000_000;
  if (!sane) throw new Error('That file is not a Clearance Gate backup.');

  let data;
  try {
    data = await unseal(box, passphrase);
  } catch {
    throw new VaultLockedError('That passphrase does not open this backup.');
  }
  if (!Array.isArray(data.credentials) || !data.credentials.every(isCredential)) throw new Error('That backup is damaged.');
  storage.setItem(STORAGE_KEY, JSON.stringify(box));
  return data;
}

export function destroyVault(storage = localStorage) {
  storage.removeItem(STORAGE_KEY);
}

/** A brand-new credential: a fresh secret and its commitment. Nothing is issued yet. */
export async function newCredential(label) {
  const { identityCommitment, randomFieldElement, toHex } = await import('@zkgate/core');
  const secret = randomFieldElement();
  return {
    id: crypto.randomUUID(),
    label: label?.trim() || 'Credential',
    secret: secret.toString(),
    commitment: toHex(identityCommitment(secret)),
    createdAt: Date.now(),
    issued: null,
    status: 'awaiting-issuer',
  };
}
