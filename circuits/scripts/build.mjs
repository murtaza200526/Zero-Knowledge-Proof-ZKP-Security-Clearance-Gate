// Compiles the circuits, runs a local Groth16 trusted setup and installs the
// artifacts where the contracts, server and web app expect them.
//
//   npm run circuits:build            build everything that is missing
//   npm run circuits:build -- --force rebuild from scratch (new keys!)
//
// SECURITY: the Powers of Tau and phase-2 ceremonies below are run by ONE
// party on this machine. That is fine for development and a demonstration,
// but whoever runs it could keep the "toxic waste" and forge proofs. A real
// deployment must use a public multi-party Powers of Tau file and a
// multi-party phase-2 ceremony.

import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const REPO = resolve(ROOT, '..');
const SRC = join(ROOT, 'src');
const BUILD = join(ROOT, 'build');
const PTAU_DIR = join(ROOT, 'ptau');
const NODE_MODULES = join(REPO, 'node_modules');

const CIRCOM = require.resolve('circom2/cli.js');
const SNARKJS = join(dirname(require.resolve('snarkjs')), 'cli.cjs');

const CIRCUITS = [
  { name: 'clearance', verifier: 'ClearanceVerifier' },
  { name: 'membership', verifier: 'MembershipVerifier' },
];

const OUT = {
  web: join(REPO, 'web', 'public', 'zk'),
  server: join(REPO, 'server', 'zk'),
  verifiers: join(REPO, 'contracts', 'contracts', 'verifiers'),
  fixtures: join(REPO, 'contracts', 'test', 'fixtures'),
};

const force = process.argv.includes('--force');

function run(cmd, args, cwd = ROOT) {
  execFileSync(process.execPath, [cmd, ...args], { cwd, stdio: ['ignore', 'inherit', 'inherit'] });
}

function snarkjs(...args) {
  run(SNARKJS, args);
}

function step(msg) {
  console.log(`\n\x1b[35m▸ ${msg}\x1b[0m`);
}

function constraintCount(r1cs) {
  // r1cs header: magic(4) version(4) nSections(4), then sections. Header section (type 1)
  // holds fieldSize, prime, nWires, nPubOut, nPubIn, nPrvIn, nLabels, mConstraints.
  const buf = readFileSync(r1cs);
  let off = 12;
  const nSections = buf.readUInt32LE(8);
  for (let s = 0; s < nSections; s++) {
    const type = buf.readUInt32LE(off);
    const size = Number(buf.readBigUInt64LE(off + 4));
    const body = off + 12;
    if (type === 1) {
      const fieldSize = buf.readUInt32LE(body);
      const p = body + 4 + fieldSize;
      return buf.readUInt32LE(p + 4 * 4 + 8); // after nWires,nPubOut,nPubIn,nPrvIn (u32) and nLabels (u64)
    }
    off = body + size;
  }
  throw new Error('Could not read the constraint count');
}

if (force) {
  rmSync(BUILD, { recursive: true, force: true });
  rmSync(PTAU_DIR, { recursive: true, force: true });
}
for (const dir of [BUILD, PTAU_DIR, ...Object.values(OUT)]) mkdirSync(dir, { recursive: true });

// 1. Compile -----------------------------------------------------------------
// circom2 runs the compiler as WASM; on Windows it only writes reliably to its
// working directory, so each circuit is compiled from inside build/.
let maxConstraints = 0;
for (const { name } of CIRCUITS) {
  const r1cs = join(BUILD, `${name}.r1cs`);
  if (force || !existsSync(r1cs)) {
    step(`Compiling ${name}.circom`);
    copyFileSync(join(SRC, `${name}.circom`), join(BUILD, `${name}.circom`));
    run(CIRCOM, [`${name}.circom`, '--r1cs', '--wasm', '--sym', '--O2', '-l', '../src', '-l', '../../node_modules', '-o', '.'], BUILD);
  }
  const n = constraintCount(r1cs);
  console.log(`  ${name}: ${n} constraints`);
  maxConstraints = Math.max(maxConstraints, n);
}

