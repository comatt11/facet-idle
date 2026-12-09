/**
 * Generates every native store asset from the WP7 SVG art:
 *   - iOS AppIcon (1024, opaque) and Splash (2732 square, x3)
 *   - Android legacy + round launcher icons, adaptive foreground layer, splash drawables
 *   - Play Store hi-res icon (512) and feature graphic (1024x500) in docs/store/assets
 *   - PWA icons (public/icons/*.svg) so the web build matches the store icon
 *
 * Run: npm run assets:native   (needs Chromium: Playwright's, or CHROME_PATH)
 * Outputs are committed; rerun only when the art changes.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { VNode } from 'preact';
import { chromium } from 'playwright';
import { Gem } from '../src/ui/art/Gem';
import { Pack } from '../src/ui/art/Pack';

const ROOT = join(import.meta.dirname, '..');

/** Brand palette. BG matches --bg in src/ui/styles/tokens.css. */
const BG = '#0b0a12';
const BG_GLOW = '#3a1a5e';
const GEM_COLORS = ['#8f3dff', '#f0a8ff'] as const;

// --- SVG markup from the real Preact art components -------------------------------------

// jsdom ships no types; describe the one constructor used (string specifier skips resolution).
const JSDOM_MODULE: string = 'jsdom';
const { JSDOM } = (await import(JSDOM_MODULE)) as unknown as {
  JSDOM: new (html: string) => { window: Window & typeof globalThis };
};
const dom = new JSDOM('<!doctype html><html><body></body></html>');
const g = globalThis as unknown as Record<string, unknown>;
g.window = dom.window;
g.document = dom.window.document;
const { render, h } = await import('preact');

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function markup(node: VNode<any>): string {
  const host = dom.window.document.createElement('div');
  render(node, host);
  return host.innerHTML;
}

/** Inner content of an <svg> (children only), so it can be nested with a transform. */
function inner(svg: string): string {
  return svg.replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '');
}

const gemInner = inner(markup(h(Gem, { cut: 'cushion', colors: GEM_COLORS, rarity: 'mythic' })));
const packSvg = markup(h(Pack, { tier: 'relic' }));
const packInner = inner(packSvg);

const SPARK = 'M0,-6 L1.4,-1.4 L6,0 L1.4,1.4 L0,6 L-1.4,1.4 L-6,0 L-1.4,-1.4 Z';

/** Square art on a 100x100 box. `gemScale` is the gem's share of the box. */
function iconSvg(opts: { background: boolean; gemScale: number; glow?: boolean }): string {
  const s = opts.gemScale;
  const off = (100 - 100 * s) / 2;
  const bg = opts.background
    ? `<defs><radialGradient id="bg" cx="0.5" cy="0.42" r="0.7">
         <stop offset="0" stop-color="${BG_GLOW}"/><stop offset="0.65" stop-color="#160f24"/>
         <stop offset="1" stop-color="${BG}"/></radialGradient></defs>
       <rect width="100" height="100" fill="url(#bg)"/>`
    : '';
  const glow =
    opts.glow === false
      ? ''
      : `<ellipse cx="50" cy="${(50 + 44 * s).toFixed(1)}" rx="${(34 * s).toFixed(1)}" ry="${(6 * s).toFixed(1)}" fill="#000" fill-opacity="0.35"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">${bg}${glow}
    <g transform="translate(${off.toFixed(2)} ${off.toFixed(2)}) scale(${s})">${gemInner}</g>
    <g fill="#fff">
      <path d="${SPARK}" transform="translate(${(off + 96 * s).toFixed(1)} ${(off + 8 * s).toFixed(1)}) scale(${(0.9 * s).toFixed(2)})"/>
      <path d="${SPARK}" transform="translate(${(off + 4 * s).toFixed(1)} ${(off + 92 * s).toFixed(1)}) scale(${(0.6 * s).toFixed(2)})"/>
    </g></svg>`;
}

/** Splash: relic pack on the dark field with the wordmark under it. `w`x`h` in px. */
function splashSvg(w: number, h: number): string {
  const short = Math.min(w, h);
  const packW = short * 0.34;
  const packH = (packW * 4) / 3;
  const px = (w - packW) / 2;
  const py = h / 2 - packH * 0.62;
  const font = short * 0.075;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">
    <defs><radialGradient id="sg" cx="0.5" cy="0.45" r="0.6">
      <stop offset="0" stop-color="#24123a"/><stop offset="1" stop-color="${BG}"/></radialGradient></defs>
    <rect width="${w}" height="${h}" fill="url(#sg)"/>
    <svg x="${px}" y="${py}" width="${packW}" height="${packH}" viewBox="0 0 120 160">${packInner}</svg>
    <text x="${w / 2}" y="${py + packH + font * 1.7}" text-anchor="middle"
      font-family="Inter, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif" font-weight="800"
      font-size="${font}" letter-spacing="${font * 0.18}" fill="#f4ecff">FACET</text>
  </svg>`;
}

function featureSvg(): string {
  const w = 1024;
  const hgt = 500;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${hgt}" width="${w}" height="${hgt}">
    <defs><radialGradient id="fg" cx="0.3" cy="0.5" r="0.8">
      <stop offset="0" stop-color="${BG_GLOW}"/><stop offset="1" stop-color="${BG}"/></radialGradient></defs>
    <rect width="${w}" height="${hgt}" fill="url(#fg)"/>
    <svg x="120" y="70" width="270" height="360" viewBox="0 0 120 160">${packInner}</svg>
    <g transform="translate(330 250) scale(1.5)">${gemInner}</g>
    <text x="560" y="230" font-family="Inter, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif"
      font-weight="800" font-size="96" letter-spacing="14" fill="#f4ecff">FACET</text>
    <text x="564" y="290" font-family="Inter, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif"
      font-weight="500" font-size="32" fill="#cbb8e8">Open packs. Collect gems.</text>
  </svg>`;
}

