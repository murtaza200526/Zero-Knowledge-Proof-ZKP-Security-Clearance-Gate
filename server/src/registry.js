// Member-list logic shared by the public and admin routes.
import { MerkleTree, TREE_DEPTH, toHex } from '@zkgate/core';

const ZERO = '0x' + '0'.repeat(64);

export function pendingTree(db) {
  const leaves = db.pendingLeaves();
  const tree = new MerkleTree(leaves);
  return { leaves, root: toHex(tree.root), leafCount: leaves.length };
}

/** The leaf list behind the root that is live on-chain, if the server prepared it. */
export async function publishedList(db, chain) {
  const info = await chain.rootInfo();
  const snapshot = info.root ? db.getSnapshot(info.root) : null;
  return { info, snapshot };
}

export function diffAgainst(snapshot, db) {
  const published = new Set((snapshot?.leaves ?? []).filter((l) => l !== ZERO));
  let added = 0;
  let revoked = 0;
  for (const m of db.listMembers()) {
    if (m.status === 'active' && !published.has(m.leaf)) added++;
    if (m.status === 'revoked' && published.has(m.leaf)) revoked++;
  }
  return { added, revoked, published };
}

export const treeDepth = TREE_DEPTH;
export const ZERO_LEAF = ZERO;
