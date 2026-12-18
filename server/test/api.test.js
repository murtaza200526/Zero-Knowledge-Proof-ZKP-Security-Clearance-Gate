// API tests against a fake chain (no node needed) and the real verification
// keys. Run "npm run circuits:build" first so server/zk and the fixtures exist.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import request from 'supertest';
import { Wallet, getAddress } from 'ethers';
import * as snarkjs from 'snarkjs';
import {
  MerkleTree,
  buildCircuitInput,
  credentialLeaf,
  currentEpoch,
  identityCommitment,
  randomFieldElement,
  toHex,
} from '@zkgate/core';
import { createApp } from '../src/app.js';
import { syncChainLog } from '../src/accessLog.js';
import { openDatabase } from '../src/db.js';
import { createVerifier } from '../src/zk.js';
import { createLogger } from '../src/logger.js';
import { seedDefaults } from '../src/seedDefaults.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const FIXTURES = join(HERE, '..', '..', 'contracts', 'test', 'fixtures');
const GATE = { id: 1, name: 'Operations Archive', slug: 'operations-archive', minLevel: 3, groupId: 1, passDuration: 1800, active: true };

function fakeChain() {
  const state = { root: null, leafCount: 0, used: new Set(), roles: new Map(), passes: new Map(), paused: false, submitted: [] };
  return {
    state,
    address: '0x5FbDB2315678afecb367f032d93F642f64180aa3',
    chainId: 31337,
    deployBlock: 0,
    relayerAddress: '0x70997970C51812dc3A010C7d01b50e0d17dc79C8',
    ping: async () => true,
    getGates: async () => [GATE],
    getGate: async (id) => (id === GATE.id ? GATE : null),
    isPaused: async () => state.paused,
    rootInfo: async () => ({ root: state.root, leafCount: state.leafCount, updatedAt: 1 }),
    isKnownRoot: async (r) => state.root !== null && BigInt(r) === BigInt(state.root),
    isNullifierUsed: async (n) => state.used.has(BigInt(n)),
    latestTimestamp: async () => Math.floor(Date.now() / 1000),
    passExpiry: async (_g, a) => state.passes.get(getAddress(a)) ?? 0,
    roles: async (a) => state.roles.get(getAddress(a)) ?? [],
    relayerBalance: async () => '10000.0',
    submitAccess: async (args) => {
      state.used.add(BigInt(args.nullifier));
      state.submitted.push(args);
      const validUntil = Math.floor(Date.now() / 1000) + 1800;
      state.passes.set(getAddress(args.recipient), validUntil);
      return { ok: true, txHash: '0x' + 'ab'.repeat(32), blockNumber: 7, validUntil };
    },
    grantedEventsSince: async () => ({ events: [], toBlock: 0 }),
  };
}

let app, db, chain;
const admin = Wallet.createRandom();
const stranger = Wallet.createRandom();
const holder = Wallet.createRandom();

before(() => {
  db = openDatabase(':memory:');
  seedDefaults(db);
  chain = fakeChain();
  chain.state.roles.set(admin.address, ['admin', 'issuer']);
  const config = { jwtSecret: 'test-secret-'.padEnd(48, 'x'), corsOrigins: ['http://localhost:5173'], trustProxy: false, chainName: 'Test', publicRpcUrl: 'http://x', explorerUrl: null };
  app = createApp({ config, db, chain, zk: createVerifier(join(HERE, '..', 'zk')), logger: createLogger('silent'), rateLimits: { relay: 6, auth: 50 } });
});
after(async () => {
  db.close();
  await globalThis.curve_bn128?.terminate();
});

async function signIn(wallet, purpose = 'admin') {
  const n = await request(app).post('/api/auth/nonce').send({ address: wallet.address, purpose });
  assert.equal(n.status, 200);
  const signature = await wallet.signMessage(n.body.message);
  return request(app).post('/api/auth/verify').send({ address: wallet.address, nonce: n.body.nonce, signature });
}

// ---------------------------------------------------------------------------

test('health, config and security headers', async () => {
  const h = await request(app).get('/api/health');
  assert.equal(h.status, 200);
  assert.equal(h.headers['x-powered-by'], undefined);
  assert.match(h.headers['content-security-policy'], /default-src 'none'/);
  assert.equal(h.headers['cache-control'], 'no-store');
  const c = await request(app).get('/api/config');
  assert.equal(c.body.gates[0].minLevel, 3);
  assert.equal(c.body.groups.length, 3);
  assert.equal(JSON.stringify(c.body).includes('PRIVATE'), false);
});

test('CORS only allows the configured origin', async () => {
  const ok = await request(app).get('/api/health').set('Origin', 'http://localhost:5173');
  assert.equal(ok.headers['access-control-allow-origin'], 'http://localhost:5173');
  const bad = await request(app).get('/api/health').set('Origin', 'https://evil.example');
  assert.equal(bad.headers['access-control-allow-origin'], undefined);
});

