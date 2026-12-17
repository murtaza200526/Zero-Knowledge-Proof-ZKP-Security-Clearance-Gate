// Development seed: default groups, a set of decoy members (so a real member is
// hidden in a crowd), and a published root on the local chain.
//
//   npm run seed                 adds 24 decoys if the list is empty, publishes
//   npm run seed -- --members 50
//
// Decoy secrets are generated and immediately discarded: nobody can prove with them.
import { Contract, JsonRpcProvider, Wallet } from 'ethers';
import { credentialLeaf, identityCommitment, randomFieldElement, toHex } from '@zkgate/core';
import { loadConfig } from '../src/config.js';
import { openDatabase } from '../src/db.js';
import { seedDefaults } from '../src/seedDefaults.js';
import { pendingTree } from '../src/registry.js';

// Hardhat account #0: the deployer, which holds the admin and issuer roles locally.
const LOCAL_ISSUER_KEY = '0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80';

const argCount = process.argv.indexOf('--members');
const count = argCount > 0 ? Number(process.argv[argCount + 1]) : 24;

const config = loadConfig();
if (config.deployment.chainId !== 31337 && !process.env.ISSUER_PRIVATE_KEY) {
  console.error('Refusing to seed a non-local chain without ISSUER_PRIVATE_KEY.');
  process.exit(1);
}
const db = openDatabase(config.dbFile);
seedDefaults(db);

if (db.listMembers().length === 0) {
  const year = 365 * 86400;
  const now = Math.floor(Date.now() / 1000);
  for (let i = 0; i < count; i++) {
    const commitment = toHex(identityCommitment(randomFieldElement()));
    const level = 1 + Math.floor(Math.random() * 5);
    const groupId = 1 + (i % 3);
    const expiry = now + year + Math.floor(Math.random() * year);
    db.addMember({ commitment, level, groupId, expiry, leaf: toHex(credentialLeaf({ identityCommitment: commitment, level, groupId, expiry })) });
  }
  console.log(`Added ${count} decoy members.`);
} else {
  console.log(`Member list already has ${db.listMembers().length} entries; not adding decoys.`);
}

const pending = pendingTree(db);
db.saveSnapshot(pending.root, pending.leaves);

const provider = new JsonRpcProvider(config.rpcUrl, config.deployment.chainId, { staticNetwork: true });
const issuer = new Wallet(process.env.ISSUER_PRIVATE_KEY ?? LOCAL_ISSUER_KEY, provider);
const gate = new Contract(config.deployment.address, config.deployment.abi, issuer);
const current = await gate.currentRoot();
if (toHex(current) === pending.root) {
  console.log(`Root ${pending.root} is already published.`);
} else {
  const tx = await gate.updateRoot(pending.root, pending.leafCount, false);
  await tx.wait();
  console.log(`Published root ${pending.root} (${pending.leafCount} leaves) in ${tx.hash}`);
}
db.close();
