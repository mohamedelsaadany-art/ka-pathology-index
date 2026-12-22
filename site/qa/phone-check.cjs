/**
 * Visual check of the phone site. Taps through every menu as a phone would,
 * saves pictures (pages, search, transition frames) and reports layout faults.
 *
 *   npm run build && npx vite preview --port 4173
 *   node qa/phone-check.cjs [output folder]      (needs Playwright + Chromium)
 *
 * Also run it against the dev server (QA_URL=http://127.0.0.1:5173/): React runs
 * effects twice there, which can break animations that work in the build.
 */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const BASE = process.env.QA_URL || 'http://localhost:4173/';
const OUT = path.resolve(process.argv[2] || 'qa/out');
fs.mkdirSync(OUT, { recursive: true });

const PAGES = {
  home: 'home',
  modules: 'modules',
  playlists: 'playlists',
  orientation: 'track/orientation',
  practical: 'track/practical',
  revisions: 'track/revisions',
  books: 'track/books-files',
  systemic: 'track/systemic-pathology',
  cns: 'module/systemic-pathology/mcq-chapters',
  voice: 'module/community-extras/voice-notes',
};
const problems = [];

/** Runs in the page: things a person would call a mistake. */
function findFaults() {
  const out = [];
  const label = (e) => `${e.className || e.tagName} "${(e.textContent || '').trim().slice(0, 34)}"`;
  if (document.documentElement.scrollWidth > document.documentElement.clientWidth) out.push('page scrolls sideways');
  for (const e of document.querySelectorAll('button, a, h1, h2, select')) {
    const r = e.getBoundingClientRect();
    if (!r.width || !e.checkVisibility()) continue;
    const scroller = e.closest('.module-strip, .search-filter-row');
    if (!scroller && (r.left < -1 || r.right > innerWidth + 1)) out.push(`off screen: ${label(e)}`);
    if (!e.matches('.ph-tile') && e.scrollWidth > e.clientWidth + 2 && e.clientWidth && getComputedStyle(e).display !== 'inline')
      out.push(`text spills out: ${label(e)}`);
    if (/BUTTON|SELECT/.test(e.tagName) && r.height < 32) out.push(`tap target ${Math.round(r.height)}px: ${label(e)}`);
  }
  // Text contrast against the nearest painted background
  const cv = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const rgb = (c) => {
    cv.clearRect(0, 0, 1, 1); cv.fillStyle = c; cv.fillRect(0, 0, 1, 1);
    return [...cv.getImageData(0, 0, 1, 1).data];
  };
  const lum = (c) => {
    const f = c.slice(0, 3).map((v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2];
  };
  for (const e of document.querySelectorAll('body *')) {
    if (![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) || !e.checkVisibility()) continue;
    if (e.closest('.thumb, option')) continue;
    let q = e, bg;
    while (q) {
      const glider = q.querySelector(':scope > .glider');
      bg = rgb(getComputedStyle(glider || q).backgroundColor);
      const under = getComputedStyle(q, '::before');
      if (bg[3] < 250 && under.content !== 'none' && under.position === 'absolute') bg = rgb(under.backgroundColor);
      if (bg[3] > 250) break;
      q = q.parentElement;
    }
    if (!q) continue;
    const a = lum(rgb(getComputedStyle(e).color)), b = lum(bg);
    const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    if (ratio < 4.5) out.push(`low contrast ${ratio.toFixed(1)}: ${label(e)}`);
  }
  return [...new Set(out)];
}

async function newPhone(browser, theme, width = 390) {
  const ctx = await browser.newContext({
    viewport: { width, height: 844 }, isMobile: true, hasTouch: true, ignoreHTTPSErrors: true,
  });
  await ctx.addInitScript((t) => { try { localStorage.setItem('ka_path_theme_v1', t); } catch { /* blank page */ } }, theme);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => problems.push(`[${theme}] script error: ${e.message}`));
  return page;
}
const note = (where, list) => list.forEach((f) => problems.push(`${where}: ${f}`));

