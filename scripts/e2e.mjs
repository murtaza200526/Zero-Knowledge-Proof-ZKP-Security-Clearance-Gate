// End-to-end check against the running stack (chain + deployed contract + API).
// Exercises the real flow: issue a credential, publish the root, prove in
// "the browser" (SnarkJS here), relay, open the archive, replay, revoke.
//
//   npm run chain        (terminal 1)
//   npm run deploy:local && npm run seed
//   npm run server       (terminal 2)
//   npm run e2e
//
// API_URL, RPC_URL and DEPLOYMENT_FILE point it at another stack.
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { Contract, JsonRpcProvider, Wallet } from 'ethers';
import * as snarkjs from 'snarkjs';
import {
  MerkleTree,
  ROUTES,
  buildCircuitInput,
  checkRequirement,
  credentialLeaf,
  currentEpoch,
  identityCommitment,
  randomFieldElement,
  toHex,
  toSolidityProof,
} from '@zkgate/core';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const API = process.env.API_URL ?? 'http://127.0.0.1:4000/api';
const RPC = process.env.RPC_URL ?? 'http://127.0.0.1:8545';
const ZK = join(ROOT, 'web', 'public', 'zk');
// Hardhat public dev accounts: #0 is the deployer (admin + issuer); #3/#4 act as members.
const KEYS = {
  issuer: '0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80',
  alice: '0x7c852118294e51e653712a81e05800f419141751be58f605c371e15141b007a6',
  bob: '0x47e179ec197488593b187f80a00eb0da91f1b9d0b13f8733639f19c30a34926a',
};

const provider = new JsonRpcProvider(RPC, 31337, { staticNetwork: true });
const issuer = new Wallet(KEYS.issuer, provider);
const alice = new Wallet(KEYS.alice, provider);
const bob = new Wallet(KEYS.bob, provider);
const deployment = JSON.parse(readFileSync(process.env.DEPLOYMENT_FILE ?? join(ROOT, 'contracts', 'deployments', 'localhost.json'), 'utf8'));
const gateContract = new Contract(deployment.address, deployment.abi, issuer);

let passed = 0;
function ok(label) {
  passed++;
  console.log(`  \x1b[32m✓\x1b[0m ${label}`);
}
function fail(label, detail) {
  console.error(`  \x1b[31m✗ ${label}\x1b[0m\n    ${detail}`);
  globalThis.curve_bn128?.terminate();
  process.exit(1);
}
function expect(cond, label, detail = '') {
  cond ? ok(label) : fail(label, detail);
}

async function api(path, { method = 'GET', body, token } = {}) {
  const res = await fetch(API + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, body: await res.json().catch(() => null) };
}

async function signIn(wallet, purpose) {
  const n = await api('/auth/nonce', { method: 'POST', body: { address: wallet.address, purpose } });
  const signature = await wallet.signMessage(n.body.message);
  return api('/auth/verify', { method: 'POST', body: { address: wallet.address, nonce: n.body.nonce, signature } });
}

function newMember(level, groupId) {
  const secret = randomFieldElement();
  return { secret, commitment: toHex(identityCommitment(secret)), issued: { level, groupId, expiry: Math.floor(Date.now() / 1000) + 365 * 86400 } };
}

async function prove(member, route, recipient, gate) {
  const tree = await api('/tree');
  if (!tree.body.inSync) throw new Error('member list not in sync');
  const t = new MerkleTree(tree.body.leaves);
  const leaf = credentialLeaf({ identityCommitment: member.commitment, ...member.issued });
  const index = t.indexOf(leaf);
  if (index < 0) return null;
  const input = buildCircuitInput({ secret: member.secret, issued: member.issued, merkleProof: t.proof(index), root: t.root, route, gate, epoch: currentEpoch(), recipient });
  return snarkjs.groth16.fullProve(input, join(ZK, `${route}.wasm`), join(ZK, `${route}_final.zkey`));
}

async function publish(token, expirePrevious = false) {
  const prep = await api('/admin/root/prepare', { method: 'POST', body: {}, token });
  if (prep.status !== 200) throw new Error(JSON.stringify(prep.body));
  const current = toHex(await gateContract.currentRoot());
  if (current !== prep.body.root) await (await gateContract.updateRoot(prep.body.root, prep.body.leafCount, expirePrevious)).wait();
  return prep.body.root;
}

console.log(`\nEnd-to-end test against ${API}\n`);

const health = await api('/health');
expect(health.status === 200, 'API and chain are reachable', JSON.stringify(health.body));
const config = (await api('/config')).body;
const gate = config.gates[0];
expect(gate && gate.minLevel === 3 && gate.groupId === 1, `gate "${gate?.name}" accepts level ≥ 3 or group 1`);

