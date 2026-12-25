// Copies the user guide from docs/ so the app can open it at /guide, and fails when a help link points to a missing section.
// Runs before `npm run dev` and `npm run build`.
import fs from 'node:fs';

const from = '../docs/user-guide';
const to = 'public/guide'; // generated, not in git

const html = fs.readFileSync(`${from}/index.html`, 'utf8');
const sections = [...fs.readFileSync('lib/guide.ts', 'utf8').matchAll(/'\/[^']*': '([^']+)'/g)].map((m) => m[1]);
const missing = [...new Set(sections)].filter((id) => !html.includes(`id="${id}"`));

if (!sections.length || missing.length) {
  console.error(`lib/guide.ts points to sections that are not in the user guide: ${missing.join(', ') || 'none found'}`);
  process.exit(1);
}

fs.rmSync(to, { recursive: true, force: true });
fs.cpSync(from, to, { recursive: true });

// /guide opens without signing in, so it must not show the demo accounts and their password.
const inApp = html.replace(/<!-- demo accounts.*?<!-- end of demo accounts -->/s, '');
if (inApp.includes('@erp.test')) {
  fs.rmSync(to, { recursive: true });
  console.error('The user guide shows demo accounts outside the marked part.');
  process.exit(1);
}
fs.writeFileSync(`${to}/index.html`, inApp);
