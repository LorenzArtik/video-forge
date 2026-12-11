'use strict';

const puppeteer = require('puppeteer');
const path = require('path');
const fs = require('fs');
const { googleFontsLink } = require('../util/fonts');
const { libraryTags } = require('./libraries');

const LAUNCH_ARGS = [
  '--no-sandbox',
  '--disable-setuid-sandbox',
  '--disable-dev-shm-usage',
  '--disable-gpu',
  // WebGL through SwiftShader (CPU) so 3D scenes render in headless mode
  '--enable-unsafe-swiftshader',
  '--ignore-gpu-blocklist',
  '--font-render-hinting=none',
  '--disable-background-timer-throttling',
  '--disable-renderer-backgrounding',
  '--disable-backgrounding-occluded-windows'
];

let browserInstance = null;

/** Launch a fresh, independent browser (one per render worker). */
async function launchBrowser() {
  return puppeteer.launch({ headless: 'new', args: LAUNCH_ARGS });
}

/** Shared browser (legacy single-instance API). */
async function getBrowser() {
  if (!browserInstance) browserInstance = await launchBrowser();
  return browserInstance;
}

async function closeBrowser() {
  if (browserInstance) {
    await browserInstance.close();
    browserInstance = null;
  }
}

/**
 * Build the full HTML document for a scene.
 */
function buildSceneDocument(sceneHtml, options = {}) {
  const {
    width = 1920,
    height = 1080,
    fonts = ['Inter'],
    projectDir,
    libraries = [],
    renderMode = true
  } = options;

  // Resolve local asset references to file:// paths
  let html = sceneHtml;
  if (projectDir) {
    html = html.replace(/(src|href)=["']\.\/([^"']+)["']/g, (match, attr, relPath) => {
      const absPath = path.resolve(projectDir, relPath);
      if (fs.existsSync(absPath)) return `${attr}="file://${absPath}"`;
      return match;
    });
  }

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=${width}, height=${height}">
${fonts.length ? googleFontsLink(fonts) : ''}
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  html, body { width: ${width}px; height: ${height}px; overflow: hidden; background: #fff; }
  body { font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; }
</style>
<script>window.__VF_RENDER_MODE = ${renderMode ? 'true' : 'false'}; window.__VF_SIZE = { width: ${width}, height: ${height} };</script>
${libraryTags(libraries)}
</head>
<body>
${html}
</body>
</html>`;
}

/**
 * Create a Puppeteer page sized to the project resolution and load the scene.
 * Pass `browser` to use a specific browser instance (parallel workers).
 */
async function createScenePage(sceneHtml, options = {}) {
  const { width = 1920, height = 1080 } = options;
  const browser = options.browser || await getBrowser();
  const page = await browser.newPage();

  page.on('pageerror', err => console.warn(`[vforge:scene] page error: ${err.message}`));
  page.on('console', msg => {
    if (msg.type() === 'error' || msg.type() === 'warning') {
      const text = msg.text();
      if (!/GPU stall|swiftshader|WebGL/i.test(text)) console.warn(`[vforge:scene] ${msg.type()}: ${text}`);
    }
  });

  await page.setViewport({ width, height, deviceScaleFactor: 1 });
  const fullHtml = buildSceneDocument(sceneHtml, options);
  await page.setContent(fullHtml, { waitUntil: 'networkidle0', timeout: 60000 });

  // Wait for fonts, then for an optional scene-defined readiness promise
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => (window.vfReady ? Promise.resolve(window.vfReady).then(() => true) : true));

  return page;
}

/**
 * Take a screenshot of the current page state. Returns an image Buffer.
 */
async function screenshotPage(page, options = {}) {
  const { format = 'png', quality = 92, cdp } = options;
  if (cdp) {
    const params = { format, fromSurface: true, optimizeForSpeed: true, captureBeyondViewport: false };
    if (format === 'jpeg') params.quality = quality;
    const { data } = await cdp.send('Page.captureScreenshot', params);
    return Buffer.from(data, 'base64');
  }
  return page.screenshot({ type: format, omitBackground: false, optimizeForSpeed: true, ...(format === 'jpeg' ? { quality } : {}) });
}

/**
 * Apply DOM updates from AnimationAPI state to the page.
 */
async function applyDomUpdates(page, domUpdates) {
  if (!domUpdates || domUpdates.length === 0) return;

  await page.evaluate((updates) => {
    for (const update of updates) {
      const el = document.querySelector(update.selector);
      if (!el) continue;
      if (update.styles) {
        for (const [prop, val] of Object.entries(update.styles)) {
          el.style[prop] = val;
        }
      }
      if (update.innerHTML !== undefined) {
        el.innerHTML = update.innerHTML;
      }
    }
  }, domUpdates);
}

module.exports = {
  getBrowser, closeBrowser, launchBrowser, createScenePage, buildSceneDocument,
  screenshotPage, applyDomUpdates, LAUNCH_ARGS
};
