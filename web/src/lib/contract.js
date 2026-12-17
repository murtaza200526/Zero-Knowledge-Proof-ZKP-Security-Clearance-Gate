// Minimal ABI for ClearanceGate. Kept in sync with contracts/contracts/ClearanceGate.sol.
export const GATE_ABI = [
  'function verifyAccess(uint8 route, uint256 gateId, uint256 root, uint256 epoch, uint256 nullifierHash, address recipient, uint256[2] pA, uint256[2][2] pB, uint256[2] pC) returns (uint256 validUntil)',
  'function updateRoot(uint256 newRoot, uint32 leafCount, bool expirePrevious)',
  'function setGate(uint256 gateId, string name, uint8 minLevel, uint32 groupId, uint32 passDuration, bool active)',
  'function pause()',
  'function unpause()',
  'function passExpiry(uint256 gateId, address holder) view returns (uint256)',
  'function hasAccess(uint256 gateId, address holder) view returns (bool)',
  'function currentRoot() view returns (uint256)',
  'event AccessGranted(uint256 indexed gateId, uint8 route, uint256 nullifierHash, address indexed recipient, uint256 validUntil, uint256 root)',
  'event RootUpdated(uint256 indexed oldRoot, uint256 indexed newRoot, uint32 leafCount, bool previousExpired)',
  'error GateNotFound()',
  'error GateInactive()',
  'error RouteDisabled()',
  'error UnknownRoot()',
  'error StaleEpoch()',
  'error NullifierAlreadyUsed()',
  'error InvalidProof()',
  'error InvalidRecipient()',
  'error ValueOutOfField()',
  'error EnforcedPause()',
  'error AccessControlUnauthorizedAccount(address account, bytes32 neededRole)',
];

/** Human explanations for contract custom errors. */
export const CONTRACT_ERRORS = {
  GateNotFound: 'This gate does not exist on the contract.',
  GateInactive: 'This gate is currently closed by the administrator.',
  RouteDisabled: 'The gate does not accept this kind of proof.',
  UnknownRoot: 'The member list changed while you were proving. Refresh and try again.',
  StaleEpoch: 'The proof was made for an earlier time window. Build a new one.',
  NullifierAlreadyUsed: 'This one-time code was already used. You already hold a pass for this window.',
  InvalidProof: 'The contract rejected the proof.',
  InvalidRecipient: 'The wallet address in the proof is not valid.',
  ValueOutOfField: 'A public value is outside the proof system’s field.',
  EnforcedPause: 'The gate is paused by the administrator.',
  AccessControlUnauthorizedAccount: 'This wallet is not allowed to do that.',
};
