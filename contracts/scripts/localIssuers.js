// Lets your own MetaMask address use the issuer console on the LOCAL chain,
// without importing a Hardhat test key. Addresses are remembered in
// contracts/.env (git-ignored) so deploy:local grants them again after a restart.
const fs = require('node:fs');
const path = require('node:path');
const { ethers } = require('ethers');

const LOCAL_CHAIN_ID = 31337n;
const ENV_FILE = path.join(__dirname, '..', '.env');
const LINE = /^LOCAL_ISSUERS=(.*)$/m;

const readEnv = () => (fs.existsSync(ENV_FILE) ? fs.readFileSync(ENV_FILE, 'utf8') : '');

function savedIssuers() {
  const value = readEnv().match(LINE)?.[1] ?? '';
  return value.split(',').map((a) => a.trim()).filter(Boolean).map((a) => ethers.getAddress(a));
}

function rememberIssuer(address) {
  const list = [...new Set([...savedIssuers(), address])].join(',');
  const env = readEnv();
  const next = LINE.test(env) ? env.replace(LINE, `LOCAL_ISSUERS=${list}`) : `${env}${env && !env.endsWith('\n') ? '\n' : ''}LOCAL_ISSUERS=${list}\n`;
  fs.writeFileSync(ENV_FILE, next);
}

/** Grants the issuer and admin roles and tops the address up with valueless local test ETH. */
async function grantLocalIssuer(gate, signer, address) {
  const { chainId } = await signer.provider.getNetwork();
  if (chainId !== LOCAL_CHAIN_ID) throw new Error(`Local issuers are only for chain ${LOCAL_CHAIN_ID}, not ${chainId}.`);
  for (const role of [await gate.ISSUER_ROLE(), await gate.DEFAULT_ADMIN_ROLE()]) {
    if (!(await gate.hasRole(role, address))) await (await gate.grantRole(role, address)).wait();
  }
  if ((await signer.provider.getBalance(address)) < ethers.parseEther('1')) {
    await (await signer.sendTransaction({ to: address, value: ethers.parseEther('10') })).wait();
  }
}

module.exports = { savedIssuers, rememberIssuer, grantLocalIssuer };
