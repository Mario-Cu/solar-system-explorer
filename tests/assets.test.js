import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';

const root = new URL('../', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');
const modules = readdirSync(new URL('js/', root)).map((name) => `js/${name}`);

test('every texture in the code exists, and every texture file is used', () => {
  const used = [...read('js/sceneVisuals.js').matchAll(/\$\{TEX\}([\w.]+)/g)].map((m) => m[1]);
  const files = readdirSync(new URL('assets/textures/', root));
  assert.deepEqual([...new Set(used)].sort(), files.sort());
});

test('nothing is loaded from the server root, so it also works in a subfolder', () => {
  for (const path of ['index.html', 'styles.css', ...modules]) {
    assert.doesNotMatch(read(path), /["'`(]\/(assets|js)\//, path);
  }
});

test('every element the code looks up by id is in the page', () => {
  const html = read('index.html');
  for (const path of modules) {
    for (const [, id] of read(path).matchAll(/getElementById\('([\w-]+)'\)/g)) {
      if (id === 'planet-cards-overlay') continue; // created by planetCards.js
      assert.match(html, new RegExp(`id="${id}"`), `${path}: ${id}`);
    }
  }
});

test('every relative import exists', () => {
  for (const path of modules) {
    for (const [, target] of read(path).matchAll(/from '(\.\/[\w.]+)'/g)) {
      assert.ok(existsSync(new URL(target, new URL(path, root))), `${path}: ${target}`);
    }
  }
});
