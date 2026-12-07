// Update the precache integrity manifest, or use --check to verify a release.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

const worker = new URL('./sw.js', import.meta.url);
const source = readFileSync(worker, 'utf8');
const hashes = createHash('sha256');
const updated = source.replace(/(  '(\.\.?\/[^']+)': )'[^']*',/g, (_, entry, path) => {
  const integrity = 'sha256-' + createHash('sha256').update(readFileSync(new URL(path, worker))).digest('base64');
  hashes.update(path + '\n' + integrity + '\n');
  return entry + "'" + integrity + "',";
});
const result = updated.replace(/const RELEASE = '[^']+';/, "const RELEASE = '" + hashes.digest('hex').slice(0, 20) + "';");
if (process.argv.includes('--check')) {
  if (result !== source) throw new Error('Outdated precache manifest. Run node tests/cache.mjs');
  console.log('Precache integrity manifest matches all assets');
} else writeFileSync(worker, result);
