// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";

/// @notice Interface shared by the two SnarkJS-generated Groth16 verifiers.
/// Both circuits expose six public signals in the same order:
/// [nullifierHash, root, policyValue, gateId, epoch, recipient].
interface IGroth16Verifier {
    function verifyProof(
        uint256[2] calldata pA,
        uint256[2][2] calldata pB,
        uint256[2] calldata pC,
        uint256[6] calldata pubSignals
    ) external view returns (bool);
}

/// @title ClearanceGate
/// @notice Privacy-preserving access control. Members prove with a zero-knowledge
/// proof that they hold a credential on the issuer's member list that satisfies a
/// gate's policy (minimum clearance level, or membership of a group) without
/// revealing who they are. A successful proof grants a time-limited pass to the
/// wallet address that was bound into the proof.
/// @dev Only the Merkle root of the member list is stored. Levels, groups and
/// commitments never touch the chain, and no event contains them.
contract ClearanceGate is AccessControl, Pausable {
    // ------------------------------------------------------------------
    // Constants
    // ------------------------------------------------------------------

    /// @notice Role allowed to publish member-list roots.
    bytes32 public constant ISSUER_ROLE = keccak256("ISSUER_ROLE");

    /// @notice Length of a nullifier epoch. Must equal the constant baked into the circuits.
    uint256 public constant EPOCH_LENGTH = 1800;

    /// @notice How long a replaced root keeps verifying, so in-flight proofs still work.
    uint256 public constant ROOT_GRACE_PERIOD = 600;

    /// @notice Upper bound on a pass, to limit the damage of a misconfigured gate.
    uint32 public constant MAX_PASS_DURATION = 1 days;

    /// @dev BN254 scalar field. Public signals must be reduced below it.
    uint256 internal constant SNARK_SCALAR_FIELD =
        21888242871839275222246405745257275088548364400416034343698204186575808495617;

    enum Route {
        Clearance,
        Membership
    }

    struct Gate {
        bool exists;
        bool active;
        uint8 minLevel; // 0 disables the clearance route
        uint32 groupId; // 0 disables the membership route
        uint32 passDuration; // seconds
        string name;
    }

    // ------------------------------------------------------------------
    // State
    // ------------------------------------------------------------------

    IGroth16Verifier public immutable clearanceVerifier;
    IGroth16Verifier public immutable membershipVerifier;

    uint256 public currentRoot;
    uint32 public leafCount;
    uint64 public rootUpdatedAt;

    /// @notice For replaced roots: the timestamp until which they still verify.
    mapping(uint256 root => uint256 validUntil) public rootExpiry;

    /// @notice One-time codes that have already been used.
    mapping(uint256 nullifierHash => bool used) public nullifierUsed;

    /// @notice Pass expiry per gate and holder.
    mapping(uint256 gateId => mapping(address holder => uint256 validUntil)) public passExpiry;

    mapping(uint256 gateId => Gate) private _gates;
    uint256[] private _gateIds;

    // ------------------------------------------------------------------
    // Events (no private data, ever)
    // ------------------------------------------------------------------

    event RootUpdated(uint256 indexed oldRoot, uint256 indexed newRoot, uint32 leafCount, bool previousExpired);
    event GateConfigured(uint256 indexed gateId, string name, uint8 minLevel, uint32 groupId, uint32 passDuration, bool active);
    event AccessGranted(
        uint256 indexed gateId,
        Route route,
        uint256 nullifierHash,
        address indexed recipient,
        uint256 validUntil,
        uint256 root
    );

    // ------------------------------------------------------------------
    // Errors
    // ------------------------------------------------------------------

    error GateNotFound();
    error GateInactive();
    error RouteDisabled();
    error UnknownRoot();
    error StaleEpoch();
    error NullifierAlreadyUsed();
    error InvalidProof();
    error InvalidRecipient();
    error ValueOutOfField();
    error InvalidRoot();
    error InvalidGateConfig();
    error ZeroAddress();

    constructor(address admin, IGroth16Verifier clearanceVerifier_, IGroth16Verifier membershipVerifier_) {
        if (admin == address(0) || address(clearanceVerifier_) == address(0) || address(membershipVerifier_) == address(0)) {
            revert ZeroAddress();
        }
        clearanceVerifier = clearanceVerifier_;
        membershipVerifier = membershipVerifier_;
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(ISSUER_ROLE, admin);
    }

    // ------------------------------------------------------------------
    // Issuer: member list
    // ------------------------------------------------------------------

    /// @notice Publishes a new member-list root.
    /// @param expirePrevious Close the old root's grace window immediately. Use this
    /// after a revocation so the revoked credential stops working at once.
    function updateRoot(uint256 newRoot, uint32 newLeafCount, bool expirePrevious) external onlyRole(ISSUER_ROLE) {
        if (newRoot == 0 || newRoot >= SNARK_SCALAR_FIELD || newRoot == currentRoot) revert InvalidRoot();
        uint256 old = currentRoot;
        if (old != 0) {
            rootExpiry[old] = expirePrevious ? block.timestamp : block.timestamp + ROOT_GRACE_PERIOD;
        }
        // A root that becomes current again must not carry an old expiry.
        rootExpiry[newRoot] = 0;
        currentRoot = newRoot;
        leafCount = newLeafCount;
        rootUpdatedAt = uint64(block.timestamp);
        emit RootUpdated(old, newRoot, newLeafCount, expirePrevious);
    }

    /// @notice True for the current root, or a replaced root still inside its grace window.
    function isKnownRoot(uint256 root) public view returns (bool) {
        if (root == 0) return false;
        if (root == currentRoot) return true;
        return block.timestamp < rootExpiry[root];
    }

    // ------------------------------------------------------------------
    // Admin: gates
    // ------------------------------------------------------------------

    function setGate(
        uint256 gateId,
        string calldata name,
        uint8 minLevel,
        uint32 groupId,
        uint32 passDuration,
        bool active
    ) external onlyRole(DEFAULT_ADMIN_ROLE) {
        if (gateId == 0 || gateId >= SNARK_SCALAR_FIELD) revert InvalidGateConfig();
        if (passDuration == 0 || passDuration > MAX_PASS_DURATION) revert InvalidGateConfig();
        if (minLevel == 0 && groupId == 0) revert InvalidGateConfig();
        uint256 nameLength = bytes(name).length;
        if (nameLength == 0 || nameLength > 64) revert InvalidGateConfig();

        Gate storage g = _gates[gateId];
        if (!g.exists) {
            g.exists = true;
            _gateIds.push(gateId);
        }
        g.active = active;
        g.minLevel = minLevel;
        g.groupId = groupId;
        g.passDuration = passDuration;
        g.name = name;
        emit GateConfigured(gateId, name, minLevel, groupId, passDuration, active);
    }

    function pause() external onlyRole(DEFAULT_ADMIN_ROLE) {
        _pause();
    }

    function unpause() external onlyRole(DEFAULT_ADMIN_ROLE) {
        _unpause();
    }

    function getGate(uint256 gateId) external view returns (Gate memory) {
        Gate memory g = _gates[gateId];
        if (!g.exists) revert GateNotFound();
        return g;
    }

    function gateIds() external view returns (uint256[] memory) {
        return _gateIds;
    }

    // ------------------------------------------------------------------
    // Verification
    // ------------------------------------------------------------------

    /// @notice Verifies a zero-knowledge proof and grants a pass to `recipient`.
    /// @dev Anyone may submit, so a relayer can pay gas on a member's behalf. A
    /// copied proof is useless to an attacker: the recipient is a public input,
    /// so the pass always goes to the address the member chose.
    function verifyAccess(
        Route route,
        uint256 gateId,
        uint256 root,
        uint256 epoch,
        uint256 nullifierHash,
        address recipient,
        uint256[2] calldata pA,
        uint256[2][2] calldata pB,
        uint256[2] calldata pC
    ) external whenNotPaused returns (uint256 validUntil) {
        Gate storage g = _gates[gateId];
        (uint256 policyValue, IGroth16Verifier verifier) = _policyFor(g, route);

        if (recipient == address(0)) revert InvalidRecipient();
        if (nullifierHash >= SNARK_SCALAR_FIELD || root >= SNARK_SCALAR_FIELD) revert ValueOutOfField();
        if (!isKnownRoot(root)) revert UnknownRoot();

        // Accept the current epoch, or the previous one so a proof started just
        // before a boundary still lands.
        uint256 nowEpoch = block.timestamp / EPOCH_LENGTH;
        if (epoch != nowEpoch && epoch + 1 != nowEpoch) revert StaleEpoch();

        if (nullifierUsed[nullifierHash]) revert NullifierAlreadyUsed();

        _verify(verifier, pA, pB, pC, [nullifierHash, root, policyValue, gateId, epoch, uint256(uint160(recipient))]);

        // Effects after all checks; no external calls follow.
        nullifierUsed[nullifierHash] = true;
        validUntil = _grantPass(g, gateId, recipient);
        emit AccessGranted(gateId, route, nullifierHash, recipient, validUntil, root);
    }

    function _policyFor(Gate storage g, Route route) private view returns (uint256 policyValue, IGroth16Verifier verifier) {
        if (!g.exists) revert GateNotFound();
        if (!g.active) revert GateInactive();
        if (route == Route.Clearance) {
            if (g.minLevel == 0) revert RouteDisabled();
            return (g.minLevel, clearanceVerifier);
        }
        if (g.groupId == 0) revert RouteDisabled();
        return (g.groupId, membershipVerifier);
    }

    function _verify(
        IGroth16Verifier verifier,
        uint256[2] calldata pA,
        uint256[2][2] calldata pB,
        uint256[2] calldata pC,
        uint256[6] memory pub
    ) private view {
        if (!verifier.verifyProof(pA, pB, pC, pub)) revert InvalidProof();
    }

    function _grantPass(Gate storage g, uint256 gateId, address recipient) private returns (uint256 validUntil) {
        validUntil = block.timestamp + g.passDuration;
        if (validUntil > passExpiry[gateId][recipient]) {
            passExpiry[gateId][recipient] = validUntil;
        }
    }

    function hasAccess(uint256 gateId, address holder) external view returns (bool) {
        return passExpiry[gateId][holder] > block.timestamp;
    }

    function currentEpoch() external view returns (uint256) {
        return block.timestamp / EPOCH_LENGTH;
    }
}
