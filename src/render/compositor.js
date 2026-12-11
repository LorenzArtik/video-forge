'use strict';

/**
 * Compositor: draws overlay elements on top of scene screenshots.
 * Cursor, click effects, highlights, and subtitles.
 *
 * Uses Puppeteer page overlay rather than node-canvas to avoid native deps.
 * We inject an overlay div on the page and render everything as HTML/CSS.
 */

const CURSOR_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24">
  <path d="M5.5 3.21V20.8c0 .45.54.67.85.35l4.86-4.86a.5.5 0 0 1 .35-.15h6.87a.5.5 0 0 0 .35-.85L6.35 2.86a.5.5 0 0 0-.85.35z" fill="#fff" stroke="#000" stroke-width="1.5"/>
</svg>`;

/**
 * Inject the overlay layer into a Puppeteer page, plus `window.__vfFrame`, the
 * single per-frame entry point (DOM animation updates + overlay + scene clock).
 *
 * subtitleStyle options: fontSize, position (top|center|bottom), bottom (px),
 * maxWidth (px or %), background, color, dimColor, fontFamily, fontWeight,
 * radius, padding, highlight (true = word-by-word highlight).
 */
async function injectOverlay(page, options = {}) {
  const { subtitleStyle = {} } = options;
  const st = {
    fontSize: subtitleStyle.fontSize || 24,
    position: subtitleStyle.position || 'bottom',
    bottom: subtitleStyle.bottom ?? 40,
    maxWidth: subtitleStyle.maxWidth || '80%',
    background: subtitleStyle.background || 'rgba(0,0,0,0.7)',
    color: subtitleStyle.color || '#fff',
    dimColor: subtitleStyle.dimColor || 'rgba(255,255,255,0.5)',
    fontFamily: subtitleStyle.fontFamily || "'Inter',sans-serif",
    fontWeight: subtitleStyle.fontWeight || 500,
    radius: subtitleStyle.radius ?? 8,
    padding: subtitleStyle.padding || '8px 20px',
    highlight: subtitleStyle.style !== 'sentence'
  };
  if (typeof st.maxWidth === 'number') st.maxWidth = st.maxWidth + 'px';

  await page.evaluate((cursorSvg, st) => {
    const positionCSS = st.position === 'top' ? 'top: 40px;' :
      st.position === 'center' ? 'top: 50%; transform: translate(-50%,-50%);' :
      `bottom: ${st.bottom}px;`;

    const cursor = document.createElement('div');
    cursor.id = 'vf-cursor';
    cursor.innerHTML = cursorSvg;
    cursor.style.cssText = 'position:fixed;top:-100px;left:-100px;z-index:99999;pointer-events:none;transition:none;';
    document.body.appendChild(cursor);

    const ripple = document.createElement('div');
    ripple.id = 'vf-click-fx';
    ripple.style.cssText = 'position:fixed;width:0;height:0;border-radius:50%;background:rgba(0,120,212,0.3);z-index:99998;pointer-events:none;display:none;';
    document.body.appendChild(ripple);

    const hlContainer = document.createElement('div');
    hlContainer.id = 'vf-highlights';
    hlContainer.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;z-index:99997;pointer-events:none;';
    document.body.appendChild(hlContainer);

    const subBar = document.createElement('div');
    subBar.id = 'vf-subtitles';
    subBar.style.cssText = `position:fixed;${positionCSS}left:50%;${st.position === 'center' ? '' : 'transform:translateX(-50%);'}z-index:99996;
      padding:${st.padding};border-radius:${st.radius}px;background:${st.background};color:${st.color};
      font-size:${st.fontSize}px;font-family:${st.fontFamily};font-weight:${st.fontWeight};text-align:center;
      max-width:${st.maxWidth};width:max-content;line-height:1.38;display:none;letter-spacing:-0.005em;`;
    document.body.appendChild(subBar);

    const style = document.createElement('style');
    style.textContent = `
      .vf-sub-word { color: ${st.highlight ? st.dimColor : st.color}; }
      .vf-sub-word.spoken { color: ${st.color}; }
    `;
    document.head.appendChild(style);

    let lastSubKey = null;

    window.__vfFrame = function (s, sub, t) {
      // 1. Declarative DOM animation updates
      for (const update of (s.domUpdates || [])) {
        const el = document.querySelector(update.selector);
        if (!el) continue;
        if (update.styles) for (const [prop, val] of Object.entries(update.styles)) el.style[prop] = val;
        if (update.innerHTML !== undefined) el.innerHTML = update.innerHTML;
      }

      // 2. Cursor
      if (s.cursorVisible) {
        cursor.style.left = (s.cursorX - 4) + 'px';
        cursor.style.top = (s.cursorY - 1) + 'px';
        cursor.style.display = 'block';
      } else {
        cursor.style.display = 'none';
      }

      // 3. Click effect
      if (s.clickFx) {
        const size = 30 * s.clickFx.progress;
        ripple.style.display = 'block';
        ripple.style.left = (s.clickFx.x - size / 2) + 'px';
        ripple.style.top = (s.clickFx.y - size / 2) + 'px';
        ripple.style.width = size + 'px';
        ripple.style.height = size + 'px';
        ripple.style.opacity = String(1 - s.clickFx.progress);
      } else {
        ripple.style.display = 'none';
      }

      // 4. Highlights
      hlContainer.innerHTML = '';
      for (const hl of (s.highlights || [])) {
        const div = document.createElement('div');
        div.style.cssText = `position:absolute;left:${hl.x}px;top:${hl.y}px;width:${hl.w}px;height:${hl.h}px;
          border:2px solid rgba(0,120,212,${hl.alpha});border-radius:4px;
          box-shadow:0 0 8px rgba(0,120,212,${hl.alpha * 0.5});`;
        hlContainer.appendChild(div);
      }

      // 5. Subtitles
      if (sub) {
        const key = sub.startMs + ':' + sub.words.length;
        if (key !== lastSubKey) {
          lastSubKey = key;
          subBar.innerHTML = sub.words.map(w => `<span class="vf-sub-word">${w.word}</span>`).join(' ');
        }
        subBar.style.display = 'block';
        const spans = subBar.children;
        for (let i = 0; i < spans.length; i++) spans[i].classList.toggle('spoken', i <= sub.activeWordIndex);
      } else {
        subBar.style.display = 'none';
        lastSubKey = null;
      }

      // 6. Scene clock: deterministic time for 3D / scripted scenes
      if (typeof window.vfRender === 'function') {
        return window.vfRender(t, window.__vfCtx || {});
      }
      return null;
    };
  }, CURSOR_SVG, st);
}

/**
 * Update the overlay elements for a specific frame.
 */
async function updateOverlay(page, state, subtitleData, timeMs = 0) {
  await page.evaluate((s, sub, t) => window.__vfFrame(s, sub, t), state, subtitleData, timeMs);
}

/**
 * Hide all overlay elements (for clean scene screenshots).
 */
async function hideOverlay(page) {
  await page.evaluate(() => {
    ['vf-cursor', 'vf-click-fx', 'vf-highlights', 'vf-subtitles'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.style.display = 'none';
    });
  });
}

module.exports = { injectOverlay, updateOverlay, hideOverlay, CURSOR_SVG };
