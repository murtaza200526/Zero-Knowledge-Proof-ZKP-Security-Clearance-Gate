// Shared cryptographic helpers for the ZKP Security Clearance Gate.
//
// Everything here must stay byte-for-byte compatible with the Circom circuits in
// circuits/src: the same Poseidon arities, the same leaf layout and the same tree
// shape. If you change a formula here, change the circuit and redo the setup.

import { poseidon1, poseidon2, poseidon3, poseidon4 } from 'poseidon-lite';

/** BN254 scalar field modulus: every circuit signal is an element of this field. */
export const FIELD_MODULUS =
  21888242871839275222246405745257275088548364400416034343698204186575808495617n;

/** Depth of the member Merkle tree: up to 2^16 = 65,536 members. */
export const TREE_DEPTH = 16;

/** Length of one nullifier epoch in seconds. One-time codes rotate every epoch. */
export const EPOCH_LENGTH = 1800;

/** How long a replaced member-list root keeps working, in seconds. */
export const ROOT_GRACE_PERIOD = 600;

export const MIN_LEVEL = 1;
export const MAX_LEVEL = 5;

/** Route ids as used by ClearanceGate.verifyAccess. */
export const ROUTES = Object.freeze({ clearance: 0, membership: 1 });

// ---------------------------------------------------------------------------
// Field helpers
// ---------------------------------------------------------------------------

/** Parse a bigint, number, decimal string or 0x-hex string into a field element. */
export function toField(value) {
  let v;
  if (typeof value === 'bigint') v = value;
  else if (typeof value === 'number') {
    if (!Number.isSafeInteger(value)) throw new RangeError('Number is not a safe integer');
    v = BigInt(value);
  } else if (typeof value === 'string') {
    const s = value.trim();
    if (!/^(0x[0-9a-fA-F]+|\d+)$/.test(s)) throw new TypeError('Not a field element');
    v = BigInt(s);
  } else throw new TypeError('Not a field element');
  if (v < 0n || v >= FIELD_MODULUS) throw new RangeError('Value is outside the BN254 field');
  return v;
}

export function isFieldElement(value) {
  try {
    toField(value);
    return true;
  } catch {
    return false;
  }
}

/** 0x-prefixed, 32-byte, lower-case hex. */
export function toHex(value) {
  return '0x' + toField(value).toString(16).padStart(64, '0');
}

/**
 * A uniformly random secret below 2^248 (31 random bytes), which is always
 * inside the field. 248 bits of entropy makes the commitment hiding: nobody can
 * brute-force the secret from Poseidon(secret).
 */
export function randomFieldElement(getRandomValues) {
  const fill = getRandomValues ?? ((buf) => globalThis.crypto.getRandomValues(buf));
  const bytes = new Uint8Array(31);
  fill(bytes);
  let v = 0n;
  for (const b of bytes) v = (v << 8n) | BigInt(b);
  if (v === 0n) throw new Error('Random source returned zero');
  return v;
}

// ---------------------------------------------------------------------------
// Commitments
// ---------------------------------------------------------------------------

/** identityCommitment = Poseidon(secret). Safe to share with the issuer. */
export function identityCommitment(secret) {
  return poseidon1([toField(secret)]);
}

/** leaf = Poseidon(identityCommitment, level, groupId, expiry). Computed by the issuer. */
export function credentialLeaf({ identityCommitment: commitment, level, groupId, expiry }) {
  return poseidon4([toField(commitment), toField(level), toField(groupId), toField(expiry)]);
}

/** nullifierHash = Poseidon(secret, gateId, epoch): the one-time code for this gate and epoch. */
export function nullifierHash(secret, gateId, epoch) {
  return poseidon3([toField(secret), toField(gateId), toField(epoch)]);
}

export function epochAt(unixSeconds) {
  return Math.floor(unixSeconds / EPOCH_LENGTH);
}

export function currentEpoch(nowMs = Date.now()) {
  return epochAt(Math.floor(nowMs / 1000));
}

// ---------------------------------------------------------------------------
// Merkle tree (fixed depth, empty leaves are 0)
// ---------------------------------------------------------------------------

const zeroCache = new Map();

/** zeros[i] is the root of an empty subtree of height i. */
export function zeroValues(depth = TREE_DEPTH) {
  if (!zeroCache.has(depth)) {
    const zeros = [0n];
    for (let i = 0; i < depth; i++) zeros.push(poseidon2([zeros[i], zeros[i]]));
    zeroCache.set(depth, zeros);
  }
  return zeroCache.get(depth);
}

export class MerkleTree {
  constructor(leaves = [], depth = TREE_DEPTH) {
    if (leaves.length > 2 ** depth) throw new RangeError('Too many leaves for tree depth');
    this.depth = depth;
    this.zeros = zeroValues(depth);
    this.layers = [leaves.map(toField)];
    this.#rebuild();
  }

