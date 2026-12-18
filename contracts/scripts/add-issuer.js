// npm run issuer:add -- 0xYourAddress
const path = require('node:path');
const { ethers } = require('ethers');
const { grantLocalIssuer, rememberIssuer } = require('./localIssuers.js');

async function main() {
  const input = process.argv[2];
  if (!input || !ethers.isAddress(input)) throw new Error('Usage: npm run issuer:add -- 0xYourWalletAddress (the public address, never a private key)');
  const address = ethers.getAddress(input);
  const deployment = require(path.join(__dirname, '..', 'deployments', 'localhost.json'));
  const provider = new ethers.JsonRpcProvider(process.env.RPC_URL ?? 'http://127.0.0.1:8545');
  const signer = await provider.getSigner(0); // the Hardhat node's own unlocked deployer account
  await grantLocalIssuer(new ethers.Contract(deployment.address, deployment.abi, signer), signer, address);
  rememberIssuer(address);
  console.log(`${address} can now use the issuer console on the local chain.`);
}

main().catch((err) => {
  console.error(err.shortMessage ?? err.message);
  process.exitCode = 1;
});
