// In-browser Groth16 proving with SnarkJS. The witness (secret, level, group,
// Merkle path) is used only inside this function and never leaves the tab.

export class ProverError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

const PROVE_TIMEOUT = 120_000;

async function assertArtifact(url) {
  const res = await fetch(url, { method: 'HEAD' }).catch(() => null);
  const type = res?.headers.get('content-type') ?? '';
  // Vite serves index.html for unknown paths, so check the type too.
  if (!res?.ok || type.includes('text/html')) {
    throw new ProverError('missing-artifacts', 'The circuit files are not installed. Run "npm run circuits:build" first.');
  }
}

export async function generateProof({ circuit, input, onStage }) {
  const base = `/zk/${circuit}`;
  const wasm = `${base}.wasm`;
  const zkey = `${base}_final.zkey`;
  await Promise.all([assertArtifact(wasm), assertArtifact(zkey)]);

  onStage?.('loading');
  const { groth16 } = await import('snarkjs');

  onStage?.('proving');
  const started = performance.now();
  let timer;
  try {
    const result = await Promise.race([
      groth16.fullProve(input, wasm, zkey),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new ProverError('timeout', 'Proof generation took too long.')), PROVE_TIMEOUT);
      }),
    ]);

    // Self-check with the verification key before anything is sent.
    onStage?.('self-check');
    const vkey = await fetch(`${base}_vkey.json`).then((r) => r.json());
    const valid = await groth16.verify(vkey, result.publicSignals, result.proof);
    if (!valid) throw new ProverError('self-check', 'The proof failed its local self-check.');

    return { ...result, ms: Math.round(performance.now() - started) };
  } catch (err) {
    if (err instanceof ProverError) throw err;
    // A failed constraint surfaces as "Assert Failed" from the witness calculator.
    if (/assert/i.test(String(err?.message))) {
      throw new ProverError('constraint', 'Your credential does not satisfy the circuit’s rules, so no proof could be built.');
    }
    throw new ProverError('prover', err?.message ?? 'Proof generation failed.');
  } finally {
    clearTimeout(timer);
  }
}
