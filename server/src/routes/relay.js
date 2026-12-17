import { Router } from 'express';
import { EPOCH_LENGTH, PUBLIC_SIGNALS, toHex, toSolidityProof } from '@zkgate/core';
import { AppError, badRequest, handle, notFound } from '../errors.js';
import { parse, relayBody } from '../validation.js';
import { recipientFromSignal } from '../chain.js';
import { claimFor } from '../accessLog.js';

/**
 * POST /api/relay — verifies a proof off-chain, checks chain state, then submits
 * it from the relayer wallet. Nothing in the request identifies the member, and
 * nothing beyond the claim, one-time code and outcome is logged.
 */
export function relayRoutes({ db, chain, zk, logger, limits }) {
  const r = Router();

  r.post('/', limits.relay, handle(async (req, res) => {
    const body = parse(relayBody, req.body);
    const { route, gateId, proof, publicSignals } = body;

    const gate = await chain.getGate(gateId);
    if (!gate) throw notFound('gate_not_found', 'This gate does not exist.');
    const groups = db.listGroups();
    const claim = claimFor(route, gate, groups);
    const nullifier = toHex(publicSignals[PUBLIC_SIGNALS.nullifierHash]);

    const reject = (status, code, message, { log = true } = {}) => {
      if (log) db.addLog({ gateId, route, claim, nullifier, result: 'rejected', reason: message.split('.')[0], via: 'relay' });
      return new AppError(status, code, message);
    };

    if (!gate.active) throw reject(409, 'gate_inactive', 'This gate is currently closed.');
    const policy = route === 'clearance' ? gate.minLevel : gate.groupId;
    if (!policy) throw reject(400, 'route_disabled', 'This gate does not accept this kind of proof.');

    // Public signals must describe this gate's actual policy.
    if (BigInt(publicSignals[PUBLIC_SIGNALS.gateId]) !== BigInt(gateId)) throw reject(400, 'gate_mismatch', 'The proof was made for a different gate.');
    if (BigInt(publicSignals[PUBLIC_SIGNALS.policyValue]) !== BigInt(policy)) throw reject(400, 'policy_mismatch', 'The proof does not match the gate’s current policy.');
    const recipient = recipientFromSignal(publicSignals[PUBLIC_SIGNALS.recipient]);
    if (!recipient) throw reject(400, 'invalid_recipient', 'The pass holder address in the proof is not valid.');

    // 1. Cryptographic check, off-chain and free.
    if (!(await zk.verify(route, publicSignals, proof))) throw reject(422, 'invalid_proof', 'Proof did not verify. It was not sent to the chain.');

    // 2. Chain state checks, to give a clear reason without spending gas.
    if (await chain.isPaused()) throw reject(503, 'paused', 'The gate is paused by the administrator.');
    if (await chain.isNullifierUsed(publicSignals[PUBLIC_SIGNALS.nullifierHash])) throw reject(409, 'nullifier_used', 'Code already used. A pass was already granted with this one-time code.');
    if (!(await chain.isKnownRoot(publicSignals[PUBLIC_SIGNALS.root]))) throw reject(409, 'unknown_root', 'Member list out of date. Refresh and build a new proof.');
    const epoch = Number(publicSignals[PUBLIC_SIGNALS.epoch]);
    const chainEpoch = Math.floor((await chain.latestTimestamp()) / EPOCH_LENGTH);
    if (epoch !== chainEpoch && epoch + 1 !== chainEpoch) throw reject(409, 'stale_epoch', 'The proof was made for an earlier time window. Build a new one.');

    // 3. Submit.
    const { pA, pB, pC } = toSolidityProof(proof);
    const result = await chain.submitAccess({
      route,
      gateId,
      root: publicSignals[PUBLIC_SIGNALS.root],
      epoch,
      nullifier: publicSignals[PUBLIC_SIGNALS.nullifierHash],
      recipient,
      pA,
      pB,
      pC,
    });
    if (!result.ok) throw reject(409, result.code, result.message);

    db.addLog({ gateId, route, claim, nullifier, result: 'granted', txHash: result.txHash, via: 'relay' });
    logger.info({ gateId, route, tx: result.txHash }, 'access granted via relay');
    res.json({ status: 'granted', txHash: result.txHash, blockNumber: result.blockNumber, validUntil: result.validUntil, nullifierHash: nullifier });
  }));

  // Anything other than POST on /api/relay.
  r.all('/', (_req, _res, next) => next(badRequest('method_not_allowed', 'Use POST.')));
  return r;
}
