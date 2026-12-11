'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

/**
 * Scene libraries: JavaScript injected (inline) into every scene page before
 * the scene HTML runs. Declared in project.vforge.json:
 *
 *   "settings": { "libraries": ["three", "./lib/lesson-kit.js"] }
 *
 * Built-in names:
 *   - "three"  -> three.js (from node_modules), exposed as window.THREE
 *
 * Any other entry is a path relative to the project directory (.js files are
 * injected as <script>, .css files as <style>).
 */

const BUILTIN = {
  three() {
    const src = fs.readFileSync(path.join(path.dirname(require.resolve('three')), 'three.cjs'), 'utf-8');
    // three.cjs is a CommonJS bundle: wrap it so it exposes window.THREE
    return `(function(){var exports={};var module={exports:exports};\n${src}\n;window.THREE=module.exports;})();`;
  }
};

const cache = new Map();

function loadLibrary(entry, projectDir) {
  const key = `${projectDir}::${entry}`;
  if (BUILTIN[entry]) {
    if (!cache.has(key)) cache.set(key, { name: entry, type: 'js', code: BUILTIN[entry]() });
    return cache.get(key);
  }
  const abs = path.resolve(projectDir || process.cwd(), entry);
  if (!fs.existsSync(abs)) throw new Error(`Library not found: ${entry} (${abs})`);
  const type = abs.endsWith('.css') ? 'css' : 'js';
  // Project files are re-read every time so edits are picked up
  return { name: entry, type, code: fs.readFileSync(abs, 'utf-8') };
}

/**
 * Resolve the libraries declared by a project (and optionally a scene).
 * @returns {Array<{name, type, code}>}
 */
function resolveLibraries(project, scene) {
  const entries = [
    ...(project.settings?.libraries || []),
    ...(scene?.libraries || [])
  ];
  return [...new Set(entries)].map(e => loadLibrary(e, project._dir));
}

/** Build <script>/<style> tags for inline injection. */
function libraryTags(libs) {
  return libs.map(lib => {
    if (lib.type === 'css') return `<style data-vf-lib="${lib.name}">\n${lib.code}\n</style>`;
    const safe = lib.code.replace(/<\/script/gi, '<\\/script');
    return `<script data-vf-lib="${lib.name}">\n${safe}\n</script>`;
  }).join('\n');
}

function librariesHash(libs) {
  const h = crypto.createHash('sha1');
  for (const lib of libs) h.update(lib.name).update(lib.code);
  return h.digest('hex');
}

module.exports = { resolveLibraries, libraryTags, librariesHash, loadLibrary };
