import { Router } from 'express';
import { credentialLeaf, toHex } from '@zkgate/core';
import { badRequest, conflict, handle, notFound } from '../errors.js';
import { addGroupBody, addMemberBody, idParam, parse } from '../validation.js';
import { diffAgainst, pendingTree, publishedList } from '../registry.js';
import { syncChainLog } from '../accessLog.js';

export function adminRoutes({ db, chain, auth, config, logger }) {
  const r = Router();
  const read = auth.requireAdmin();
  const write = auth.requireAdmin({ recheck: true });

  r.get('/overview', read, handle(async (req, res) => {
    await syncChainLog({ db, chain, logger });
    const [gates, paused, info, balance] = await Promise.all([chain.getGates(), chain.isPaused(), chain.rootInfo(), chain.relayerBalance()]);
    const { snapshot } = await publishedList(db, chain);
    const diff = diffAgainst(snapshot, db);
    const counts = db.logCounts(Date.now() - 86_400_000);
    res.json({
      contract: { address: chain.address, network: config.chainName, chainId: chain.chainId, paused, currentRoot: info.root, rootUpdatedAt: info.updatedAt, leafCount: info.leafCount },
      relayer: { address: chain.relayerAddress, balanceEth: balance },
      gates,
      members: db.memberCounts(),
      root: { pendingChanges: diff.added + diff.revoked },
      log: { granted24h: counts.granted, rejected24h: counts.rejected },
      session: { address: req.admin.address, roles: req.admin.roles },
    });
  }));

  r.get('/members', read, handle(async (_req, res) => {
    const { snapshot } = await publishedList(db, chain);
    const published = new Set(snapshot?.leaves ?? []);
    const members = db.listMembers().map(({ leaf, ...m }) => ({ ...m, published: m.status === 'active' ? published.has(leaf) : !published.has(leaf) }));
    res.json({ members });
  }));

  r.post('/members', write, handle(async (req, res) => {
    const body = parse(addMemberBody, req.body);
    if (body.expiry * 1000 <= Date.now()) throw badRequest('invalid_expiry', 'The expiry must be in the future.');
    if (!db.getGroup(body.groupId)) throw badRequest('unknown_group', 'That group does not exist.');
    const leaf = toHex(credentialLeaf({ identityCommitment: body.commitment, level: body.level, groupId: body.groupId, expiry: body.expiry }));
    const out = db.addMember({ ...body, leaf });
    if (out.error === 'duplicate') throw conflict('duplicate', 'That commitment is already on the member list. Ask the member to create a new credential.');
    if (out.error === 'full') throw conflict('list_full', 'The member list is full.');
    logger.info({ memberId: out.id }, 'member added');
    res.status(201).json({ id: out.id, leafIndex: out.leafIndex, pendingRoot: pendingTree(db).root });
  }));

  r.post('/members/:id/revoke', write, handle(async (req, res) => {
    const id = parse(idParam, req.params.id);
    const out = db.revokeMember(id);
    if (out.error === 'not_found') throw notFound('not_found', 'Member not found.');
    if (out.error === 'already_revoked') throw conflict('already_revoked', 'This member is already revoked.');
    logger.info({ memberId: id }, 'member revoked');
    res.json({ ok: true, pendingRoot: pendingTree(db).root });
  }));

  r.get('/groups', read, handle(async (_req, res) => {
    res.json({ groups: db.listGroups() });
  }));

  r.post('/groups', write, handle(async (req, res) => {
    const { name } = parse(addGroupBody, req.body);
    const out = db.addGroup(name);
    if (out.error) throw conflict('duplicate', 'A group with that name already exists.');
    res.status(201).json(out.group);
  }));

  r.get('/root', read, handle(async (_req, res) => {
    const { info, snapshot } = await publishedList(db, chain);
    const pending = pendingTree(db);
    const diff = diffAgainst(snapshot, db);
    res.json({
      onChain: { root: info.root, leafCount: info.leafCount, updatedAt: info.updatedAt },
      pending: { root: pending.root, leafCount: pending.leafCount, added: diff.added, revoked: diff.revoked },
      inSync: pending.root === info.root || (pending.leafCount === 0 && !info.root),
    });
  }));

  // Saves the leaf list for the next root. The issuer then publishes the root
  // from their own wallet; the server never holds the issuer key.
  r.post('/root/prepare', write, handle(async (req, res) => {
    if (!req.admin.roles.includes('issuer')) throw badRequest('missing_role', 'Publishing needs the issuer role.');
    const pending = pendingTree(db);
    if (pending.leafCount === 0) throw badRequest('empty_list', 'Add a member before publishing.');
    db.saveSnapshot(pending.root, pending.leaves);
    res.json({ root: pending.root, leafCount: pending.leafCount });
  }));

  r.get('/log', read, handle(async (_req, res) => {
    await syncChainLog({ db, chain, logger });
    res.json({ entries: db.listLog(300) });
  }));

  return r;
}
