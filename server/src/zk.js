// Off-chain Groth16 verification with the same verification keys the Solidity
// verifiers were generated from. Invalid proofs are stopped here and never cost gas.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as snarkjs from 'snarkjs';

export function createVerifier(zkDir) {
  const keys = {};
  for (const circuit of ['clearance', 'membership']) {
    const file = join(zkDir, `${circuit}_vkey.json`);
    if (!existsSync(file)) throw new Error(`Missing ${file}. Run "npm run circuits:build" first.`);
    keys[circuit] = JSON.parse(readFileSync(file, 'utf8'));
    if (keys[circuit].nPublic !== 6) throw new Error(`${circuit} verification key must have 6 public signals`);
  }
  return {
    async verify(route, publicSignals, proof) {
      try {
        return await snarkjs.groth16.verify(keys[route], publicSignals, proof);
      } catch {
        return false;
      }
    },
  };
}