  #rebuild() {
    for (let level = 0; level < this.depth; level++) {
      const current = this.layers[level];
      const next = [];
      for (let i = 0; i < current.length; i += 2) {
        const left = current[i];
        const right = i + 1 < current.length ? current[i + 1] : this.zeros[level];
        next.push(poseidon2([left, right]));
      }
      this.layers[level + 1] = next;
    }
  }

  get root() {
    return this.layers[this.depth][0] ?? this.zeros[this.depth];
  }

  get leaves() {
    return this.layers[0];
  }

  indexOf(leaf) {
    const target = toField(leaf);
    return this.layers[0].findIndex((l) => l === target);
  }

  /** Sibling path for the leaf at `index`. pathIndices[i] = 1 means the node is a right child. */
  proof(index) {
    if (!Number.isInteger(index) || index < 0 || index >= this.layers[0].length) {
      throw new RangeError('Leaf index out of range');
    }
    const pathElements = [];
    const pathIndices = [];
    let idx = index;
    for (let level = 0; level < this.depth; level++) {
      const sibling = this.layers[level][idx ^ 1] ?? this.zeros[level];
      pathElements.push(sibling);
      pathIndices.push(idx & 1);
      idx >>= 1;
    }
    return { leaf: this.layers[0][index], pathElements, pathIndices, root: this.root };
  }
}

export function verifyMerkleProof({ leaf, pathElements, pathIndices }, root) {
  let node = toField(leaf);
  for (let i = 0; i < pathElements.length; i++) {
    const sibling = toField(pathElements[i]);
    node = pathIndices[i] ? poseidon2([sibling, node]) : poseidon2([node, sibling]);
  }
  return node === toField(root);
}

// ---------------------------------------------------------------------------
// Policy checks and circuit inputs
// ---------------------------------------------------------------------------

/**
 * Checks locally whether a credential can satisfy a gate before any proof is
 * built. If it cannot, nothing is sent anywhere, so the gate never learns that
 * someone tried.
 */
export function checkRequirement({ credential, gate, route, epoch }) {
  if (!credential?.issued) return { ok: false, reason: 'not-issued' };
  const { level, groupId, expiry } = credential.issued;
  const validUntilNeeded = (epoch + 1) * EPOCH_LENGTH;
  if (expiry <= validUntilNeeded) return { ok: false, reason: 'expired' };
  if (route === 'clearance') {
    if (!gate.minLevel) return { ok: false, reason: 'route-disabled' };
    if (level < gate.minLevel) return { ok: false, reason: 'level-too-low' };
  } else if (route === 'membership') {
    if (!gate.groupId) return { ok: false, reason: 'route-disabled' };
    if (groupId !== gate.groupId) return { ok: false, reason: 'wrong-group' };
  } else return { ok: false, reason: 'unknown-route' };
  return { ok: true };
}

/** Builds the witness input object for either circuit. All values are decimal strings. */
export function buildCircuitInput({ secret, issued, merkleProof, root, route, gate, epoch, recipient }) {
  const common = {
    identitySecret: toField(secret).toString(),
    level: String(issued.level),
    groupId: String(issued.groupId),
    expiry: String(issued.expiry),
    pathElements: merkleProof.pathElements.map((e) => toField(e).toString()),
    pathIndices: merkleProof.pathIndices.map(String),
    root: toField(root).toString(),
    gateId: String(gate.id),
    epoch: String(epoch),
    recipient: BigInt(recipient).toString(),
  };
  if (route === 'clearance') return { ...common, minLevel: String(gate.minLevel) };
  if (route === 'membership') return { ...common, requiredGroupId: String(gate.groupId) };
  throw new Error('Unknown route');
}

/** Index names for the public signal array produced by both circuits. */
export const PUBLIC_SIGNALS = Object.freeze({
  nullifierHash: 0,
  root: 1,
  policyValue: 2,
  gateId: 3,
  epoch: 4,
  recipient: 5,
});

/** Converts a SnarkJS proof into the argument layout expected by the Solidity verifier. */
export function toSolidityProof(proof) {
  return {
    pA: [proof.pi_a[0], proof.pi_a[1]],
    // G2 points are encoded with their coordinates swapped for the EVM pairing precompile.
    pB: [
      [proof.pi_b[0][1], proof.pi_b[0][0]],
      [proof.pi_b[1][1], proof.pi_b[1][0]],
    ],
    pC: [proof.pi_c[0], proof.pi_c[1]],
  };
}

export function shortHex(value, head = 4, tail = 4) {
  if (value === undefined || value === null || value === '') return '';
  const hex = typeof value === 'string' && value.startsWith('0x') ? value : toHex(value);
  if (hex.length <= 2 + head + tail) return hex;
  return `${hex.slice(0, 2 + head)}…${hex.slice(-tail)}`;
}
