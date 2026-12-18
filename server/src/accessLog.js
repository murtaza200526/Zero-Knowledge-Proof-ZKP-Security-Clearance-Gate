// Shared helpers for writing the access log.

export function claimFor(route, gate, groups) {
  if (!gate) return route === 'clearance' ? 'level ≥ ?' : 'in ?';
  if (route === 'clearance') return `level ≥ ${gate.minLevel}`;
  const g = groups.find((x) => x.id === gate.groupId);
  return `in ${g?.slug ?? `group-${gate.groupId}`}`;
}

/** Imports AccessGranted events (e.g. from direct wallet submissions) into the log. */
export async function syncChainLog({ db, chain, logger }) {
  // Keyed by deployment: block numbers from an earlier chain say nothing about this one.
  const cursor = `lastSyncedBlock:${chain.deploymentId}`;
  try {
    const from = Number(db.getMeta(cursor) ?? chain.deployBlock);
    const { events, toBlock } = await chain.grantedEventsSince(from);
    if (events.length) {
      const gates = await chain.getGates();
      const groups = db.listGroups();
      for (const e of events) {
        const gate = gates.find((g) => g.id === e.gateId);
        db.addLog({ createdAt: e.createdAt, gateId: e.gateId, route: e.route, claim: claimFor(e.route, gate, groups), nullifier: e.nullifier, result: 'granted', txHash: e.txHash, via: e.via });
      }
    }
    db.setMeta(cursor, toBlock);
  } catch (err) {
    logger.warn({ err: { message: err.message } }, 'could not sync access log from chain');
  }
}
