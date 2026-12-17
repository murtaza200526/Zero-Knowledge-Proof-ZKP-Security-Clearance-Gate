import { Router } from 'express';
import { EPOCH_LENGTH, ROOT_GRACE_PERIOD, TREE_DEPTH, MerkleTree, toHex } from '@zkgate/core';
import { handle, notFound } from '../errors.js';
import { address, commitment, hex32, parse } from '../validation.js';
import { publishedList, ZERO_LEAF } from '../registry.js';
import { syncChainLog } from '../accessLog.js';

export function publicRoutes({ db, chain, config, logger, limits }) {
  const r = Router();

  r.get('/health', handle(async (_req, res) => {
    let chainOk = false;
    try {
      chainOk = await chain.ping();
    } catch {
      chainOk = false;
    }
    res.status(chainOk ? 200 : 503).json({ ok: chainOk, chain: chainOk ? 'reachable' : 'unreachable' });
  }));

  r.get('/config', handle(async (_req, res) => {
    const [gates, paused] = await Promise.all([chain.getGates(), chain.isPaused()]);
    res.json({
      chainId: chain.chainId,
      network: { name: config.chainName, rpcUrl: config.publicRpcUrl, explorerUrl: config.explorerUrl },
      contractAddress: chain.address,
      contractName: 'ClearanceGate',
      paused,
      relayerAddress: chain.relayerAddress,
      epochLength: EPOCH_LENGTH,
      treeDepth: TREE_DEPTH,
      rootGracePeriod: ROOT_GRACE_PERIOD,
      gates,
      groups: db.listGroups().map(({ id, slug, name }) => ({ id, slug, name })),
    });
  }));

  // The full leaf list behind the live root. Everyone downloads the same list
  // and computes their own Merkle path, so the server never learns whose leaf
  // is being proved.
  r.get('/tree', handle(async (_req, res) => {
    const { info, snapshot } = await publishedList(db, chain);
    let inSync = false;
    if (snapshot) {
      // Defence in depth: recompute the root rather than trusting the stored one.
      inSync = toHex(new MerkleTree(snapshot.leaves).root) === info.root;
    }
    res.json({
      root: inSync ? info.root : null,
      onChainRoot: info.root,
      depth: TREE_DEPTH,
      leaves: inSync ? snapshot.leaves : [],
      memberCount: inSync ? snapshot.leaves.filter((l) => l !== ZERO_LEAF).length : 0,
      publishedAt: info.updatedAt,
      inSync,
    });
  }));

  // Lets a member's browser fetch what the issuer attached to its commitment.
  r.get('/credentials/:commitment', limits.lookup, handle(async (req, res) => {
    const c = parse(commitment, req.params.commitment);
    const m = db.getMemberByCommitment(c);
    if (!m) return res.json({ status: 'unknown' });
    let status = m.status;
    if (status === 'active') {
      const { snapshot } = await publishedList(db, chain);
      status = snapshot?.leaves.includes(m.leaf) ? 'active' : 'pending';
    }
    res.json({ status, level: m.level, groupId: m.groupId, expiry: m.expiry });
  }));

  r.get('/passes/:address', handle(async (req, res) => {
    const holder = parse(address, req.params.address);
    const gates = await chain.getGates();
    const passes = [];
    for (const g of gates) {
      const validUntil = await chain.passExpiry(g.id, holder);
      if (validUntil > 0) passes.push({ gateId: g.id, validUntil });
    }
    res.json({ passes });
  }));

  // A member can look up the log entry for their own one-time code.
  r.get('/log/:nullifier', handle(async (req, res) => {
    const n = parse(hex32, req.params.nullifier);
    await syncChainLog({ db, chain, logger });
    const entry = db.getGrantedLog(n);
    if (!entry) throw notFound('not_found', 'No log entry for that one-time code.');
    res.json(entry);
  }));

  return r;
}
