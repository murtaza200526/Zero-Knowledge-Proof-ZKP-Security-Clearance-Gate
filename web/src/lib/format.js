/** 0x1234…cdef. Accepts hex strings or bigints. */
export function shortHex(value, head = 4, tail = 4) {
  if (value === undefined || value === null || value === '') return '';
  const hex = typeof value === 'string' && value.startsWith('0x') ? value : '0x' + BigInt(value).toString(16).padStart(64, '0');
  if (hex.length <= 2 + head + tail) return hex;
  return `${hex.slice(0, 2 + head)}…${hex.slice(-tail)}`;
}

const dateFmt = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const dateTimeFmt = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
});
const timeFmt = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' });

/** Unix seconds -> "3 Nov 2027". */
export function formatDate(unixSeconds) {
  if (!unixSeconds) return '—';
  return dateFmt.format(new Date(unixSeconds * 1000));
}

/** Milliseconds or ISO -> "Today, 18:04" / "3 Nov, 18:04". */
export function formatWhen(value) {
  if (!value) return '—';
  const d = new Date(value);
  const now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  const yesterday = new Date(now.getTime() - 86_400_000).toDateString() === d.toDateString();
  if (sameDay) return `Today, ${timeFmt.format(d)}`;
  if (yesterday) return `Yesterday, ${timeFmt.format(d)}`;
  return dateTimeFmt.format(d);
}

/** Seconds -> "30 minutes" / "2 hours". */
export function formatDuration(seconds) {
  if (!seconds && seconds !== 0) return '—';
  if (seconds < 90) return `${seconds} seconds`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 90) return `${minutes} minutes`;
  const hours = Math.round(minutes / 60);
  return `${hours} hour${hours === 1 ? '' : 's'}`;
}

/** Remaining time until unix seconds -> "24 min left". */
export function formatRemaining(unixSeconds, nowMs = Date.now()) {
  const left = unixSeconds - Math.floor(nowMs / 1000);
  if (left <= 0) return 'Expired';
  if (left < 60) return `${left}s left`;
  if (left < 3600) return `${Math.ceil(left / 60)} min left`;
  return `${Math.floor(left / 3600)} h ${Math.round((left % 3600) / 60)} min left`;
}

export function shortAddress(address) {
  if (!address) return '';
  return `${address.slice(0, 6)}…${address.slice(-4)}`;
}

export function claimLabel({ route, gate, groups }) {
  if (route === 'clearance') return `level ≥ ${gate?.minLevel ?? '?'}`;
  const group = groups?.find((g) => g.id === gate?.groupId);
  return `in ${group?.slug ?? `group-${gate?.groupId ?? '?'}`}`;
}
