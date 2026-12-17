// Issuer registry on Node's built-in SQLite. All queries use bound parameters.
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { TREE_DEPTH } from '@zkgate/core';

const SCHEMA = `
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS groups (
  id          INTEGER PRIMARY KEY,
  slug        TEXT NOT NULL UNIQUE,
  name        TEXT NOT NULL,
  created_at  INTEGER NOT NULL
);

-- One row per issued credential. Only the commitment is stored: no names.
CREATE TABLE IF NOT EXISTS members (
  id          INTEGER PRIMARY KEY,
  commitment  TEXT NOT NULL UNIQUE,
  level       INTEGER NOT NULL CHECK (level BETWEEN 1 AND 255),
  group_id    INTEGER NOT NULL REFERENCES groups(id),
  expiry      INTEGER NOT NULL,
  leaf        TEXT NOT NULL,
  leaf_index  INTEGER NOT NULL UNIQUE,
  status      TEXT NOT NULL CHECK (status IN ('active', 'revoked')),
  created_at  INTEGER NOT NULL,
  revoked_at  INTEGER
);

-- Leaf lists for every root the issuer prepared, so clients can download the
-- exact list behind the root that is live on-chain.
CREATE TABLE IF NOT EXISTS snapshots (
  root        TEXT PRIMARY KEY,
  leaves      TEXT NOT NULL,
  leaf_count  INTEGER NOT NULL,
  created_at  INTEGER NOT NULL
);

-- Access log: what was proved, never who proved it. No IP, no wallet signature.
CREATE TABLE IF NOT EXISTS access_log (
  id          INTEGER PRIMARY KEY,
  created_at  INTEGER NOT NULL,
  gate_id     INTEGER NOT NULL,
  route       TEXT NOT NULL,
  claim       TEXT NOT NULL,
  nullifier   TEXT,
  result      TEXT NOT NULL CHECK (result IN ('granted', 'rejected')),
  reason      TEXT,
  tx_hash     TEXT,
  via         TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS access_log_granted ON access_log(nullifier) WHERE result = 'granted';

CREATE TABLE IF NOT EXISTS nonces (
  nonce       TEXT PRIMARY KEY,
  address     TEXT NOT NULL,
  purpose     TEXT NOT NULL,
  message     TEXT NOT NULL,
  expires_at  INTEGER NOT NULL,
  used        INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS meta (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
`;

const MAX_LEAVES = 2 ** TREE_DEPTH;

export function openDatabase(file) {
  if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec(SCHEMA);
  return createRepo(db);
}

