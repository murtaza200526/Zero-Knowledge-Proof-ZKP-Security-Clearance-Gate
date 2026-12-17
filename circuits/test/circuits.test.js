// Circuit tests: real witnesses and Groth16 proofs from the built artifacts.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as snarkjs from 'snarkjs';
import {
  MerkleTree,
  EPOCH_LENGTH,
  buildCircuitInput,
  credentialLeaf,
  identityCommitment,
  nullifierHash,
  randomFieldElement,
  currentEpoch,
} from '@zkgate/core';

// SnarkJS keeps worker threads alive; release them so the test process can exit.
after(async () => {
  await globalThis.curve_bn128?.terminate();
});

const BUILD = join(dirname(fileURLToPath(import.meta.url)), '..', 'build');
const art = (c) => ({ wasm: join(BUILD, `${c}_js`, `${c}.wasm`), zkey: join(BUILD, `${c}_final.zkey`), vkey: JSON.parse(readFileSync(join(BUILD, `${c}_vkey.json`), 'utf8')) });
const recipient = '0x90F79bf6EB2c4f870365E785982E1f101E93b906';
const epoch = currentEpoch();
const expiry = (epoch + 100) * EPOCH_LENGTH;

function setup(level, groupId, exp = expiry) {
  const secret = randomFieldElement();
  const commitment = identityCommitment(secret);
  const issued = { level, groupId, expiry: exp };
  const leaf = credentialLeaf({ identityCommitment: commitment, ...issued });
  const others = Array.from({ length: 9 }, (_, i) => BigInt(i + 1) * 7919n);
  const tree = new MerkleTree([...others.slice(0, 4), leaf, ...others.slice(4)]);
  return { secret, issued, tree, proof: tree.proof(tree.indexOf(leaf)) };
}

function input(m, route, gate = { id: 1, minLevel: 3, groupId: 1 }, overrides = {}) {
  return { ...buildCircuitInput({ secret: m.secret, issued: m.issued, merkleProof: m.proof, root: m.tree.root, route, gate, epoch, recipient }), ...overrides };
}

async function fails(circuit, inp) {
  await assert.rejects(snarkjs.wtns.calculate(inp, art(circuit).wasm, { type: 'mem' }));
}

test('clearance: valid proof verifies and exposes only the six public signals', async () => {
  const m = setup(4, 2);
  const { proof, publicSignals } = await snarkjs.groth16.fullProve(input(m, 'clearance'), art('clearance').wasm, art('clearance').zkey);
  assert.equal(publicSignals.length, 6);
  assert.equal(publicSignals[0], nullifierHash(m.secret, 1, epoch).toString());
  assert.equal(publicSignals[1], m.tree.root.toString());
  assert.equal(publicSignals[2], '3');
  assert.equal(publicSignals[3], '1');
  assert.equal(publicSignals[4], String(epoch));
  assert.equal(publicSignals[5], BigInt(recipient).toString());
  for (const hidden of [m.secret, 4n, BigInt(m.issued.expiry)]) assert.equal(publicSignals.includes(hidden.toString()), false);
  assert.equal(await snarkjs.groth16.verify(art('clearance').vkey, publicSignals, proof), true);

  // Any change to a public signal invalidates the proof.
  for (let i = 0; i < 6; i++) {
    const tampered = publicSignals.map((s, j) => (j === i ? (BigInt(s) + 1n).toString() : s));
    assert.equal(await snarkjs.groth16.verify(art('clearance').vkey, tampered, proof), false, `signal ${i}`);
  }
});

test('clearance: exactly the minimum level is accepted', async () => {
  const m = setup(3, 1);
  await snarkjs.wtns.calculate(input(m, 'clearance'), art('clearance').wasm, { type: 'mem' });
});

test('clearance: level below minimum cannot produce a witness', async () => {
  await fails('clearance', input(setup(2, 1), 'clearance'));
});

test('clearance: out-of-range level (>255) is rejected by the range check', async () => {
  const m = setup(256, 1);
  await fails('clearance', input(m, 'clearance'));
});

test('membership: member of the group proves, other groups cannot', async () => {
  const m = setup(1, 1);
  const { proof, publicSignals } = await snarkjs.groth16.fullProve(input(m, 'membership'), art('membership').wasm, art('membership').zkey);
  assert.equal(publicSignals[2], '1');
  assert.equal(publicSignals.includes('1') && publicSignals.filter((s) => s === '1').length, 2); // groupId and gateId, never the level
  assert.equal(await snarkjs.groth16.verify(art('membership').vkey, publicSignals, proof), true);
  await fails('membership', input(setup(5, 2), 'membership'));
});

test('a credential that expires during the epoch is rejected', async () => {
  await fails('clearance', input(setup(5, 1, (epoch + 1) * EPOCH_LENGTH), 'clearance'));
});

test('lying about attributes, the root or the path breaks the Merkle check', async () => {
  const m = setup(4, 1);
  await fails('clearance', input(m, 'clearance', undefined, { level: '5' }));
  await fails('clearance', input(m, 'clearance', undefined, { root: (m.tree.root + 1n).toString() }));
  const path = [...m.proof.pathElements.map(String)];
  path[0] = '12345';
  await fails('clearance', input(m, 'clearance', undefined, { pathElements: path }));
  const idx = m.proof.pathIndices.map(String);
  idx[0] = '2'; // not a bit
  await fails('clearance', input(m, 'clearance', undefined, { pathIndices: idx }));
});

test('a wrong secret cannot open someone else’s leaf', async () => {
  const m = setup(4, 1);
  await fails('clearance', input(m, 'clearance', undefined, { identitySecret: randomFieldElement().toString() }));
});
