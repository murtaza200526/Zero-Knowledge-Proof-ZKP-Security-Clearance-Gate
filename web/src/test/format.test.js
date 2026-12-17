import { describe, expect, it } from 'vitest';
import { formatDuration, formatRemaining, shortAddress, claimLabel } from '../lib/format.js';

describe('format helpers', () => {
  it('formats durations and remaining time', () => {
    expect(formatDuration(1800)).toBe('30 minutes');
    expect(formatDuration(7200)).toBe('2 hours');
    expect(formatRemaining(100, 200_000)).toBe('Expired');
    expect(formatRemaining(1000 + 600, 1000 * 1000)).toBe('10 min left');
  });
  it('shortens addresses and labels claims', () => {
    expect(shortAddress('0x1234567890abcdef1234567890abcdef12345678')).toBe('0x1234…5678');
    expect(claimLabel({ route: 'clearance', gate: { minLevel: 3 } })).toBe('level ≥ 3');
    expect(claimLabel({ route: 'membership', gate: { groupId: 1 }, groups: [{ id: 1, slug: 'incident-response' }] })).toBe('in incident-response');
  });
});