// 2. Powers of Tau (phase 1) -------------------------------------------------
const power = Math.max(12, Math.ceil(Math.log2(maxConstraints + 1)) + 1);
const ptauFinal = join(PTAU_DIR, `pot${power}_final.ptau`);
if (!existsSync(ptauFinal)) {
  step(`Powers of Tau ceremony (2^${power}, single local contribution)`);
  const p0 = join(PTAU_DIR, `pot${power}_0000.ptau`);
  const p1 = join(PTAU_DIR, `pot${power}_0001.ptau`);
  const pb = join(PTAU_DIR, `pot${power}_beacon.ptau`);
  snarkjs('powersoftau', 'new', 'bn128', String(power), p0);
  snarkjs('powersoftau', 'contribute', p0, p1, '--name=Local contribution', `-e=${randomBytes(32).toString('hex')}`);
  snarkjs('powersoftau', 'beacon', p1, pb, randomBytes(32).toString('hex'), '10', '-n=Final beacon');
  step('Preparing phase 2 (this is the slow part)');
  snarkjs('powersoftau', 'prepare', 'phase2', pb, ptauFinal);
  for (const f of [p0, p1, pb]) rmSync(f, { force: true });
}

// 3. Circuit-specific keys (phase 2) and exports ------------------------------
for (const { name, verifier } of CIRCUITS) {
  const r1cs = join(BUILD, `${name}.r1cs`);
  const z0 = join(BUILD, `${name}_0000.zkey`);
  const zFinal = join(BUILD, `${name}_final.zkey`);
  const vkey = join(BUILD, `${name}_vkey.json`);
  const sol = join(OUT.verifiers, `${verifier}.sol`);

  if (force || !existsSync(zFinal)) {
    step(`Groth16 setup for ${name}`);
    snarkjs('groth16', 'setup', r1cs, ptauFinal, z0);
    snarkjs('zkey', 'contribute', z0, zFinal, `--name=${name} local contribution`, `-e=${randomBytes(32).toString('hex')}`);
    rmSync(z0, { force: true });
    snarkjs('zkey', 'verify', r1cs, ptauFinal, zFinal);
  }

  step(`Exporting ${name} verification key and Solidity verifier`);
  snarkjs('zkey', 'export', 'verificationkey', zFinal, vkey);
  snarkjs('zkey', 'export', 'solidityverifier', zFinal, sol);
  // SnarkJS names every verifier "Groth16Verifier"; give each a unique name.
  const source = readFileSync(sol, 'utf8')
    .replace(/contract Groth16Verifier/, `contract ${verifier}`)
    .replace(/pragma solidity [^;]+;/, 'pragma solidity ^0.8.24;');
  writeFileSync(sol, `// Generated by circuits/scripts/build.mjs from ${name}_final.zkey. Do not edit.\n${source}`);

  // Install artifacts.
  copyFileSync(join(BUILD, `${name}_js`, `${name}.wasm`), join(OUT.web, `${name}.wasm`));
  copyFileSync(zFinal, join(OUT.web, `${name}_final.zkey`));
  copyFileSync(vkey, join(OUT.web, `${name}_vkey.json`));
  copyFileSync(vkey, join(OUT.server, `${name}_vkey.json`));
  copyFileSync(join(BUILD, `${name}_js`, `${name}.wasm`), join(OUT.fixtures, `${name}.wasm`));
  copyFileSync(zFinal, join(OUT.fixtures, `${name}_final.zkey`));
}

writeFileSync(
  join(OUT.server, 'manifest.json'),
  JSON.stringify({ builtAt: new Date().toISOString(), power, circuits: CIRCUITS.map((c) => c.name), trustedSetup: 'single-party local (development only)' }, null, 2),
);

console.log('\n\x1b[32m✓ Circuits built and installed.\x1b[0m');
