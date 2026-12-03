// Before/after phone screenshots for a PR (run by the shared ci-cd workflow).
// For each page: photograph "before" (main, port 8081) and "after" (this PR, port 8082) on an iPhone,
// in light and dark, with animations off. Then compare them pixel by pixel:
//   - same          → nothing is posted (the images are deleted)
//   - changed       → both images are cropped to the band of the screen that changed (plus some context)
//   - new           → main didn't have the page: the "after" image is cut into screens (the first few are kept)
// Posted images are small JPEGs (2x phone, max ~1600 px tall each) so the PR comment loads fast; the
// full-size originals stay in the downloadable workflow artifact (shots-full/).
// Writes shots/changes.json for the "Post before/after" step.
//
// Usage: node scripts/screenshots.js "/ /about /settings"
const fs = require('fs');
const playwright = require('playwright');
const { devices } = playwright;
const { PNG } = require('pngjs');
const sharp = require('sharp');

const BEFORE = 'http://localhost:8081', AFTER = 'http://localhost:8082';
const { defaultBrowserType, ...PHONE } = devices['iPhone 15'];
PHONE.deviceScaleFactor = 2;  // 2x is sharp enough to read and a lot smaller than 3x
const CONTEXT = 120;          // CSS px of unchanged screen kept above and below the change
const MAX_PART = 1600;        // CSS px: no posted image is taller than this
const MAX_PARTS = 4;          // a brand-new page: at most this many screens are posted (the rest: open the preview)
const JPEG = { quality: 74, mozjpeg: true };
// Parts that differ on every run (version, random keys, the preview's own address) are covered with a
// grey box before the photo, so they never count as a change. Mark such elements with data-shot-mask.
const MASK = '[data-shot-mask]';   // the app marks such elements itself; whole line: lengths differ too
const slug = p => (p === '/' ? 'home' : p.slice(1).replace(/\//g, '-'));

async function shoot(browser, url, scheme, file) {
  const ctx = await browser.newContext({ ...PHONE, colorScheme: scheme, reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  const res = await page.goto(url, { waitUntil: 'networkidle' }).catch(() => null);
  if (!res || res.status() !== 200 || new URL(page.url()).pathname !== new URL(url).pathname) {
    await ctx.close();
    return false;            // page missing (or redirected away, e.g. to /setup): no photo
  }
  await page.evaluate(() => document.fonts && document.fonts.ready);
  await page.waitForTimeout(500);
  // Very long pages (a mockup with many screens) are cut at the image size limit (32767 px).
  const tall = await page.evaluate(() => document.documentElement.scrollHeight);
  const limit = Math.floor(32000 / PHONE.deviceScaleFactor);
  const clip = tall > limit ? { clip: { x: 0, y: 0, width: PHONE.viewport.width, height: limit } } : {};
  // maskColor is a mid grey on purpose: a script-only value, not a design token.
  await page.screenshot({ path: file, fullPage: true, ...clip, animations: 'disabled', caret: 'hide',
                         mask: [page.locator(MASK)], maskColor: '#9a9a9a' });
  await ctx.close();
  return true;
}

// Rows (in image pixels) where the two images really differ; null if they look the same.
// Safari draws text edges slightly differently from run to run, so single pixels can't decide.
// The screen is cut into small squares (TILE px): a square has changed when more than SOLID of its
// pixels differ (new text, colour, moved block), or when a whole row of squares is lightly touched
// (a border or line changed). Measured noise: at most ~10% of a square, ~8% of a row.
const TILE = 24, PIXEL = 40, SOLID = 0.2, LINE = 0.03, LINE_ROW = 0.4;
function changedBand(a, b) {
  const w = Math.max(a.width, b.width), h = Math.max(a.height, b.height);
  const px = (img, x, y, c) => (x < img.width && y < img.height ? img.data[(y * img.width + x) * 4 + c] : 255);
  const cols = Math.ceil(w / TILE), rows = Math.ceil(h / TILE);
  let top = -1, bottom = -1;
  for (let r = 0; r < rows; r++) {
    let lightly = 0, solid = false;
    for (let q = 0; q < cols; q++) {
      let n = 0, total = 0;
      for (let y = r * TILE; y < Math.min(h, (r + 1) * TILE); y++) {
        for (let x = q * TILE; x < Math.min(w, (q + 1) * TILE); x++) {
          total++;
          for (let c = 0; c < 3; c++) if (Math.abs(px(a, x, y, c) - px(b, x, y, c)) > PIXEL) { n++; break; }
        }
      }
      const f = n / total;
      if (f > SOLID) solid = true;
      if (f > LINE) lightly++;
    }
    if (solid || lightly / cols >= LINE_ROW) { if (top < 0) top = r * TILE; bottom = Math.min(h, (r + 1) * TILE) - 1; }
  }
  return top < 0 ? null : { top, bottom };
}

// Write rows [y, y+h) of a PNG as a small JPEG (shorter images keep what they have).
async function cutJpeg(png, y, h, out) {
  const meta = await sharp(png).metadata();
  if (y >= meta.height) return false;
  const hh = Math.max(1, Math.min(h, meta.height - y));
  await sharp(png).extract({ left: 0, top: y, width: meta.width, height: hh }).jpeg(JPEG).toFile(out);
  return true;
}

(async () => {
  const pages = (process.argv[2] || '/').trim().split(/\s+/);
  fs.mkdirSync('shots', { recursive: true });
  // Safari's engine by default (the owner uses an iPhone); SHOTS_BROWSER/SHOTS_EXE only for local testing.
  const engine = playwright[process.env.SHOTS_BROWSER || 'webkit'];
  const browser = await engine.launch(process.env.SHOTS_EXE ? { executablePath: process.env.SHOTS_EXE } : {});
  const scale = PHONE.deviceScaleFactor, screen = PHONE.viewport.height * scale;
  const results = [];
  fs.mkdirSync('shots-full', { recursive: true });
  for (const p of pages) {
    const s = slug(p), entry = { page: p, slug: s, themes: {} };
    for (const scheme of ['light', 'dark']) {
      const before = `shots-full/${s}-before-${scheme}.png`, after = `shots-full/${s}-after-${scheme}.png`;
      const hasAfter = await shoot(browser, AFTER + p, scheme, after);
      const hasBefore = await shoot(browser, BEFORE + p, scheme, before);
      let t = { status: 'same' };
      if (!hasAfter) t = { status: 'gone' };
      else if (!hasBefore) {
        // New page: cut into screens, keep the first few.
        const meta = await sharp(after).metadata();
        const part = MAX_PART * scale, total = Math.ceil(meta.height / part);
        const parts = Math.min(total, MAX_PARTS);
        for (let i = 0; i < parts; i++) await cutJpeg(after, i * part, part, `shots/${s}-after-${scheme}-${i}.jpg`);
        t = { status: 'new', parts, total };
      } else {
        const band = changedBand(PNG.sync.read(fs.readFileSync(before)), PNG.sync.read(fs.readFileSync(after)));
        if (band) {
          // Keep the changed band with some context, at least one phone screen tall, at most MAX_PART tall.
          const y = Math.max(0, band.top - CONTEXT * scale);
          const full = Math.max(band.bottom + CONTEXT * scale - y, screen);
          const h = Math.min(full, MAX_PART * scale);
          await cutJpeg(before, y, h, `shots/${s}-before-${scheme}.jpg`);
          await cutJpeg(after, y, h, `shots/${s}-after-${scheme}.jpg`);
          t = { status: 'changed', from: Math.round(y / scale), to: Math.round((y + h) / scale), cut: full > h };
        }
      }
      entry.themes[scheme] = t;
      if (t.status === 'same' || t.status === 'gone') { fs.rmSync(before, { force: true }); fs.rmSync(after, { force: true }); }
      console.log(`${p} ${scheme}: ${t.status}`);
    }
    const st = Object.values(entry.themes).map(t => t.status);
    entry.status = st.includes('changed') ? 'changed' : st.includes('new') ? 'new' : st.includes('gone') ? 'gone' : 'same';
    results.push(entry);
  }
  await browser.close();
  fs.writeFileSync('shots/changes.json', JSON.stringify(results, null, 2));
})().catch(e => { console.error(e); process.exit(1); });
