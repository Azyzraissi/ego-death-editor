// Stamps the deployed commit into public/version.json.
import { execSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
let sha; // builds started by hand give a branch name in the variable, so ask git first
try { sha = execSync('git rev-parse HEAD', { encoding: 'utf8' }).trim(); } catch { sha = process.env.WORKERS_CI_COMMIT_SHA ?? ''; }
writeFileSync('public/version.json', JSON.stringify({ sha }));
console.log('version', sha.slice(0, 7));
