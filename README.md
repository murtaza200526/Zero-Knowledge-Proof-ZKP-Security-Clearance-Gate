# ZKP Security Clearance Gate

Access control where a member proves **"I hold Level 3 clearance or above"** or
**"I belong to Incident Response"** without revealing their name, exact level,
group or position on the member list. Proofs are real Groth16 zero-knowledge
proofs, built in the browser and verified by a Solidity contract on an Ethereum
chain.

> **Status: a working prototype for study and demonstration, not production-secure.**
> The trusted setup is a local single-party ceremony and nothing here has had an
> external security review. See [docs/SECURITY.md](docs/SECURITY.md).

## How it works

1. **Credential.** The member's browser generates a secret `s` and sends only
   `Poseidon(s)` (the *commitment*) to the issuer.
2. **Issuing.** The issuer adds `Poseidon(commitment, level, group, expiry)` as a
   leaf of a depth-16 Merkle tree and publishes the root on-chain.
3. **Proving.** The browser downloads the full leaf list, computes its own Merkle
   path and builds a proof that it knows a secret whose leaf is in the tree and
   whose attributes meet the gate's policy. The proof also outputs a one-time
   code (nullifier) `Poseidon(s, gateId, epoch)` and is bound to a pass-holder address.
4. **Verifying.** The contract checks the proof, the root, the time window and the
   one-time code, then grants a 30-minute pass to the chosen address. A relayer
   can submit the proof so the member's own wallet never touches the gate.

Full design, threat model and signal table: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

| Package | What it is |
| --- | --- |
| `packages/zk-core` | Shared Poseidon hashing, Merkle tree, circuit inputs (JS) |
| `circuits` | Circom 2 circuits (`clearance`, `membership`) and the setup script |
| `contracts` | `ClearanceGate.sol` + generated Groth16 verifiers, Hardhat tests |
| `server` | Express API: relayer, member registry, wallet sign-in, access log |
| `web` | React + Vite front end (member app and issuer console) |

## Run it locally

Requires Node 22+ (tested on Node 24) and npm 10+. No global Circom install is
needed: the `circom2` package runs the compiler as WebAssembly.

```powershell
npm install
```

```powershell
npm run setup
```

```powershell
npm run circuits:build
```

`circuits:build` compiles the circuits, runs the local trusted setup (a few
minutes) and copies keys and verifiers into the other packages. Then, in three
terminals:

```powershell
npm run chain
```

```powershell
npm run deploy:local; npm run seed; npm run server
```

```powershell
npm run web
```

Open <http://localhost:5173>. You need MetaMask (or another injected wallet)
connected to `http://127.0.0.1:8545`, chain id 31337.

- **Issuer console** (`/admin`): give your own MetaMask address access on the local
  chain with `npm run issuer:add -- 0xYourAddress` (the public address, never a
  private key). It grants the issuer and admin roles and 10 test ETH, and is saved in
  the git-ignored `contracts/.env` so `deploy:local` repeats it after a restart.
- **Member**: on `/app/credentials` create a vault and a credential, copy the
  commitment, add it in the console, publish the root, then go to `/app/verify`.

`npm run seed` adds 24 decoy members so a real member is hidden in a crowd; their
secrets are discarded, so nobody can prove with them.

## Tests

```powershell
npm test
```

| Suite | Count | Covers |
| --- | --- | --- |
| zk-core | 8 | hashing, Merkle tree, requirement checks |
| circuits | 8 | real proofs; low level, wrong group, expired, forged path, wrong secret, tampered signals |
| contracts | 21 | real proofs on-chain; replay, front-running, stale epoch, unknown root, pause, revocation, no private data in events |
| server | 13 | headers, CORS, validation, wallet sign-in, roles, forged proof, replay, archive access, rate limits |
| web | 9 | formatting, vault encryption, backup and restore |

With the stack running, `npm run e2e` runs 19 end-to-end checks against the
live chain and API, including both submission paths and revocation.
It adds a few test members to the list. To run it against another stack, set
`API_URL`, `RPC_URL` and `DEPLOYMENT_FILE` (the deployment JSON for that chain).

## Not implemented

- A multi-party trusted-setup ceremony (required before real use).
- Testnet deployment. A Sepolia network is configured in `contracts/hardhat.config.js`
  but has not been deployed or tested.
- Recovery without a backup: members can save an encrypted backup file, but a lost
  passphrase, or cleared browser data with no backup, means a new credential.
- Durable admin audit trail beyond the server log, and key management for the relayer
  beyond an environment variable.
