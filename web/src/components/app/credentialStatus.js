export function credentialStatus(cred, nowMs = Date.now()) {
  if (cred.status === 'revoked') return { key: 'revoked', label: 'Revoked', tone: 'bad' };
  if (!cred.issued) return { key: 'awaiting', label: 'Awaiting issuer', tone: 'warn' };
  if (cred.issued.expiry * 1000 <= nowMs) return { key: 'expired', label: 'Expired', tone: 'bad' };
  if (cred.status === 'pending') return { key: 'pending', label: 'Not yet published', tone: 'azure' };
  return { key: 'active', label: 'Active', tone: 'ok' };
}

export function groupName(groups, id) {
  return groups?.find((g) => g.id === id)?.name ?? (id ? `Group ${id}` : '—');
}
