// Everything the server needs from the blockchain, behind one small interface
// so the HTTP layer can be tested with a fake chain.
import { Contract, Interface, JsonRpcProvider, Wallet, formatEther, getAddress, toBeHex } from 'ethers';
import { ROUTES, toHex } from '@zkgate/core';

const ROLE_NAMES = { admin: 'DEFAULT_ADMIN_ROLE', issuer: 'ISSUER_ROLE' };

/** Human messages for the contract's custom errors. */
export const REVERT_MESSAGES = {
  GateNotFound: ['gate_not_found', 'This gate does not exist.'],
  GateInactive: ['gate_inactive', 'This gate is currently closed.'],
  RouteDisabled: ['route_disabled', 'This gate does not accept this kind of proof.'],
  UnknownRoot: ['unknown_root', 'Member list out of date. Refresh and build a new proof.'],
  StaleEpoch: ['stale_epoch', 'The proof was made for an earlier time window. Build a new one.'],
  NullifierAlreadyUsed: ['nullifier_used', 'Code already used. This proof (or another by the same member) was already accepted in this window.'],
  InvalidProof: ['invalid_proof', 'The contract rejected the proof.'],
  InvalidRecipient: ['invalid_recipient', 'The pass holder address is not valid.'],
  ValueOutOfField: ['out_of_field', 'A public value is outside the proof system field.'],
  EnforcedPause: ['paused', 'The gate is paused by the administrator.'],
};

export function createChain({ rpcUrl, deployment, relayerKey }) {
  const provider = new JsonRpcProvider(rpcUrl, deployment.chainId, { staticNetwork: true, polling: false });
  const iface = new Interface(deployment.abi);
  const contract = new Contract(deployment.address, deployment.abi, provider);
  const relayer = new Wallet(relayerKey, provider);
  const relayerContract = contract.connect(relayer);

  // Serialise relayer transactions so concurrent requests don't race on the nonce.
  let queue = Promise.resolve();
  const exclusive = (fn) => {
    const run = queue.then(fn, fn);
    queue = run.catch(() => {});
    return run;
  };

  // Short cache for gate policies: they change rarely and are read on every request.
  let gateCache = { at: 0, gates: null };

  async function getGates() {
    if (gateCache.gates && Date.now() - gateCache.at < 5000) return gateCache.gates;
    const ids = await contract.gateIds();
    const gates = await Promise.all(
      ids.map(async (id) => {
        const g = await contract.getGate(id);
        return { id: Number(id), name: g.name, slug: slugify(g.name), minLevel: Number(g.minLevel), groupId: Number(g.groupId), passDuration: Number(g.passDuration), active: g.active };
      }),
    );
    gateCache = { at: Date.now(), gates };
    return gates;
  }

  function explainRevert(err) {
    const data = err?.data ?? err?.info?.error?.data ?? err?.error?.data;
    if (data) {
      try {
        const parsed = iface.parseError(data);
        if (parsed && REVERT_MESSAGES[parsed.name]) {
          const [code, message] = REVERT_MESSAGES[parsed.name];
          return { code, message };
        }
      } catch {
        /* not a known error */
      }
    }
    if (err?.revert?.name && REVERT_MESSAGES[err.revert.name]) {
      const [code, message] = REVERT_MESSAGES[err.revert.name];
      return { code, message };
    }
    return null;
  }

  return {
    address: deployment.address,
    chainId: deployment.chainId,
    deployBlock: deployment.deployBlock ?? 0,
    // Changes on every deploy, unlike the address, which repeats after a local chain restart.
    deploymentId: `${deployment.address}@${deployment.deployedAt ?? deployment.deployBlock ?? 0}`,
    relayerAddress: relayer.address,

    async ping() {
      await provider.getBlockNumber();
      return true;
    },
    getGates,
    async getGate(id) {
      return (await getGates()).find((g) => g.id === id) ?? null;
    },
    invalidateGates() {
      gateCache = { at: 0, gates: null };
    },
    isPaused: () => contract.paused(),
    async rootInfo() {
      const [root, leafCount, updatedAt] = await Promise.all([contract.currentRoot(), contract.leafCount(), contract.rootUpdatedAt()]);
      return { root: root === 0n ? null : toHex(root), leafCount: Number(leafCount), updatedAt: Number(updatedAt) };
    },
    isKnownRoot: (root) => contract.isKnownRoot(BigInt(root)),
    isNullifierUsed: (n) => contract.nullifierUsed(BigInt(n)),
    async latestTimestamp() {
      const block = await provider.getBlock('latest');
      return Number(block.timestamp);
    },
    async passExpiry(gateId, holder) {
      return Number(await contract.passExpiry(gateId, getAddress(holder)));
    },
    async roles(holder) {
      const addr = getAddress(holder);
      const out = [];
      for (const [name, constant] of Object.entries(ROLE_NAMES)) {
        const role = await contract[constant]();
        if (await contract.hasRole(role, addr)) out.push(name);
      }
      return out;
    },
    async relayerBalance() {
      return formatEther(await provider.getBalance(relayer.address));
    },

    /** Simulates, then sends, verifyAccess from the relayer wallet. */
    submitAccess({ route, gateId, root, epoch, nullifier, recipient, pA, pB, pC }) {
      return exclusive(async () => {
        const args = [ROUTES[route], gateId, BigInt(root), BigInt(epoch), BigInt(nullifier), recipient, pA, pB, pC];
        try {
          // Dry run first: a revert here costs no gas and gives a precise reason.
          await relayerContract.verifyAccess.staticCall(...args);
          const tx = await relayerContract.verifyAccess(...args);
          const receipt = await tx.wait(1, 60_000);
          const granted = receipt.logs.map((l) => safeParse(iface, l)).find((e) => e?.name === 'AccessGranted');
          return { ok: true, txHash: receipt.hash, blockNumber: receipt.blockNumber, validUntil: granted ? Number(granted.args.validUntil) : null };
        } catch (err) {
          const reason = explainRevert(err);
          if (reason) return { ok: false, ...reason };
          throw err;
        }
      });
    },

    /** AccessGranted events in (fromBlock, latest]. Used to log grants made directly from wallets. */
    async grantedEventsSince(fromBlock) {
      const latest = await provider.getBlockNumber();
      if (latest <= fromBlock) return { events: [], toBlock: latest };
      const logs = await contract.queryFilter(contract.filters.AccessGranted(), fromBlock + 1, latest);
      const events = await Promise.all(
        logs.map(async (l) => {
          const [block, tx] = await Promise.all([l.getBlock(), l.getTransaction()]);
          return {
            gateId: Number(l.args.gateId),
            route: Number(l.args.route) === ROUTES.clearance ? 'clearance' : 'membership',
            nullifier: toHex(l.args.nullifierHash),
            txHash: l.transactionHash,
            createdAt: Number(block.timestamp) * 1000,
            via: getAddress(tx.from) === relayer.address ? 'relay' : 'wallet',
          };
        }),
      );
      return { events, toBlock: latest };
    },
  };
}

function safeParse(iface, log) {
  try {
    return iface.parseLog(log);
  } catch {
    return null;
  }
}

export function slugify(s) {
  return String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

/** Recipient public signal (decimal) -> checksummed address, or null if not a valid address. */
export function recipientFromSignal(signal) {
  const v = BigInt(signal);
  if (v === 0n || v >= 2n ** 160n) return null;
  return getAddress(toBeHex(v, 20));
}
