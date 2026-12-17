pragma circom 2.1.6;

include "lib/clearance_lib.circom";

// Proves: "I hold a credential on the member list whose group is requiredGroupId".
// Reveals: nullifierHash, root, requiredGroupId, gateId, epoch, recipient.
// The level is part of the hashed leaf but is never compared or revealed.
template MembershipProof(depth, epochLength) {
    signal input identitySecret;
    signal input level;
    signal input groupId;
    signal input expiry;
    signal input pathElements[depth];
    signal input pathIndices[depth];

    signal input root;
    signal input requiredGroupId;
    signal input gateId;
    signal input epoch;
    signal input recipient;

    signal output nullifierHash;

    component core = CredentialCore(depth, epochLength);
    core.identitySecret <== identitySecret;
    core.level <== level;
    core.groupId <== groupId;
    core.expiry <== expiry;
    for (var i = 0; i < depth; i++) {
        core.pathElements[i] <== pathElements[i];
        core.pathIndices[i] <== pathIndices[i];
    }
    core.root <== root;
    core.gateId <== gateId;
    core.epoch <== epoch;
    core.recipient <== recipient;

    groupId === requiredGroupId;

    nullifierHash <== core.nullifierHash;
}

component main {public [root, requiredGroupId, gateId, epoch, recipient]} = MembershipProof(16, 1800);
