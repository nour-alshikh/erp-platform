// Fails when a text on screen has no Arabic translation, or a translation is no longer used.
// Run with: npm run i18n:check
import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';

const files = ['app', 'components', 'lib', 'providers'].flatMap((dir) =>
  fs.readdirSync(dir, { recursive: true }).map((name) => path.join(dir, name)).filter((name) => /\.tsx?$/.test(name)));

const used = new Map(); // text => first place it is used
const placeholders = (text) => (text.match(/\{\w+\}/g) ?? []).sort().join();

for (const file of files) {
  const source = ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true);
  const add = (node) => {
    if (!used.has(node.text)) used.set(node.text, `${file}:${source.getLineAndCharacterOfPosition(node.pos).line + 1}`);
  };
  /** t('Text') and msg('Text'), also with a condition inside. */
  const collect = (node) => {
    if (ts.isStringLiteralLike(node)) add(node);
    else if (ts.isConditionalExpression(node)) { collect(node.whenTrue); collect(node.whenFalse); }
  };
  const visit = (node) => {
    if (ts.isCallExpression(node) && ['t', 'msg'].includes(node.expression.getText(source)) && node.arguments[0]) collect(node.arguments[0]);
    // Every value in the list of API words.
    if (file.endsWith('terms.ts') && ts.isPropertyAssignment(node) && ts.isStringLiteral(node.initializer)) add(node.initializer);
    ts.forEachChild(node, visit);
  };
  visit(source);
}

const arabic = JSON.parse(fs.readFileSync('lib/i18n/ar.json', 'utf8'));
const missing = [...used].filter(([text]) => !arabic[text]);
const unused = Object.keys(arabic).filter((text) => !used.has(text));
const broken = Object.entries(arabic).filter(([text, translation]) => placeholders(text) !== placeholders(translation));

if (process.argv.includes('--list')) console.log(JSON.stringify(missing.map(([text]) => text), null, 1));
else {
  missing.forEach(([text, place]) => console.error(`No Arabic for ${JSON.stringify(text)} (${place})`));
  unused.forEach((text) => console.error(`No longer used: ${JSON.stringify(text)}`));
  broken.forEach(([text]) => console.error(`Different {placeholders} in the translation of ${JSON.stringify(text)}`));
  console.log(`${used.size} texts, ${missing.length} without Arabic, ${unused.length} unused, ${broken.length} with wrong placeholders`);
  process.exit(missing.length + unused.length + broken.length ? 1 : 0);
}
