pragma circom 2.1.6;

// Shared templates for the Clearance Gate circuits.
//
// Hash layout (must match packages/zk-core/src/index.js):
//   identityCommitment = Poseidon(identitySecret)
//   leaf               = Poseidon(identityCommitment, level, groupId, expiry)
//   node               = Poseidon(left, right)          (Merkle tree, empty leaf = 0)
//   nullifierHash      = Poseidon(identitySecret, gateId, epoch)

include "circomlib/circuits/poseidon.circom";
include "circomlib/circuits/comparators.circom";
include "circomlib/circuits/bitify.circom";

// Recomputes a Merkle root from a leaf and its sibling path.
// pathIndices[i] = 0 means the current node is the LEFT child at height i.
template MerkleInclusion(depth) {
    signal input leaf;
    signal input pathElements[depth];
    signal input pathIndices[depth];
    signal output root;

    signal nodes[depth + 1];
    signal left[depth];
    component hashers[depth];

    nodes[0] <== leaf;
    for (var i = 0; i < depth; i++) {
        // Each index must be a bit, otherwise the selector below could mix the two inputs.
        pathIndices[i] * (1 - pathIndices[i]) === 0;

        // left = index ? sibling : node   (one quadratic constraint)
        left[i] <== nodes[i] + pathIndices[i] * (pathElements[i] - nodes[i]);

        hashers[i] = Poseidon(2);
        hashers[i].inputs[0] <== left[i];
        // right = node + sibling - left (linear, so no extra constraint)
        hashers[i].inputs[1] <== nodes[i] + pathElements[i] - left[i];
        nodes[i + 1] <== hashers[i].out;
    }
    root <== nodes[depth];
}

// Everything both routes have in common: credential membership, expiry,
// the one-time code and binding the proof to a recipient address.
template CredentialCore(depth, epochLength) {
    // Private witness
    signal input identitySecret;
    signal input level;
    signal input groupId;
    signal input expiry;
    signal input pathElements[depth];
    signal input pathIndices[depth];

    // Values that are public in the main circuits
    signal input root;
    signal input gateId;
    signal input epoch;
    signal input recipient;

    signal output nullifierHash;

    // 1. Rebuild the issuer-signed leaf from private values.
    component commitment = Poseidon(1);
    commitment.inputs[0] <== identitySecret;

    component leaf = Poseidon(4);
    leaf.inputs[0] <== commitment.out;
    leaf.inputs[1] <== level;
    leaf.inputs[2] <== groupId;
    leaf.inputs[3] <== expiry;

    // 2. The leaf must be in the published member list.
    component tree = MerkleInclusion(depth);
    tree.leaf <== leaf.out;
    for (var i = 0; i < depth; i++) {
        tree.pathElements[i] <== pathElements[i];
        tree.pathIndices[i] <== pathIndices[i];
    }
    tree.root === root;

    // 3. The credential must outlive the whole epoch: expiry > (epoch + 1) * epochLength.
    //    Range checks first, because LessThan(n) is only sound for n-bit inputs.
    component expiryBits = Num2Bits(64);
    expiryBits.in <== expiry;
    component epochBits = Num2Bits(32);
    epochBits.in <== epoch;

    component notExpired = LessThan(64);
    notExpired.in[0] <== (epoch + 1) * epochLength;
    notExpired.in[1] <== expiry;
    notExpired.out === 1;

    // 4. One-time code for this gate and epoch.
    component nullifier = Poseidon(3);
    nullifier.inputs[0] <== identitySecret;
    nullifier.inputs[1] <== gateId;
    nullifier.inputs[2] <== epoch;
    nullifierHash <== nullifier.out;

    // 5. Bind the recipient into the proof. Without a constraint that uses it,
    //    a public input could be swapped without invalidating the proof.
    signal recipientSquare;
    recipientSquare <== recipient * recipient;
}
