// Loads and validates configuration from the environment. The server refuses
// to start with a missing or weak secret rather than falling back to a default.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, isAbsolute, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { z } from 'zod';

const SERVER_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
dotenv.config({ path: resolve(SERVER_ROOT, '.env'), quiet: true });

// Hardhat's built-in development accounts. Their keys are public, so they must
// never be used on a real network.
const HARDHAT_DEV_KEYS = new Set([
  '0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80',
  '0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d',
  '0x5de4111afa1a4b94908f83103eb1f1706367c2e68ca870fc3fb9a804cdab365a',
]);

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  HOST: z.string().default('127.0.0.1'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  CORS_ORIGINS: z.string().default('http://localhost:5173,http://127.0.0.1:5173'),
  TRUST_PROXY: z.enum(['true', 'false']).default('false'),
  RPC_URL: z.string().url().default('http://127.0.0.1:8545'),
  PUBLIC_RPC_URL: z.string().url().optional(),
  CHAIN_NAME: z.string().default('Hardhat Local'),
  EXPLORER_URL: z.string().url().optional().or(z.literal('')),
  DEPLOYMENT_FILE: z.string().default('../contracts/deployments/localhost.json'),
  RELAYER_PRIVATE_KEY: z.string().regex(/^0x[0-9a-fA-F]{64}$/, 'RELAYER_PRIVATE_KEY must be a 0x-prefixed 32-byte hex key'),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
  DB_FILE: z.string().default('./data/gate.db'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
});

export function loadConfig(env = process.env) {
  const parsed = schema.safeParse(env);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`).join('\n');
    throw new Error(`Invalid server configuration:\n${issues}\nCopy server/.env.example to server/.env (or run "npm run setup").`);
  }
  const e = parsed.data;
  const abs = (p) => (isAbsolute(p) ? p : resolve(SERVER_ROOT, p));

  const deploymentFile = abs(e.DEPLOYMENT_FILE);
  if (!existsSync(deploymentFile)) {
    throw new Error(`Deployment file not found: ${deploymentFile}\nStart the chain and run "npm run deploy:local" first.`);
  }
  const deployment = JSON.parse(readFileSync(deploymentFile, 'utf8'));

  if (deployment.chainId !== 31337 && HARDHAT_DEV_KEYS.has(e.RELAYER_PRIVATE_KEY.toLowerCase())) {
    throw new Error('RELAYER_PRIVATE_KEY is a public Hardhat development key. Use a dedicated key on real networks.');
  }
  if (e.NODE_ENV === 'production' && /change-me|example|secret/i.test(e.JWT_SECRET)) {
    throw new Error('JWT_SECRET looks like a placeholder. Generate a random one.');
  }

  return {
    env: e.NODE_ENV,
    host: e.HOST,
    port: e.PORT,
    corsOrigins: e.CORS_ORIGINS.split(',').map((s) => s.trim()).filter(Boolean),
    trustProxy: e.TRUST_PROXY === 'true',
    rpcUrl: e.RPC_URL,
    publicRpcUrl: e.PUBLIC_RPC_URL ?? e.RPC_URL,
    chainName: e.CHAIN_NAME,
    explorerUrl: e.EXPLORER_URL || null,
    relayerKey: e.RELAYER_PRIVATE_KEY,
    jwtSecret: e.JWT_SECRET,
    dbFile: e.DB_FILE === ':memory:' ? ':memory:' : abs(e.DB_FILE),
    logLevel: e.LOG_LEVEL,
    zkDir: resolve(SERVER_ROOT, 'zk'),
    deployment,
  };
}
