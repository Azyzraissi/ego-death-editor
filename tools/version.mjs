// Stamps the deployed commit into public/version.json, shown on the start screen.
import { execSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
let sha = process.env.WORKERS_CI_COMMIT_SHA;
try { sha ||= execSync('git rev-parse HEAD', { encoding: 'utf8' }).trim(); } catch { sha ||= ''; }
writeFileSync('public/version.json', JSON.stringify({ sha }));
console.log('version', sha.slice(0, 7));