test('unknown routes and malformed input return JSON errors without echoing input', async () => {
  const r404 = await request(app).get('/api/nope');
  assert.equal(r404.status, 404);
  assert.equal(r404.body.error.code, 'not_found');
  const bad = await request(app).post('/api/relay').send({ route: 'clearance', gateId: 1, proof: {}, publicSignals: ['<script>'] });
  assert.equal(bad.status, 400);
  assert.equal(bad.body.error.code, 'invalid_request');
  assert.equal(JSON.stringify(bad.body).includes('<script>'), false);
  const json = await request(app).post('/api/relay').set('Content-Type', 'application/json').send('{"oops"');
  assert.equal(json.status, 400);
  const big = await request(app).post('/api/relay').send({ pad: 'x'.repeat(40_000) });
  assert.equal(big.status, 413);
});

test('admin routes require a signed-in issuer', async () => {
  assert.equal((await request(app).get('/api/admin/members')).status, 401);
  assert.equal((await request(app).get('/api/admin/members').set('Authorization', 'Bearer not.a.token')).status, 401);
  const r = await signIn(stranger);
  assert.equal(r.status, 403);
  assert.equal(r.body.error.code, 'not_issuer');
});

test('nonces are single-use and signatures must match the address', async () => {
  const n = await request(app).post('/api/auth/nonce').send({ address: admin.address, purpose: 'admin' });
  const wrongSig = await stranger.signMessage(n.body.message);
  const bad = await request(app).post('/api/auth/verify').send({ address: admin.address, nonce: n.body.nonce, signature: wrongSig });
  assert.equal(bad.status, 401);
  const n2 = await request(app).post('/api/auth/nonce').send({ address: admin.address, purpose: 'admin' });
  const sig = await admin.signMessage(n2.body.message);
  const ok = await request(app).post('/api/auth/verify').send({ address: admin.address, nonce: n2.body.nonce, signature: sig });
  assert.equal(ok.status, 200);
  const replay = await request(app).post('/api/auth/verify').send({ address: admin.address, nonce: n2.body.nonce, signature: sig });
  assert.equal(replay.status, 401);
});

test('an admin token is rejected for archive access, and vice versa', async () => {
  const { body } = await signIn(admin);
  const r = await request(app).get('/api/archive').set('Authorization', `Bearer ${body.token}`);
  assert.equal(r.status, 401);
});

// ---------------------------------------------------------------------------
// Full member lifecycle with a REAL proof

const member = { secret: randomFieldElement() };
member.commitment = toHex(identityCommitment(member.secret));
member.issued = { level: 4, groupId: 1, expiry: Math.floor(Date.now() / 1000) + 365 * 86400 };

test('issuer adds members, validates input and prepares a root', async () => {
  const { body } = await signIn(admin);
  const auth = { Authorization: `Bearer ${body.token}` };
  const invalid = await request(app).post('/api/admin/members').set(auth).send({ commitment: '0x1234', level: 9, groupId: 1, expiry: 1 });
  assert.equal(invalid.status, 400);
  const add = await request(app).post('/api/admin/members').set(auth).send({ commitment: member.commitment, ...member.issued });
  assert.equal(add.status, 201);
  const dup = await request(app).post('/api/admin/members').set(auth).send({ commitment: member.commitment, ...member.issued });
  assert.equal(dup.status, 409);
  for (let i = 0; i < 4; i++) {
    const c = toHex(identityCommitment(randomFieldElement()));
    await request(app).post('/api/admin/members').set(auth).send({ commitment: c, level: 2, groupId: 2, expiry: member.issued.expiry });
  }
  // Before publishing the credential reads as pending.
  const pending = await request(app).get(`/api/credentials/${member.commitment}`);
  assert.equal(pending.body.status, 'pending');
  assert.equal(pending.body.level, 4);

  const prep = await request(app).post('/api/admin/root/prepare').set(auth).send({});
  assert.equal(prep.status, 200);
  chain.state.root = prep.body.root; // the issuer publishes from their wallet
  chain.state.leafCount = prep.body.leafCount;

  const active = await request(app).get(`/api/credentials/${member.commitment}`);
  assert.equal(active.body.status, 'active');
  const tree = await request(app).get('/api/tree');
  assert.equal(tree.body.inSync, true);
  assert.equal(tree.body.memberCount, 5);
  assert.equal(new MerkleTree(tree.body.leaves).root, BigInt(prep.body.root));
});

async function proveFor(recipient, route = 'clearance') {
  const tree = await request(app).get('/api/tree');
  const t = new MerkleTree(tree.body.leaves);
  const leaf = credentialLeaf({ identityCommitment: member.commitment, ...member.issued });
  const input = buildCircuitInput({ secret: member.secret, issued: member.issued, merkleProof: t.proof(t.indexOf(leaf)), root: t.root, route, gate: GATE, epoch: currentEpoch(), recipient });
  return snarkjs.groth16.fullProve(input, join(FIXTURES, `${route}.wasm`), join(FIXTURES, `${route}_final.zkey`));
}

