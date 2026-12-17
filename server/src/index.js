import { loadConfig } from './config.js';
import { createLogger } from './logger.js';
import { openDatabase } from './db.js';
import { createChain } from './chain.js';
import { createVerifier } from './zk.js';
import { createApp } from './app.js';
import { seedDefaults } from './seedDefaults.js';

let config;
try {
  config = loadConfig();
} catch (err) {
  console.error(`\n${err.message}\n`);
  process.exit(1);
}

const logger = createLogger(config.logLevel);
const db = openDatabase(config.dbFile);
seedDefaults(db);
const chain = createChain({ rpcUrl: config.rpcUrl, deployment: config.deployment, relayerKey: config.relayerKey });
const zk = createVerifier(config.zkDir);

try {
  await chain.ping();
} catch {
  logger.warn(`Cannot reach the chain at ${config.rpcUrl}. Start it with "npm run chain". The API will report errors until it is up.`);
}

const app = createApp({ config, db, chain, zk, logger });
const server = app.listen(config.port, config.host, () => {
  logger.info(`Gate API listening on http://${config.host}:${config.port} (contract ${chain.address}, relayer ${chain.relayerAddress})`);
});

function shutdown() {
  server.close(() => {
    db.close();
    process.exit(0);
  });
  setTimeout(() => process.exit(0), 3000).unref();
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
