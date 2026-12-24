// The compiled contracts. On a fresh clone they are not there yet, so the first test to ask compiles them.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const FILE = new URL('../contracts/test/art.json', import.meta.url);
const COMPILE = fileURLToPath(new URL('../contracts/test/compile.mjs', import.meta.url));

/** Two test files may both compile. Each puts a whole file in place, and data/abi is left alone. */
export function artifacts() {
  if (!fs.existsSync(FILE)) execFileSync(process.execPath, [COMPILE, '--art-only'], { stdio: 'pipe' });
  return JSON.parse(fs.readFileSync(FILE, 'utf8'));
}
