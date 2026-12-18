// Deploys the two Groth16 verifiers and ClearanceGate, configures the demo
// gate and writes deployments/<network>.json for the server and web app.
// "hardhat run" sets HARDHAT_NETWORK itself. deploy:local starts this file with
// plain node, because the Hardhat launcher can crash while exiting on Windows
// (a libuv assertion, after the deploy has finished) and report a false failure.
process.env.HARDHAT_NETWORK ??= 'localhost';
const { ethers, network, artifacts, run } = require('hardhat');
const fs = require('node:fs');
const path = require('node:path');
const { savedIssuers, grantLocalIssuer } = require('./localIssuers.js');

const DEMO_GATE = {
  id: 1,
  name: 'Operations Archive',
  minLevel: 3, // clearance route: Level 3 or above
  groupId: 1, // membership route: group 1 (Incident Response in the server seed)
  passDuration: 30 * 60,
};

async function main() {
  await run('compile', { quiet: true });
  const [deployer] = await ethers.getSigners();
  console.log(`Deploying to ${network.name} as ${deployer.address}`);

  const clearanceVerifier = await (await ethers.getContractFactory('ClearanceVerifier')).deploy();
  await clearanceVerifier.waitForDeployment();
  const membershipVerifier = await (await ethers.getContractFactory('MembershipVerifier')).deploy();
  await membershipVerifier.waitForDeployment();

  const Gate = await ethers.getContractFactory('ClearanceGate');
  const gate = await Gate.deploy(deployer.address, await clearanceVerifier.getAddress(), await membershipVerifier.getAddress());
  const deployTx = gate.deploymentTransaction();
  await gate.waitForDeployment();
  const receipt = await deployTx.wait();

  await (await gate.setGate(DEMO_GATE.id, DEMO_GATE.name, DEMO_GATE.minLevel, DEMO_GATE.groupId, DEMO_GATE.passDuration, true)).wait();

  const { chainId } = await ethers.provider.getNetwork();
  if (network.name === 'localhost') {
    for (const address of savedIssuers()) {
      await grantLocalIssuer(gate, deployer, address);
      console.log(`Local issuer        ${address}`);
    }
  }
  const out = {
    network: network.name,
    chainId: Number(chainId),
    address: await gate.getAddress(),
    clearanceVerifier: await clearanceVerifier.getAddress(),
    membershipVerifier: await membershipVerifier.getAddress(),
    admin: deployer.address,
    deployBlock: receipt.blockNumber,
    deployedAt: new Date().toISOString(),
    abi: (await artifacts.readArtifact('ClearanceGate')).abi,
  };
  const dir = path.join(__dirname, '..', 'deployments');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `${network.name}.json`), JSON.stringify(out, null, 2));

  console.log(`ClearanceGate       ${out.address}`);
  console.log(`ClearanceVerifier   ${out.clearanceVerifier}`);
  console.log(`MembershipVerifier  ${out.membershipVerifier}`);
  console.log(`Gate #${DEMO_GATE.id} "${DEMO_GATE.name}": level >= ${DEMO_GATE.minLevel} or group ${DEMO_GATE.groupId}, pass ${DEMO_GATE.passDuration / 60} min`);
  console.log(`Wrote deployments/${network.name}.json`);
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