async function pages(browser, theme, width) {
  const p = await newPhone(browser, theme, width);
  for (const [name, hash] of Object.entries(PAGES)) {
    await p.goto(BASE + '#' + hash);
    await p.waitForTimeout(700);
    note(`${name} ${theme} ${width}`, await p.evaluate(findFaults));
    if (width === 390) await p.screenshot({ path: `${OUT}/${theme}-${name}.png`, fullPage: name === 'home' });
  }
  // Open one of everything that expands
  await p.goto(BASE + '#' + PAGES.playlists);
  await p.waitForTimeout(400);
  await p.locator('.res-toggle').first().tap();
  await p.waitForTimeout(400);
  note(`playlist open ${theme} ${width}`, await p.evaluate(findFaults));
  if (width === 390) await p.screenshot({ path: `${OUT}/${theme}-playlist-open.png` });
  await p.locator('.search-trigger').tap();
  await p.waitForTimeout(450);
  if (width === 390) await p.screenshot({ path: `${OUT}/${theme}-search.png` });
  await p.keyboard.type('renal');
  await p.waitForTimeout(250);
  note(`search ${theme} ${width}`, await p.evaluate(findFaults));
  if (width === 390) await p.screenshot({ path: `${OUT}/${theme}-search-typed.png` });
  await p.context().close();
}

/** Back must return to the screen the student came from, as they left it. */
async function goingBack(browser) {
  const p = await newPhone(browser, 'light');
  const arrow = () => p.locator('.crumb-back').tap();
  const at = () => p.evaluate(() => [location.hash, Math.round(scrollY)]);
  const expect = async (what, hash, scroll) => {
    await p.waitForTimeout(700);
    const [h, y] = await at();
    if (h !== hash || Math.abs(y - scroll) > 3) problems.push(`back: ${what} gave ${h} at ${y}, wanted ${hash} at ${scroll}`);
  };
  await p.goto(BASE + '#home');
  await p.waitForTimeout(500);
  await p.evaluate(() => scrollTo({ top: 420, behavior: 'instant' }));
  await p.locator('.ph-topics button').first().tap();
  await p.waitForTimeout(700);
  await arrow();
  await expect('topic opened from Home', '#home', 420);

  // Home > Systemic > open a section, scroll > GIT, then all the way back
  await p.evaluate(() => scrollTo({ top: 60, behavior: 'instant' }));
  await p.locator('.ph-systemic-pathology').tap();
  await p.waitForTimeout(700);
  await p.locator('.acc-head').nth(2).tap();
  await p.waitForTimeout(400);
  await p.evaluate(() => scrollTo({ top: 300, behavior: 'instant' }));
  const opened = await p.locator('.acc-head[aria-expanded=true]').count();
  await p.evaluate(() => document.querySelector('.module-strip .chip:nth-child(3)').click());
  await p.waitForTimeout(700);
  await p.goBack(); // the phone's own back button
  await expect('chapter opened from Systemic', '#track/systemic-pathology', 300);
  if ((await p.locator('.acc-head[aria-expanded=true]').count()) !== opened) problems.push('back: opened section was closed again');
  await p.evaluate(() => document.querySelector('.crumb-back').click());
  await expect('Systemic opened from Home', '#home', 60);
  await p.goForward();
  await expect('forward', '#track/systemic-pathology', 300);

  // Home > Playlists tab > Practical tab
  await p.goto('about:blank');
  await p.goto(BASE + '#home');
  await p.waitForTimeout(400);
  await p.locator('.mobile-tab:nth-child(3)').tap();
  await p.waitForTimeout(500);
  await p.locator('.mobile-tab:nth-child(4)').tap();
  await p.waitForTimeout(500);
  await arrow();
  await expect('Practical after Playlists', '#playlists', 0);

  // Addresses shared before the Playlists tab had its own page still open it
  await p.goto('about:blank');
  await p.goto(BASE + '#module/orientation/playlists');
  await p.waitForTimeout(500);
  const old = await p.locator('.page-title').innerText();
  if (old !== 'Playlists') problems.push(`old playlists link opened ${old}`);

  // A shared link has nothing to go back to, so it goes up a level
  await p.context().close();
  const q = await newPhone(browser, 'light');
  await q.goto(BASE + '#module/systemic-pathology/git');
  await q.waitForTimeout(400);
  await q.locator('.crumb-back').tap();
  await q.waitForTimeout(600);
  const h = await q.evaluate(() => location.hash);
  if (h !== '#track/systemic-pathology') problems.push(`back: shared link gave ${h}`);
  await q.context().close();
}

