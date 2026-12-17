import { z } from 'zod';
import { FIELD_MODULUS, MAX_LEVEL, MIN_LEVEL } from '@zkgate/core';
import { badRequest } from './errors.js';

const decimal = z.string().max(80).regex(/^\d+$/, 'must be a decimal string');
export const fieldElement = decimal.refine((v) => /^\d+$/.test(v) && BigInt(v) < FIELD_MODULUS, 'must be below the BN254 field modulus');
export const hex32 = z.string().regex(/^0x[0-9a-fA-F]{64}$/, 'must be 0x followed by 64 hex characters').transform((v) => v.toLowerCase());
export const commitment = hex32.refine((v) => /^0x[0-9a-f]{64}$/.test(v) && BigInt(v) < FIELD_MODULUS && BigInt(v) !== 0n, 'must be a non-zero field element');
export const address = z.string().regex(/^0x[0-9a-fA-F]{40}$/, 'must be an Ethereum address');
export const route = z.enum(['clearance', 'membership']);

const g1 = z.tuple([fieldElement, fieldElement, fieldElement]);
const g2 = z.tuple([z.tuple([fieldElement, fieldElement]), z.tuple([fieldElement, fieldElement]), z.tuple([fieldElement, fieldElement])]);

export const relayBody = z
  .object({
    route,
    gateId: z.number().int().min(1).max(2 ** 31),
    proof: z.object({ pi_a: g1, pi_b: g2, pi_c: g1, protocol: z.literal('groth16').optional(), curve: z.literal('bn128').optional() }).strict(),
    publicSignals: z.array(fieldElement).length(6),
  })
  .strict();

export const nonceBody = z.object({ address, purpose: z.enum(['admin', 'archive']) }).strict();
export const verifyBody = z.object({ address, nonce: z.string().regex(/^[0-9a-f]{32}$/), signature: z.string().regex(/^0x[0-9a-fA-F]{130}$/) }).strict();

export const addMemberBody = z
  .object({
    commitment,
    level: z.number().int().min(MIN_LEVEL).max(MAX_LEVEL),
    groupId: z.number().int().min(1).max(1_000_000),
    expiry: z.number().int().min(1).max(2 ** 40),
  })
  .strict();

export const addGroupBody = z
  .object({
    name: z
      .string()
      .trim()
      .min(2)
      .max(48)
      .regex(/^[A-Za-z0-9][A-Za-z0-9 &'.-]*$/, 'use letters, numbers, spaces and & \' . - only'),
  })
  .strict();

export const idParam = z.coerce.number().int().min(1).max(2 ** 31);

/** Parses `data` or throws a 400 with the first few issues (no echo of input values). */
export function parse(schema, data) {
  const r = schema.safeParse(data);
  if (!r.success) {
    const details = r.error.issues.slice(0, 5).map((i) => ({ path: i.path.join('.'), message: i.message }));
    throw badRequest('invalid_request', 'The request is not valid.', details);
  }
  return r.data;
}
