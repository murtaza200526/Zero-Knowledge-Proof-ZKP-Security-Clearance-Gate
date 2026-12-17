import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  FIELD_MODULUS,
  MerkleTree,
  zeroValues,
  verifyMerkleProof,
  identityCommitment,
  credentialLeaf,
  nullifierHash,
  randomFieldElement,
  toField,
  toHex,
  checkRequirement,
  EPOCH_LENGTH,
  toSolidityProof,
} from '../src/index.js';

test('random secrets are non-zero, distinct and inside the field', () => {
  const a = randomFieldElement();
  const b = randomFieldElement();
  assert.notEqual(a, b);
  assert.ok(a > 0n && a < 2n ** 248n && a < FIELD_MODULUS);
});

test('toField rejects values outside the field and junk strings', () => {
  assert.throws(() => toField(FIELD_MODULUS), RangeError);
  assert.throws(() => toField('-1'), TypeError);
  assert.throws(() => toField('12abc'), TypeError);
  assert.equal(toField('0x10'), 16n);
  assert.equal(toHex(255n), '0x' + 'ff'.padStart(64, '0'));
});

test('empty tree root equals the zero value at full depth', () => {
  const tree = new MerkleTree([], 4);
  assert.equal(tree.root, zeroValues(4)[4]);
});

test('merkle proofs verify for every leaf and fail for a wrong root', () => {
  const leaves = Array.from({ length: 7 }, (_, i) => BigInt(i + 1) * 1000003n);
  const tree = new MerkleTree(leaves, 4);
  for (let i = 0; i < leaves.length; i++) {
    const p = tree.proof(i);
    assert.equal(p.pathElements.length, 4);
    assert.ok(verifyMerkleProof(p, tree.root));
  }
  assert.equal(verifyMerkleProof(tree.proof(0), tree.root + 1n), false);
});

test('changing a leaf (revocation) changes the root', () => {
  const leaves = [11n, 22n, 33n];
  const before = new MerkleTree(leaves, 4).root;
  const after = new MerkleTree([11n, 0n, 33n], 4).root;
  assert.notEqual(before, after);
});

test('commitments and nullifiers are deterministic and domain separated', () => {
  const s = 123456789n;
  const c = identityCommitment(s);
  assert.equal(c, identityCommitment(s));
  assert.notEqual(c, s);
  const leaf = credentialLeaf({ identityCommitment: c, level: 4, groupId: 1, expiry: 2000000000 });
  const leaf2 = credentialLeaf({ identityCommitment: c, level: 5, groupId: 1, expiry: 2000000000 });
  assert.notEqual(leaf, leaf2);
  assert.notEqual(nullifierHash(s, 1, 100), nullifierHash(s, 1, 101));
  assert.notEqual(nullifierHash(s, 1, 100), nullifierHash(s, 2, 100));
});

test('requirement check refuses low levels, wrong groups and expiring credentials', () => {
  const epoch = 1000;
  const future = (epoch + 10) * EPOCH_LENGTH;
  const gate = { id: 1, minLevel: 3, groupId: 1 };
  const cred = (issued) => ({ issued });
  assert.deepEqual(checkRequirement({ credential: cred({ level: 4, groupId: 2, expiry: future }), gate, route: 'clearance', epoch }), { ok: true });
  assert.equal(checkRequirement({ credential: cred({ level: 2, groupId: 1, expiry: future }), gate, route: 'clearance', epoch }).reason, 'level-too-low');
  assert.equal(checkRequirement({ credential: cred({ level: 5, groupId: 2, expiry: future }), gate, route: 'membership', epoch }).reason, 'wrong-group');
  assert.equal(checkRequirement({ credential: cred({ level: 5, groupId: 1, expiry: (epoch + 1) * EPOCH_LENGTH }), gate, route: 'clearance', epoch }).reason, 'expired');
  assert.equal(checkRequirement({ credential: {}, gate, route: 'clearance', epoch }).reason, 'not-issued');
});

test('solidity proof conversion swaps G2 coordinates', () => {
  const p = toSolidityProof({ pi_a: ['1', '2', '1'], pi_b: [['3', '4'], ['5', '6'], ['1', '0']], pi_c: ['7', '8', '1'] });
  assert.deepEqual(p.pB, [['4', '3'], ['6', '5']]);
  assert.deepEqual(p.pA, ['1', '2']);
});
