// Sample content behind the gate. It is fictional demonstration material.
const day = 86_400_000;
const base = Date.UTC(2026, 11, 14, 9, 0, 0);

export const ARCHIVE_DOCUMENTS = [
  {
    id: 'ops-2026-118',
    reference: 'OPS-2026-118',
    title: 'Incident review: credential-stuffing wave',
    summary: 'Timeline, affected services and the rate-limit changes made after a credential-stuffing campaign against the staff portal.',
    classification: 'restricted',
    updatedAt: base - 2 * day,
  },
  {
    id: 'ops-2026-121',
    reference: 'OPS-2026-121',
    title: 'Network segmentation plan, phase 2',
    summary: 'Proposed VLAN boundaries for laboratory systems and the firewall rules that enforce them.',
    classification: 'restricted',
    updatedAt: base - 5 * day,
  },
  {
    id: 'ops-2026-097',
    reference: 'OPS-2026-097',
    title: 'On-call handbook',
    summary: 'Escalation paths, severity definitions and the checklist used during the first hour of a security incident.',
    classification: 'internal',
    updatedAt: base - 12 * day,
  },
  {
    id: 'ops-2026-130',
    reference: 'OPS-2026-130',
    title: 'Quarterly access review',
    summary: 'Summary of the access review: stale accounts removed, privileged roles re-approved and open follow-ups.',
    classification: 'internal',
    updatedAt: base - day,
  },
];
