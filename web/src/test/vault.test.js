import { describe, expect, it, beforeEach } from 'vitest';
import { identityCommitment, toHex } from '@zkgate/core';
import { newCredential, openVault, sealVault, vaultExists, VaultLockedError } from '../lib/vault.js';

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