/** The highlight must really travel, the chapter row must stay put, and the right tab must be lit. */
async function menus(browser) {
  const p = await newPhone(browser, 'light');
  const steps = [
    ['tab', 'home', '.mobile-tab:nth-child(4)', '.mobile-tab', 'Practical'],
    ['chapter', 'module/general-pathology/inflammation-repair', '.module-strip .chip:nth-child(3)', '.module-strip', 'Modules'],
    ['playlist kind', 'playlists', '.module-strip .chip:nth-child(3)', '.module-strip', 'Playlists'],
  ];
  for (const [name, hash, target, menu, tab] of steps) {
    await p.goto('about:blank');
    await p.goto(BASE + '#' + hash);
    await p.waitForTimeout(900);
    const rowY = () => p.evaluate(() => document.querySelector('.module-strip')?.getBoundingClientRect().top ?? null);
    const before = await rowY();
    const widths = await p.evaluate(async ([target, menu]) => {
      document.querySelector(target).click();
      const seen = [];
      const end = performance.now() + 700;
      while (performance.now() < end) {
        await new Promise(requestAnimationFrame);
        const g = document.querySelector(`${menu} .glider`);
        if (g) seen.push(g.offsetWidth);
      }
      return [Math.max(...seen), seen.at(-1)];
    }, [target, menu]);
    if (widths[0] < widths[1] * 1.2) problems.push(`${name}: highlight jumped instead of stretching (${widths})`);
    const after = await rowY();
    if (before !== null && Math.abs(before - after) > 1) problems.push(`${name}: chapter row moved ${before} to ${after}`);
    const lit = await p.locator('.mobile-tab.active').innerText();
    if (lit !== tab) problems.push(`${name}: ${lit} tab is lit, wanted ${tab}`);
  }
  await p.context().close();
}