function createRepo(db) {
  const q = (sql) => db.prepare(sql);
  const now = () => Date.now();

  const stmts = {
    groups: q('SELECT g.id, g.slug, g.name, (SELECT COUNT(*) FROM members m WHERE m.group_id = g.id AND m.status = \'active\') AS activeMembers FROM groups g ORDER BY g.id'),
    groupById: q('SELECT id, slug, name FROM groups WHERE id = ?'),
    groupBySlug: q('SELECT id FROM groups WHERE slug = ?'),
    maxGroupId: q('SELECT COALESCE(MAX(id), 0) AS id FROM groups'),
    insertGroup: q('INSERT INTO groups (id, slug, name, created_at) VALUES (?, ?, ?, ?)'),

    members: q('SELECT m.id, m.commitment, m.level, m.group_id AS groupId, g.name AS groupName, m.expiry, m.leaf, m.leaf_index AS leafIndex, m.status, m.created_at AS createdAt, m.revoked_at AS revokedAt FROM members m JOIN groups g ON g.id = m.group_id ORDER BY m.leaf_index'),
    memberByCommitment: q('SELECT id, commitment, level, group_id AS groupId, expiry, leaf, status FROM members WHERE commitment = ?'),
    memberById: q('SELECT id, status FROM members WHERE id = ?'),
    nextLeafIndex: q('SELECT COALESCE(MAX(leaf_index) + 1, 0) AS idx FROM members'),
    insertMember: q('INSERT INTO members (commitment, level, group_id, expiry, leaf, leaf_index, status, created_at) VALUES (?, ?, ?, ?, ?, ?, \'active\', ?)'),
    revokeMember: q('UPDATE members SET status = \'revoked\', revoked_at = ? WHERE id = ? AND status = \'active\''),
    memberCounts: q('SELECT SUM(status = \'active\') AS active, SUM(status = \'revoked\') AS revoked FROM members'),
    leafRows: q('SELECT leaf, leaf_index AS leafIndex, status FROM members ORDER BY leaf_index'),

    snapshot: q('SELECT root, leaves, leaf_count AS leafCount, created_at AS createdAt FROM snapshots WHERE root = ?'),
    upsertSnapshot: q('INSERT INTO snapshots (root, leaves, leaf_count, created_at) VALUES (?, ?, ?, ?) ON CONFLICT(root) DO NOTHING'),

    insertLog: q('INSERT OR IGNORE INTO access_log (created_at, gate_id, route, claim, nullifier, result, reason, tx_hash, via) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'),
    log: q('SELECT id, created_at AS createdAt, gate_id AS gateId, route, claim, nullifier AS nullifierHash, result, reason, tx_hash AS txHash, via FROM access_log ORDER BY created_at DESC, id DESC LIMIT ?'),
    logByNullifier: q('SELECT created_at AS createdAt, gate_id AS gateId, route, claim, nullifier AS nullifierHash, result, tx_hash AS txHash, via FROM access_log WHERE nullifier = ? AND result = \'granted\''),
    logCounts: q('SELECT SUM(result = \'granted\') AS granted, SUM(result = \'rejected\') AS rejected FROM access_log WHERE created_at >= ?'),

    insertNonce: q('INSERT INTO nonces (nonce, address, purpose, message, expires_at) VALUES (?, ?, ?, ?, ?)'),
    nonce: q('SELECT nonce, address, purpose, message, expires_at AS expiresAt, used FROM nonces WHERE nonce = ?'),
    useNonce: q('UPDATE nonces SET used = 1 WHERE nonce = ? AND used = 0'),
    purgeNonces: q('DELETE FROM nonces WHERE expires_at < ?'),

    getMeta: q('SELECT value FROM meta WHERE key = ?'),
    setMeta: q('INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'),
  };

  return {
    raw: db,
    close: () => db.close(),

    // Groups ----------------------------------------------------------------
    listGroups: () => stmts.groups.all().map((g) => ({ ...g, activeMembers: Number(g.activeMembers) })),
    getGroup: (id) => stmts.groupById.get(id) ?? null,
    addGroup(name) {
      const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      if (stmts.groupBySlug.get(slug)) return { error: 'duplicate' };
      const id = Number(stmts.maxGroupId.get().id) + 1;
      stmts.insertGroup.run(id, slug, name, now());
      return { group: { id, slug, name } };
    },
    ensureGroup(id, slug, name) {
      if (!stmts.groupById.get(id)) stmts.insertGroup.run(id, slug, name, now());
    },

    // Members ---------------------------------------------------------------
    listMembers: () => stmts.members.all(),
    getMemberByCommitment: (c) => stmts.memberByCommitment.get(c) ?? null,
    addMember({ commitment, level, groupId, expiry, leaf }) {
      if (stmts.memberByCommitment.get(commitment)) return { error: 'duplicate' };
      const idx = Number(stmts.nextLeafIndex.get().idx);
      if (idx >= MAX_LEAVES) return { error: 'full' };
      const r = stmts.insertMember.run(commitment, level, groupId, expiry, leaf, idx, now());
      return { id: Number(r.lastInsertRowid), leafIndex: idx };
    },
    revokeMember(id) {
      const m = stmts.memberById.get(id);
      if (!m) return { error: 'not_found' };
      if (m.status !== 'active') return { error: 'already_revoked' };
      stmts.revokeMember.run(now(), id);
      return { ok: true };
    },
    memberCounts() {
      const r = stmts.memberCounts.get();
      return { active: Number(r.active ?? 0), revoked: Number(r.revoked ?? 0) };
    },
    /** Leaf list in index order with revoked members zeroed: the next root to publish. */
    pendingLeaves: () => stmts.leafRows.all().map((r) => (r.status === 'active' ? r.leaf : '0x' + '0'.repeat(64))),

    // Snapshots -------------------------------------------------------------
    getSnapshot(root) {
      const s = stmts.snapshot.get(root);
      return s ? { ...s, leaves: JSON.parse(s.leaves) } : null;
    },
    saveSnapshot(root, leaves) {
      stmts.upsertSnapshot.run(root, JSON.stringify(leaves), leaves.length, now());
    },

    // Access log ------------------------------------------------------------
    addLog({ createdAt = now(), gateId, route, claim, nullifier = null, result, reason = null, txHash = null, via }) {
      stmts.insertLog.run(createdAt, gateId, route, claim, nullifier, result, reason, txHash, via);
    },
    listLog: (limit = 200) => stmts.log.all(limit),
    getGrantedLog: (nullifier) => stmts.logByNullifier.get(nullifier) ?? null,
    logCounts(sinceMs) {
      const r = stmts.logCounts.get(sinceMs);
      return { granted: Number(r.granted ?? 0), rejected: Number(r.rejected ?? 0) };
    },

    // Nonces ----------------------------------------------------------------
    createNonce: (n) => stmts.insertNonce.run(n.nonce, n.address, n.purpose, n.message, n.expiresAt),
    getNonce: (nonce) => stmts.nonce.get(nonce) ?? null,
    /** Atomically marks a nonce used; false if it was already used. */
    consumeNonce: (nonce) => Number(stmts.useNonce.run(nonce).changes) === 1,
    purgeNonces: () => stmts.purgeNonces.run(now()),

    // Meta ------------------------------------------------------------------
    getMeta: (key) => stmts.getMeta.get(key)?.value ?? null,
    setMeta: (key, value) => stmts.setMeta.run(key, String(value)),
  };
}