test('relay rejects a forged proof without submitting it, and logs no private data', async () => {
  const { proof, publicSignals } = await proveFor(holder.address);
  const forged = { ...proof, pi_a: [proof.pi_a[0], proof.pi_a[1], proof.pi_a[2]].map((v, i) => (i === 0 ? (BigInt(v) + 1n).toString() : v)) };
  const r = await request(app).post('/api/relay').send({ route: 'clearance', gateId: 1, proof: forged, publicSignals });
  assert.equal(r.status, 422);
  assert.equal(r.body.error.code, 'invalid_proof');
  assert.equal(chain.state.submitted.length, 0);
  const mismatch = await request(app).post('/api/relay').send({ route: 'clearance', gateId: 1, proof, publicSignals: publicSignals.map((s, i) => (i === 2 ? '1' : s)) });
  assert.equal(mismatch.status, 400);
  assert.equal(mismatch.body.error.code, 'policy_mismatch');
  const dump = JSON.stringify(db.listLog());
  assert.equal(dump.includes(member.commitment), false);
  assert.equal(dump.includes(member.secret.toString()), false);
});

test('relay accepts a real proof once and rejects the replay', async () => {
  const { proof, publicSignals } = await proveFor(holder.address);
  const ok = await request(app).post('/api/relay').send({ route: 'clearance', gateId: 1, proof, publicSignals });
  assert.equal(ok.status, 200, JSON.stringify(ok.body));
  assert.equal(ok.body.status, 'granted');
  assert.equal(chain.state.submitted.length, 1);
  assert.equal(getAddress(chain.state.submitted[0].recipient), holder.address);

  const replay = await request(app).post('/api/relay').send({ route: 'clearance', gateId: 1, proof, publicSignals });
  assert.equal(replay.status, 409);
  assert.equal(replay.body.error.code, 'nullifier_used');

  // The public log entry for this code contains only public facts.
  const entry = await request(app).get(`/api/log/${ok.body.nullifierHash}`);
  assert.equal(entry.status, 200);
  assert.deepEqual(Object.keys(entry.body).sort(), ['claim', 'createdAt', 'gateId', 'nullifierHash', 'result', 'route', 'txHash', 'via']);
  assert.equal(entry.body.claim, 'level ≥ 3');
});

test('the pass holder can open the archive with a wallet signature', async () => {
  const s = await signIn(holder, 'archive');
  assert.equal(s.status, 200);
  const a = await request(app).get('/api/archive').set('Authorization', `Bearer ${s.body.token}`);
  assert.equal(a.status, 200);
  assert.ok(a.body.documents.length > 0);
  const none = await signIn(stranger, 'archive');
  assert.equal(none.status, 403);
  assert.equal(none.body.error.code, 'no_pass');
});

test('revocation removes the member from the next root', async () => {
  const { body } = await signIn(admin);
  const auth = { Authorization: `Bearer ${body.token}` };
  const members = await request(app).get('/api/admin/members').set(auth);
  const m = members.body.members.find((x) => x.commitment === member.commitment);
  assert.ok(m);
  assert.equal(JSON.stringify(members.body).includes('"leaf"'), false);
  assert.equal((await request(app).post(`/api/admin/members/${m.id}/revoke`).set(auth).send({})).status, 200);
  assert.equal((await request(app).post(`/api/admin/members/${m.id}/revoke`).set(auth).send({})).status, 409);
  const root = await request(app).get('/api/admin/root').set(auth);
  assert.equal(root.body.pending.revoked, 1);
  assert.equal(root.body.inSync, false);
  const lookup = await request(app).get(`/api/credentials/${member.commitment}`);
  assert.equal(lookup.body.status, 'revoked');
});

test('relay is rate limited', async () => {
  let last;
  for (let i = 0; i < 8; i++) last = await request(app).post('/api/relay').send({});
  assert.equal(last.status, 429);
  assert.equal(last.body.error.code, 'rate_limited');
});

test('the access log starts again from the deploy block when the chain is redeployed', async () => {
  const asked = [];
  const chainOf = (deploymentId, toBlock) => ({
    deploymentId,
    deployBlock: 3,
    grantedEventsSince: async (from) => {
      asked.push(from);
      return { events: [], toBlock };
    },
  });
  const fresh = openDatabase(':memory:');
  const logger = createLogger('silent');
  await syncChainLog({ db: fresh, chain: chainOf('first', 90), logger });
  await syncChainLog({ db: fresh, chain: chainOf('first', 95), logger });
  await syncChainLog({ db: fresh, chain: chainOf('second', 5), logger });
  assert.deepEqual(asked, [3, 90, 3]);
  fresh.close();
});
