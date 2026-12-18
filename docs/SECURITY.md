# Security notes

This is a prototype. It has automated tests, including adversarial cases, but no
external audit. Do not use it to protect anything real without the work listed
under *Before production*.

## What is protected, and how

| Property | Mechanism | Tested in |
| --- | --- | --- |
| Level, group, expiry and identity stay private | Only six public signals leave the browser: one-time code, root, policy value, gate, epoch, pass holder | circuits, contracts (events and calldata scanned) |
| Cannot prove a level or group you don't have | Range-checked comparison and equality inside the circuit; the leaf hash binds the attributes | circuits, contracts |
| Cannot prove for a stronger policy than you meet | The contract builds `policyValue` from the gate config, not from the caller | contracts |
| No replay | Nullifier `Poseidon(s, gate, epoch)` is recorded on-chain | contracts, server, e2e |
| No front-running or proof theft | The pass holder is a public signal bound in the proof | contracts, e2e |
| Revocation | The leaf is zeroed in the next root; the issuer can close the old root's 10-minute grace window | contracts, e2e |
| Expired credentials | The circuit requires `expiry > end of the current epoch` | circuits, contracts |
| Issuer and admin actions | OpenZeppelin AccessControl roles, checked on-chain on every write and re-checked by the API | contracts, server |
| Emergency stop | Pausable | contracts |

The server never sees a secret or a Merkle path. It serves the same full leaf
list to everyone, so it cannot tell which leaf a member proves. The access log
stores only the claim (for example `level ≥ 3`), the one-time code, the outcome
and the transaction hash. It stores no IP addresses.

API hardening: Helmet with a `default-src 'none'` CSP, a CORS allow-list, a 32 KB
JSON limit, strict zod schemas that reject unknown fields, and per-route rate limits.
Errors never echo input, and every response is sent with `Cache-Control: no-store`.
Wallet sign-in uses single-use 5-minute nonces with role or pass checks against
the chain. Sessions use short-lived JWTs held in memory by the front end.

The browser vault encrypts secrets with AES-GCM using a PBKDF2-SHA256 key
(310,000 iterations) and locks after 15 minutes idle. A backup file holds that same
ciphertext, so it is only as strong as the passphrase. On restore the file is treated
as untrusted: its shape and iteration count are checked, and nothing is saved unless
it decrypts and authenticates.

## Known limitations

- **Trusted setup.** `npm run circuits:build` runs a single-party ceremony on your
  machine. Whoever holds its toxic waste can forge proofs. Production needs a
  multi-party phase-2 ceremony on top of a public Powers of Tau.
- **Anonymity set.** Privacy is only as large as the member list. With few
  members, or one member per group and level, the claim itself can identify someone.
- **Timing and network metadata.** Relaying hides the member's wallet from the
  chain, but the relayer still sees the HTTP request's origin. Use Tor or a VPN
  if that matters.
- **One pass per window.** The nullifier is per gate and per 30-minute epoch, so
  proofs made in different epochs are unlinkable to the chain but not
  rate-limited across epochs.
- **Browser storage.** A compromised browser or extension can read an unlocked
  vault. There is no hardware-key support.
- **Relayer key** lives in an environment variable. Hardhat's public dev keys are
  refused on any chain other than 31337.
- **Issuer trust.** The issuer decides who gets which level; the system proves
  membership in the issuer's list, nothing more.

## Before production

1. Run a multi-party trusted setup and publish the transcript.
2. Get independent audits of the circuits and the contract.
3. Keep issuer and admin roles in a multisig, and the relayer key in a KMS or HSM.
4. Deploy to a testnet, run the e2e suite there, and monitor relayer balance and errors.
5. Review rate limits and run the API behind a proxy with `TRUST_PROXY` set correctly.
