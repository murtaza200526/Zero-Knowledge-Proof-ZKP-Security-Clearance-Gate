import { Router } from 'express';
import { handle } from '../errors.js';
import { nonceBody, parse, verifyBody } from '../validation.js';

export function authRoutes({ auth, limits }) {
  const r = Router();
  r.post('/nonce', limits.auth, handle(async (req, res) => {
    const { address, purpose } = parse(nonceBody, req.body);
    res.json(auth.issueNonce(address, purpose));
  }));
  r.post('/verify', limits.auth, handle(async (req, res) => {
    const body = parse(verifyBody, req.body);
    res.json(await auth.verifySignature(body));
  }));
  return r;
}
