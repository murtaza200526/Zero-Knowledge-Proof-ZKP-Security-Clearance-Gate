// Creates server/.env from the example with a freshly generated JWT secret.
// Safe to re-run: an existing .env is never overwritten.
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const target = join(root, 'server', '.env');
if (existsSync(target)) {
  console.log('server/.env already exists; leaving it unchanged.');
} else {
  const example = readFileSync(join(root, 'server', '.env.example'), 'utf8');
  writeFileSync(target, example.replace(/^JWT_SECRET=.*$/m, `JWT_SECRET=${randomBytes(48).toString('base64url')}`));
  console.log('Created server/.env with a random JWT secret.');
}