// --- Rasterise -------------------------------------------------------------------------

interface Job {
  out: string;
  svg: string;
  w: number;
  h: number;
  transparent?: boolean;
  /** Clip to a circle (Android legacy round icon). */
  round?: boolean;
}

const jobs: Job[] = [];
const fullIcon = iconSvg({ background: true, gemScale: 0.62 });

// iOS: one 1024 universal icon, no alpha.
jobs.push({
  out: 'ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png',
  svg: fullIcon,
  w: 1024,
  h: 1024,
});
// iOS splash: 2732 square, same file three times (1x/2x/3x slots), as Capacitor's template expects.
for (const name of ['splash-2732x2732.png', 'splash-2732x2732-1.png', 'splash-2732x2732-2.png'])
  jobs.push({
    out: `ios/App/App/Assets.xcassets/Splash.imageset/${name}`,
    svg: splashSvg(2732, 2732),
    w: 2732,
    h: 2732,
  });

// Android launcher icons.
const DENSITIES = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 } as const;
// Adaptive foreground: 108dp layer, only the centre 66dp circle is guaranteed visible.
const adaptiveFg = iconSvg({ background: false, gemScale: 0.46 });
for (const [d, k] of Object.entries(DENSITIES)) {
  const res = `android/app/src/main/res`;
  jobs.push({ out: `${res}/mipmap-${d}/ic_launcher.png`, svg: fullIcon, w: 48 * k, h: 48 * k });
  jobs.push({
    out: `${res}/mipmap-${d}/ic_launcher_round.png`,
    svg: fullIcon,
    w: 48 * k,
    h: 48 * k,
    transparent: true,
    round: true,
  });
  jobs.push({
    out: `${res}/mipmap-${d}/ic_launcher_foreground.png`,
    svg: adaptiveFg,
    w: 108 * k,
    h: 108 * k,
    transparent: true,
  });
  // Pre-12 splash drawables (Android 12+ uses the system splash: icon on windowSplashScreenBackground).
  jobs.push({
    out: `${res}/drawable-port-${d}/splash.png`,
    svg: splashSvg(320 * k, 480 * k),
    w: 320 * k,
    h: 480 * k,
  });
  jobs.push({
    out: `${res}/drawable-land-${d}/splash.png`,
    svg: splashSvg(480 * k, 320 * k),
    w: 480 * k,
    h: 320 * k,
  });
}
jobs.push({
  out: 'android/app/src/main/res/drawable/splash.png',
  svg: splashSvg(480, 320),
  w: 480,
  h: 320,
});

// Store listing graphics.
jobs.push({ out: 'docs/store/assets/play-icon-512.png', svg: fullIcon, w: 512, h: 512 });
jobs.push({ out: 'docs/store/assets/app-store-icon-1024.png', svg: fullIcon, w: 1024, h: 1024 });
jobs.push({
  out: 'docs/store/assets/play-feature-graphic-1024x500.png',
  svg: featureSvg(),
  w: 1024,
  h: 500,
});

// PWA icons stay SVG (manifest already points at them).
writeFileSync(
  join(ROOT, 'public/icons/icon.svg'),
  iconSvg({ background: true, gemScale: 0.62 }).replace(/\s+/g, ' '),
);
writeFileSync(
  join(ROOT, 'public/icons/icon-maskable.svg'),
  iconSvg({ background: true, gemScale: 0.5 }).replace(/\s+/g, ' '),
);

const browser = await chromium.launch(
  process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {},
);
const page = await browser.newPage();
for (const job of jobs) {
  await page.setViewportSize({ width: job.w, height: job.h });
  const clip = job.round ? 'clip-path:circle(50%);' : '';
  await page.setContent(
    `<!doctype html><html><body style="margin:0;background:transparent">
      <div style="width:${job.w}px;height:${job.h}px;${clip}">${/^<svg[^>]*\swidth=/.test(job.svg) ? job.svg : job.svg.replace('<svg ', `<svg width="${job.w}" height="${job.h}" `)}</div>
    </body></html>`,
  );
  const file = join(ROOT, job.out);
  mkdirSync(dirname(file), { recursive: true });
  await page.screenshot({ path: file, omitBackground: job.transparent === true });
  console.log(`${job.out}  ${job.w}x${job.h}`);
}
await browser.close();
