import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const load = (l: string) => JSON.parse(readFileSync(new URL(`../messages/${l}.json`, import.meta.url), 'utf8'));
const fr = load('fr');
const en = load('en');

function keys(obj: unknown, prefix = ''): string[] {
  if (obj && typeof obj === 'object') {
    return Object.entries(obj as Record<string, unknown>).flatMap(([k, v]) => keys(v, prefix ? `${prefix}.${k}` : k));
  }
  return [prefix];
}

function leaves(obj: unknown, prefix = ''): Record<string, string> {
  if (obj && typeof obj === 'object') {
    return Object.assign({}, ...Object.entries(obj as Record<string, unknown>).map(([k, v]) => leaves(v, prefix ? `${prefix}.${k}` : k)));
  }
  return { [prefix]: String(obj) };
}

test('fr.json et en.json ont exactement les mêmes clés', () => {
  const a = new Set(keys(fr));
  const b = new Set(keys(en));
  const missingInEn = [...a].filter((k) => !b.has(k));
  const missingInFr = [...b].filter((k) => !a.has(k));
  assert.deepEqual(missingInEn, [], `clés absentes de en.json : ${missingInEn.join(', ')}`);
  assert.deepEqual(missingInFr, [], `clés absentes de fr.json : ${missingInFr.join(', ')}`);
});

test('aucune valeur vide', () => {
  for (const [name, dict] of [['fr', fr], ['en', en]] as const) {
    for (const [k, v] of Object.entries(leaves(dict))) assert.ok(v.trim().length > 0, `${name}:${k} est vide`);
  }
});

test('les variables {placeholders} sont identiques dans les deux langues', () => {
  const a = leaves(fr);
  const b = leaves(en);
  const vars = (s: string) => [...s.matchAll(/\{(\w+)[,}]/g)].map((m) => m[1]).sort().join(',');
  for (const k of Object.keys(a)) {
    if (b[k] !== undefined) assert.equal(vars(a[k]), vars(b[k]), `variables différentes pour ${k}`);
  }
});

test('les balises riches (<terms>, <privacy>) sont présentes dans les deux langues', () => {
  const a = leaves(fr);
  const b = leaves(en);
  const tags = (s: string) => [...s.matchAll(/<(\w+)>/g)].map((m) => m[1]).sort().join(',');
  for (const k of Object.keys(a)) assert.equal(tags(a[k]), tags(b[k]), `balises différentes pour ${k}`);
});

test('toutes les clés de t("...") utilisées dans le code existent dans fr.json', () => {
  const have = new Set(keys(fr));
  const root = new URL('../src/', import.meta.url).pathname;
  const files: string[] = [];
  (function walk(dir: string) {
    for (const e of readdirSync(dir)) {
      const p = join(dir, e);
      statSync(p).isDirectory() ? walk(p) : /\.(ts|tsx)$/.test(e) && files.push(p);
    }
  })(root);
  // Vérification volontairement prudente : seules les clés littérales de la forme t('a.b.c') sont contrôlées,
  // et uniquement lorsque le fichier n'utilise pas de namespace (useTranslations('ns')).
  const missing: string[] = [];
  for (const f of files) {
    const src = readFileSync(f, 'utf8');
    if (/useTranslations\(\s*['"`]/.test(src) || /getTranslations\(\s*[{'"`]/.test(src)) continue;
    for (const m of src.matchAll(/\bt\(\s*'([a-zA-Z0-9_.]+)'/g)) if (!have.has(m[1])) missing.push(`${f}: ${m[1]}`);
  }
  assert.deepEqual(missing, []);
});