/** On every frame of a page change the content must sit on the banner's edge, at its true size. */
async function bannerStaysAttached(browser) {
  const p = await newPhone(browser, 'light');
  for (const [name, hash, tab] of [
    ['home to modules', 'home', 2], ['modules to playlists', 'modules', 3], ['playlists to practical', 'playlists', 4],
    ['practical to revisions', 'track/practical', 5], ['revisions to home', 'track/revisions', 1],
  ]) {
    await p.goto('about:blank');
    await p.goto(BASE + '#' + hash);
    await p.waitForTimeout(900);
    const seen = await p.evaluate(async (tab) => {
      const look = () => {
        const head = document.querySelector('.page-head, .ph-hero');
        const next = head.nextElementSibling;
        const r = head.getBoundingClientRect();
        const scale = new DOMMatrix(getComputedStyle(head, '::before').transform).d;
        const clip = parseFloat(getComputedStyle(head).clipPath.match(/inset\(0px 0px ([\d.]+)px/)?.[1] ?? 0);
        const n = next.getBoundingClientRect();
        return { edge: r.top + r.height * scale - clip, top: n.top, squash: n.height / next.offsetHeight, animating: head.getAnimations({ subtree: true }).length };
      };
      document.querySelector(`.mobile-tab:nth-child(${tab})`).click();
      const frames = [];
      const end = performance.now() + 650;
      while (performance.now() < end) { await new Promise(requestAnimationFrame); frames.push(look()); }
      const rest = frames.at(-1).top - frames.at(-1).edge;
      return {
        drift: Math.max(...frames.map((f) => Math.abs(f.top - f.edge - rest))),
        squash: Math.min(...frames.map((f) => f.squash)),
        moved: frames[0].animating,
        frozen: Boolean(document.activeViewTransition),
      };
    }, tab);
    if (seen.drift > 2) problems.push(`${name}: content drifts ${seen.drift.toFixed(1)}px from the banner`);
    if (seen.squash < 0.99) problems.push(`${name}: content is squashed to ${seen.squash.toFixed(2)}`);
    if (!seen.moved) problems.push(`${name}: banner did not animate`);
  }
  await p.context().close();
}

/** Slows each transition down 10x in the browser and photographs evenly spaced moments. */
async function transitions(browser) {
  const p = await newPhone(browser, 'light');
  const cdp = await p.context().newCDPSession(p);
  await cdp.send('Animation.enable');
  const steps = [
    ['tab', '#home', '.mobile-tab:nth-child(2)'],
    ['tab-home', '#track/revisions', '.mobile-tab:nth-child(1)'],
    ['tab-back', '#track/practical', '.mobile-tab:nth-child(2)'],
    ['tile', '#home', '.ph-systemic-pathology'],
    ['chapter', '#track/systemic-pathology', '.module-strip .chip:nth-child(3)'],
    ['search', '#home', '.search-trigger'],
    ['theme', '#home', '.topbar-inner > .icon-btn:last-child'],
  ];
  for (const [name, from, target] of steps) {
    await cdp.send('Animation.setPlaybackRate', { playbackRate: 1 });
    await p.goto('about:blank');
    await p.goto(BASE + from);
    await p.waitForTimeout(700);
    await cdp.send('Animation.setPlaybackRate', { playbackRate: 0.08 });
    await p.locator(target).tap({ noWaitAfter: true });
    for (let i = 0; i < 7; i++) {
      await p.screenshot({ path: `${OUT}/move-${name}-${i}.png` });
      await p.waitForTimeout(420);
    }
  }
  // Someone tapping through tabs quickly must land on the last one tapped
  await cdp.send('Animation.setPlaybackRate', { playbackRate: 1 });
  await p.goto('about:blank');
  await p.goto(BASE + '#home');
  await p.waitForTimeout(600);
  for (const n of [2, 4, 3, 5]) {
    const b = await p.locator(`.mobile-tab:nth-child(${n})`).boundingBox();
    await p.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
    await p.waitForTimeout(110);
  }
  await p.waitForTimeout(800);
  const landed = await p.evaluate(() => [location.hash, document.querySelector('.page-title')?.textContent]);
  if (landed[0] !== '#track/revisions' || !/Revision/.test(landed[1])) problems.push(`quick taps landed on ${landed}`);

  // Two quick theme taps end where they started, and the page is usable afterwards
  const theme = () => p.evaluate(() => [document.documentElement.dataset.theme, document.documentElement.dataset.morph || '']);
  const before = (await theme())[0];
  const sun = await p.locator('.topbar-inner > .icon-btn:last-child').boundingBox();
  for (let i = 0; i < 2; i++) {
    await p.touchscreen.tap(sun.x + 20, sun.y + 20);
    await p.waitForTimeout(250);
  }
  await p.waitForTimeout(1200);
  const after = await theme();
  if (after[0] !== before || after[1]) problems.push(`theme after two taps: ${after}, started ${before}`);

  // Real-speed smoothness: longest gap between painted frames during each move
  await cdp.send('Animation.setPlaybackRate', { playbackRate: 1 });
  for (const [name, from, target] of steps) {
    await p.goto('about:blank');
    await p.goto(BASE + from);
    await p.waitForTimeout(700);
    await p.evaluate(() => {
      window.__gaps = []; let last = performance.now(); const end = last + 1000;
      const tick = (t) => { __gaps.push(t - last); last = t; if (t < end) requestAnimationFrame(tick); };
      requestAnimationFrame(tick);
    });
    await p.locator(target).tap({ noWaitAfter: true });
    await p.waitForTimeout(1000);
    const gaps = await p.evaluate(() => __gaps.slice(1).sort((a, b) => b - a));
    console.log(`smoothness ${name}: longest frame ${gaps[0].toFixed(0)}ms, over 34ms: ${gaps.filter((g) => g > 34).length}`);
  }
  await p.context().close();
}

(async () => {
  const browser = await chromium.launch();
  await Promise.all([
    pages(browser, 'light', 390), pages(browser, 'dark', 390),
    pages(browser, 'light', 320), pages(browser, 'light', 430), goingBack(browser), menus(browser), bannerStaysAttached(browser),
  ]);
  await transitions(browser);
  await browser.close();
  console.log(problems.length ? `${problems.length} problems:\n` + problems.join('\n') : 'No layout problems found.');
})();
