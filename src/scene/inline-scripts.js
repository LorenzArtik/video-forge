'use strict';

const fs = require('fs');
const path = require('path');

// Libraries shipped with Video Forge, usable in scenes as <script src="@vforge/NAME"></script>
const BUILTIN = {
  'three.js': () => path.join(path.dirname(require.resolve('three')), 'three.min.js'),
  'pitch3d.js': () => path.join(__dirname, '..', 'three', 'pitch3d.js')
};

/**
 * Inline local <script src> tags. Scenes are loaded with setContent()/srcdoc,
 * where file:// scripts are blocked, so their code has to travel in the HTML.
 */
function inlineScripts(html, projectDir) {
  return html.replace(
    /<script\s+src=["'](@vforge\/|\.\/)([^"']+)["']\s*>\s*<\/script>/g,
    (match, prefix, name) => {
      let file;
      if (prefix === '@vforge/') {
        if (!BUILTIN[name]) throw new Error(`Unknown built-in script: @vforge/${name}`);
        file = BUILTIN[name]();
      } else {
        file = path.resolve(projectDir, name);
        if (!fs.existsSync(file)) throw new Error(`Scene script not found: ./${name}`);
      }
      const code = fs.readFileSync(file, 'utf-8').replace(/<\/script/gi, '<\\/script');
      return `<script>${code}</script>`;
    }
  );
}

module.exports = { inlineScripts };
