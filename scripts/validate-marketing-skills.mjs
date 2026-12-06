import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const selected = [
  'ads', 'ai-seo', 'analytics', 'conversion-tracking', 'cro',
  'marketing-loops', 'schema', 'seo-audit', 'site-architecture'
];
const required = [
  '.agents/product-marketing.md',
  '.agents/skills/ototr-growth-system/SKILL.md',
  'skills-lock.json'
];
const missing = [...required, ...selected.map((name) => `.agents/skills/${name}/SKILL.md`)]
  .filter((file) => !fs.existsSync(path.join(root, file)));
if (missing.length) {
  console.error(`Missing integration files:\n${missing.join('\n')}`);
  process.exit(1);
}
const context = fs.readFileSync(path.join(root, '.agents/product-marketing.md'), 'utf8');
const adapter = fs.readFileSync(path.join(root, '.agents/skills/ototr-growth-system/SKILL.md'), 'utf8');
for (const phrase of ['insan onayı', 'Search Console', 'Nilüfer', 'dönüşüm']) {
  if (!context.includes(phrase) && !adapter.includes(phrase)) {
    console.error(`Missing policy phrase: ${phrase}`);
    process.exit(1);
  }
}
const lock = JSON.parse(fs.readFileSync(path.join(root, 'skills-lock.json'), 'utf8'));
const locked = selected.filter((name) => !lock.skills?.[name]?.commit);
if (locked.length) {
  console.error(`Unpinned skills: ${locked.join(', ')}`);
  process.exit(1);
}
console.log(`Validated ${selected.length} pinned marketing skills and OTOTR guardrails.`);
