import { Router } from 'express';
import { forbidden, handle } from '../errors.js';
import { ARCHIVE_DOCUMENTS } from '../archiveData.js';

/** The protected resource. Re-checks the pass on-chain on every request. */
export function archiveRoutes({ chain, auth }) {
  const r = Router();
  r.get('/', auth.requireArchive(), handle(async (req, res) => {
    const { address, gateId } = req.passHolder;
    const validUntil = await chain.passExpiry(gateId, address);
    if (validUntil <= Math.floor(Date.now() / 1000)) throw forbidden('no_pass', 'Your pass has expired. Prove your clearance again.');
    const gate = await chain.getGate(gateId);
    res.set('Cache-Control', 'no-store');
    res.json({ gate: gate && { id: gate.id, name: gate.name }, validUntil, documents: ARCHIVE_DOCUMENTS });
  }));
  return r;
}
