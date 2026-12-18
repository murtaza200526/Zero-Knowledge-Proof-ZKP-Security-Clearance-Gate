import { describe, expect, it, beforeEach } from 'vitest';
import { identityCommitment, toHex } from '@zkgate/core';
import { exportBackup, newCredential, openVault, restoreBackup, sealVault, vaultExists, VaultLockedError } from '../lib/vault.js';

describe('credential vault', () => {
  beforeEach(() => localStorage.clear());

  it('creates credentials whose commitment matches their secret', async () => {
    const c = await newCredential('Test');
    expect(c.commitment).toBe(toHex(identityCommitment(c.secret)));
    expect(c.issued).toBeNull();
  });

  it('encrypts at rest and never stores the secret in plain text', async () => {
    const c = await newCredential('Test');
    await sealVault({ credentials: [c] }, 'correct horse battery');
    expect(vaultExists()).toBe(true);
    const raw = localStorage.getItem('zkgate.vault.v1');
    expect(raw).not.toContain(c.secret);
    expect(raw).not.toContain(c.commitment.slice(2));
    const opened = await openVault('correct horse battery');
    expect(opened.credentials[0].secret).toBe(c.secret);
  });

  it('rejects a wrong passphrase', async () => {
    await sealVault({ credentials: [] }, 'correct horse battery');
    await expect(openVault('wrong passphrase!!')).rejects.toBeInstanceOf(VaultLockedError);
  });
});

describe('vault backup', () => {
  const PASS = 'correct horse battery';
  beforeEach(() => localStorage.clear());

  async function backupOf(credentials) {
    await sealVault({ credentials }, PASS);
    const text = exportBackup();
    localStorage.clear();
    return text;
  }

  it('restores every credential on a device with no vault, and leaks nothing in the file', async () => {
    const c = await newCredential('Test');
    const text = await backupOf([c]);
    expect(text).not.toContain(c.secret);
    expect(text).not.toContain(c.commitment.slice(2));
    expect((await restoreBackup(text, PASS)).credentials).toEqual([c]);
    expect((await openVault(PASS)).credentials[0].secret).toBe(c.secret);
  });

  it('writes nothing when the passphrase is wrong or the file was altered', async () => {
    const text = await backupOf([await newCredential('Test')]);
    await expect(restoreBackup(text, 'wrong passphrase!!')).rejects.toBeInstanceOf(VaultLockedError);
    const altered = JSON.parse(text);
    altered.vault.ct = (altered.vault.ct[0] === 'A' ? 'B' : 'A') + altered.vault.ct.slice(1);
    await expect(restoreBackup(JSON.stringify(altered), PASS)).rejects.toThrow();
    expect(vaultExists()).toBe(false);
  });

  it('rejects unrelated files and unreasonable key-derivation settings', async () => {
    const file = JSON.parse(await backupOf([]));
    for (const iterations of [1, 1e12]) {
      const bad = JSON.stringify({ ...file, vault: { ...file.vault, iterations } });
      await expect(restoreBackup(bad, PASS)).rejects.toThrow('not a Clearance Gate backup');
    }
    for (const text of ['not json', '{}', 'null', '[]']) await expect(restoreBackup(text, PASS)).rejects.toThrow('not a Clearance Gate backup');
  });

  it('never overwrites a vault that is already there', async () => {
    const text = await backupOf([]);
    await sealVault({ credentials: [] }, PASS);
    await expect(restoreBackup(text, PASS)).rejects.toThrow('already has a vault');
  });
});
