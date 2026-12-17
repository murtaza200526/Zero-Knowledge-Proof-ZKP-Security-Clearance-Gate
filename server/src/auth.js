// Wallet sign-in: the server issues a one-time nonce, the wallet signs a
// human-readable message containing it, and the server checks the signature
// and the wallet's rights ON-CHAIN before issuing a short-lived JWT.
import { randomBytes } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { getAddress, verifyMessage } from 'ethers';
import { forbidden, unauthorized } from './errors.js';

const NONCE_TTL_MS = 5 * 60_000;
const ADMIN_TTL_S = 60 * 60;
const ARCHIVE_MAX_TTL_S = 60 * 60;
const ISSUER = 'zkgate';

const PURPOSE_LABEL = { admin: 'Issuer console', archive: 'Operations Archive' };

export function createAuth({ db, chain, secret }) {
  function issueNonce(address, purpose) {
    db.purgeNonces();
    const nonce = randomBytes(16).toString('hex');
    const issued = new Date();
    const expires = new Date(issued.getTime() + NONCE_TTL_MS);
    const message = [
      'Clearance Gate wants you to sign in.',
      '',
      `Purpose: ${PURPOSE_LABEL[purpose]}`,
      `Address: ${getAddress(address)}`,
      `Chain ID: ${chain.chainId}`,
      `Contract: ${chain.address}`,
      `Nonce: ${nonce}`,
      `Issued At: ${issued.toISOString()}`,
      `Expires At: ${expires.toISOString()}`,
      '',
      'Signing is free and does not send a transaction.',
    ].join('\n');
    db.createNonce({ nonce, address: getAddress(address), purpose, message, expiresAt: expires.getTime() });
    return { nonce, message, expiresAt: Math.floor(expires.getTime() / 1000) };
  }

  async function verifySignature({ address, nonce, signature }) {
    const row = db.getNonce(nonce);
    const claimed = getAddress(address);
    if (!row || row.used || row.expiresAt < Date.now() || row.address !== claimed) {
      throw unauthorized('This sign-in request has expired or was already used. Try again.');
    }
    let recovered;
    try {
      recovered = getAddress(verifyMessage(row.message, signature));
    } catch {
      throw unauthorized('The signature could not be verified.');
    }
    if (recovered !== claimed) throw unauthorized('The signature does not match the wallet address.');
    if (!db.consumeNonce(nonce)) throw unauthorized('This sign-in request was already used.');

    if (row.purpose === 'admin') {
      const roles = await chain.roles(claimed);
      if (roles.length === 0) throw forbidden('not_issuer', 'This wallet does not hold the issuer or admin role on the gate contract.');
      const exp = Math.floor(Date.now() / 1000) + ADMIN_TTL_S;
      const token = jwt.sign({ roles }, secret, { subject: claimed, audience: 'admin', issuer: ISSUER, expiresIn: ADMIN_TTL_S, algorithm: 'HS256' });
      return { token, role: roles.includes('admin') ? 'admin' : 'issuer', roles, expiresAt: exp };
    }

    // Archive: needs an unexpired pass on any active gate.
    const gates = (await chain.getGates()).filter((g) => g.active);
    const now = Math.floor(Date.now() / 1000);
    let best = { gateId: null, validUntil: 0 };
    for (const g of gates) {
      const until = await chain.passExpiry(g.id, claimed);
      if (until > best.validUntil) best = { gateId: g.id, validUntil: until };
    }
    if (best.validUntil <= now) throw forbidden('no_pass', 'This wallet does not hold a current pass. Prove your clearance first.');
    const ttl = Math.min(best.validUntil - now, ARCHIVE_MAX_TTL_S);
    const token = jwt.sign({ gateId: best.gateId }, secret, { subject: claimed, audience: 'archive', issuer: ISSUER, expiresIn: ttl, algorithm: 'HS256' });
    return { token, role: 'pass-holder', roles: [], expiresAt: now + ttl, validUntil: best.validUntil };
  }

  function bearer(req, audience) {
    const header = req.get('authorization') ?? '';
    const m = /^Bearer ([A-Za-z0-9._-]+)$/.exec(header);
    if (!m) throw unauthorized();
    try {
      return jwt.verify(m[1], secret, { audience, issuer: ISSUER, algorithms: ['HS256'] });
    } catch {
      throw unauthorized();
    }
  }

  /** Express middleware for admin routes. Write routes re-check the role on-chain. */
  const requireAdmin = ({ recheck = false, role } = {}) =>
    async (req, _res, next) => {
      try {
        const claims = bearer(req, 'admin');
        let roles = claims.roles;
        if (recheck) {
          roles = await chain.roles(claims.sub);
          if (roles.length === 0) throw forbidden('not_issuer', 'This wallet no longer holds an issuer or admin role.');
        }
        if (role && !roles.includes(role)) throw forbidden('missing_role', `This action needs the ${role} role.`);
        req.admin = { address: claims.sub, roles };
        next();
      } catch (err) {
        next(err);
      }
    };

  const requireArchive = () => (req, _res, next) => {
    try {
      const claims = bearer(req, 'archive');
      req.passHolder = { address: claims.sub, gateId: claims.gateId };
      next();
    } catch (err) {
      next(err);
    }
  };

  return { issueNonce, verifySignature, requireAdmin, requireArchive };
}
