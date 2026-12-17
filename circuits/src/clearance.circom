pragma circom 2.1.6;

include "lib/clearance_lib.circom";

// Proves: "I hold a credential on the member list with level >= minLevel".
// Reveals: nullifierHash, root, minLevel, gateId, epoch, recipient.
template ClearanceProof(depth, epochLength) {
    signal input identitySecret;
    signal input level;
    signal input groupId;
    signal input expiry;
    signal input pathElements[depth];
    signal input pathIndices[depth];

    signal input root;
    signal input minLevel;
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

    // level >= minLevel, with both values range-checked to 8 bits.
    component levelBits = Num2Bits(8);
    levelBits.in <== level;
    component minLevelBits = Num2Bits(8);
    minLevelBits.in <== minLevel;

    component meetsLevel = GreaterEqThan(8);
    meetsLevel.in[0] <== level;
    meetsLevel.in[1] <== minLevel;
    meetsLevel.out === 1;

    nullifierHash <== core.nullifierHash;
}

component main {public [root, minLevel, gateId, epoch, recipient]} = ClearanceProof(16, 1800);