// --- Issuer -----------------------------------------------------------------
const stranger = await signIn(Wallet.createRandom(), 'admin');
expect(stranger.status === 403, 'a wallet without the issuer role cannot open the console');
const session = await signIn(issuer, 'admin');
expect(session.status === 200 && session.body.roles.includes('issuer'), 'issuer signs in with a wallet signature');
const token = session.body.token;

const member = newMember(4, 1); // Level 4, Incident Response
const weak = newMember(2, 3); // Level 2, Facilities
const groupie = newMember(1, 1); // Level 1, Incident Response
for (const m of [member, weak, groupie]) {
  const r = await api('/admin/members', { method: 'POST', body: { commitment: m.commitment, ...m.issued }, token });
  if (r.status !== 201) fail('add member', JSON.stringify(r.body));
}
ok('issuer adds three members by commitment only');
expect((await api(`/credentials/${member.commitment}`)).body.status === 'pending', 'credential reads as pending before the root is published');
await publish(token);
expect((await api(`/credentials/${member.commitment}`)).body.status === 'active', 'credential is active after the root is published on-chain');

// --- Clearance route via relay -----------------------------------------------
const refusal = checkRequirement({ credential: { issued: weak.issued }, gate, route: 'clearance', epoch: currentEpoch() });
expect(!refusal.ok && refusal.reason === 'level-too-low', 'a Level 2 credential is refused locally, nothing sent');

const p1 = await prove(member, 'clearance', alice.address, gate);
const relayed = await api('/relay', { method: 'POST', body: { route: 'clearance', gateId: gate.id, proof: p1.proof, publicSignals: p1.publicSignals } });
expect(relayed.status === 200 && relayed.body.status === 'granted', 'Level 4 member proves "level ≥ 3" through the relayer', JSON.stringify(relayed.body));
expect(await gateContract.hasAccess(gate.id, alice.address), 'the contract records a pass for the chosen wallet');

const replay = await api('/relay', { method: 'POST', body: { route: 'clearance', gateId: gate.id, proof: p1.proof, publicSignals: p1.publicSignals } });
expect(replay.status === 409 && replay.body.error.code === 'nullifier_used', 'replaying the same proof is rejected ("code already used")');

const tampered = p1.publicSignals.map((s, i) => (i === 5 ? BigInt(bob.address).toString() : s));
const steal = await api('/relay', { method: 'POST', body: { route: 'clearance', gateId: gate.id, proof: p1.proof, publicSignals: tampered } });
expect(steal.status === 422, 'swapping the pass holder in a copied proof fails verification');

const logged = await api(`/log/${relayed.body.nullifierHash}`);
expect(logged.status === 200 && !JSON.stringify(logged.body).includes(member.commitment), 'the log entry holds the claim and one-time code, not the member');

// --- Archive -----------------------------------------------------------------
const archiveSession = await signIn(alice, 'archive');
const archive = await api('/archive', { token: archiveSession.body.token });
expect(archive.status === 200 && archive.body.documents.length > 0, 'the pass holder opens the Operations Archive');
const noPass = await signIn(bob, 'archive');
expect(noPass.status === 403, 'a wallet without a pass is refused');

// --- Membership route straight from a wallet ----------------------------------
const p2 = await prove(groupie, 'membership', bob.address, gate);
const s = toSolidityProof(p2.proof);
const sig = p2.publicSignals;
const tx = await gateContract.connect(bob).verifyAccess(ROUTES.membership, gate.id, sig[1], sig[4], sig[0], bob.address, s.pA, s.pB, s.pC);
await tx.wait();
expect(await gateContract.hasAccess(gate.id, bob.address), 'Level 1 Incident Response member proves membership from their own wallet');
const log = await api('/admin/log', { token });
expect(log.body.entries.some((e) => e.via === 'wallet' && e.txHash === tx.hash), 'the wallet submission appears in the access log via contract events');

// --- Revocation ----------------------------------------------------------------
const members = await api('/admin/members', { token });
const target = members.body.members.find((m) => m.commitment === groupie.commitment);
await api(`/admin/members/${target.id}/revoke`, { method: 'POST', body: {}, token });
await publish(token, true);
expect((await prove(groupie, 'membership', bob.address, gate)) === null, 'after revocation the member is no longer on the published list');
expect(!(await gateContract.isKnownRoot(BigInt(sig[1]))), 'the old root stopped verifying immediately (grace window closed)');

console.log(`\n\x1b[32m${passed} checks passed.\x1b[0m\n`);
// SnarkJS keeps worker threads alive; release them so the process exits.
await globalThis.curve_bn128?.terminate();
