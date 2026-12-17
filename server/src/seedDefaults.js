// Groups every installation starts with. Ids are stable: credentials embed them.
export const DEFAULT_GROUPS = [
  [1, 'incident-response', 'Incident Response'],
  [2, 'operations', 'Operations'],
  [3, 'facilities', 'Facilities'],
];

export function seedDefaults(db) {
  for (const [id, slug, name] of DEFAULT_GROUPS) db.ensureGroup(id, slug, name);
}
