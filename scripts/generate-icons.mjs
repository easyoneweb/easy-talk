#!/usr/bin/env node
/**
 * Generates every app-icon raster for Easy Talk from the SVG masters in
 * `assets/source/`.  Deterministic: the same masters always produce the same
 * byte output, so the generated files can be committed.
 *
 *   npm run icons
 *
 * Sources (assets/source/):
 *   app-icon-background.svg  full-bleed gradient, with __C1__/__C2__/__C3__ color placeholders
 *   app-icon-glyph.svg       the speech-bubble symbol, with a __SYMBOL__ fill placeholder
 *   app-icon-monochrome.svg  the monochrome (Android 13+) silhouette
 *
 * The Android adaptive layers (foreground + monochrome) are additionally inset
 * by ADAPTIVE_GLYPH_SCALE so the symbol survives circular launcher masks.
 */
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import pngToIco from 'png-to-ico';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const assetsDir = path.join(root, 'assets');
const sourceDir = path.join(assetsDir, 'source');

const CANVAS = 1024;
const SYMBOL_WHITE = '#FFFFFF';
const BRAND_BLUE = '#0A84FF';

/**
 * Inset applied to the Android adaptive-icon layers (foreground + monochrome).
 * The mask safe zone is a circle of 66/108 dp, i.e. ≈0.611 × canvas (radius
 * ≈313 px). The symbol's outermost points are the rounded top corners of the
 * bubble at radius ≈348 px, so a scale of 0.85 brings them to ≈296 px — inside
 * the safe zone with margin, so circular launcher masks no longer crop the mark.
 */
const ADAPTIVE_GLYPH_SCALE = 0.85;

/** Gradient stops per tile variant: [top-left, mid, bottom-right]. */
const BACKGROUNDS = {
  light: ['#5AC8FA', '#0A84FF', '#0055D4'],
  dark: ['#0A2A4A', '#051F38', '#001A33'],
  tinted: ['#8E8E93', '#6E6E73', '#48484A'],
};

const backgroundTemplate = await readFile(
  path.join(sourceDir, 'app-icon-background.svg'),
  'utf8',
);
const glyphTemplate = await readFile(
  path.join(sourceDir, 'app-icon-glyph.svg'),
  'utf8',
);
const monochromeTemplate = await readFile(
  path.join(sourceDir, 'app-icon-monochrome.svg'),
  'utf8',
);

function gradientSvg(variant) {
  const [c1, c2, c3] = BACKGROUNDS[variant];
  return backgroundTemplate
    .replaceAll('__C1__', c1)
    .replaceAll('__C2__', c2)
    .replaceAll('__C3__', c3);
}

/** Extract the child markup of an SVG (everything inside <svg>…) and apply a fill. */
function innerMarkup(svg, color) {
  const body = svg
    .replace(/^[\s\S]*?<svg[^>]*>/, '')
    .replace(/<\/svg>\s*$/, '');
  return color ? body.replaceAll('__SYMBOL__', color) : body;
}

/** Wrap the outermost <g> of an SVG with a scale about the 1024-canvas centre. */
function scaleAboutCenter(svg, scale) {
  return svg.replace(
    '<g ',
    `<g transform="translate(512 512) scale(${scale}) translate(-512 -513.5)" `,
  );
}

/** Background + symbol composited in SVG space (no raster compositing needed). */
function tileSvg(variant) {
  const bg = gradientSvg(variant);
  return bg.replace(
    '</svg>',
    `${innerMarkup(glyphTemplate, SYMBOL_WHITE)}</svg>`,
  );
}

function glyphSvg(color) {
  return glyphTemplate.replaceAll('__SYMBOL__', color);
}

async function pngFromSvg(svg, size, { alpha }) {
  let image = sharp(new TextEncoder().encode(svg)).resize(size, size, {
    fit: 'fill',
  });
  if (!alpha) image = image.removeAlpha();
  return image.png({ compressionLevel: 9 }).toBuffer();
}

const written = [];

async function writePng(name, buffer) {
  await writeFile(path.join(assetsDir, name), buffer);
  const meta = await sharp(buffer).metadata();
  written.push({
    file: name,
    width: meta.width,
    height: meta.height,
    alpha: !!meta.hasAlpha,
  });
}

function hasCommand(command) {
  return spawnSync('which', [command], { stdio: 'ignore' }).status === 0;
}

async function buildIco(name, sizes) {
  const tmp = await mkdtemp(path.join(os.tmpdir(), 'easy-talk-ico-'));
  try {
    const files = [];
    for (const size of sizes) {
      const file = path.join(tmp, `${size}.png`);
      await writeFile(
        file,
        await pngFromSvg(tileSvg('light'), size, { alpha: true }),
      );
      files.push(file);
    }
    await writeFile(path.join(assetsDir, name), await pngToIco(files));
    written.push({
      file: name,
      width: sizes.at(-1),
      height: sizes.at(-1),
      alpha: 'ico',
    });
  } finally {
    await rm(tmp, { recursive: true, force: true });
  }
}

async function buildIcns(name) {
  if (!hasCommand('iconutil')) {
    throw new Error('iconutil not found — building .icns requires macOS.');
  }
  const tmp = await mkdtemp(path.join(os.tmpdir(), 'easy-talk-icns-'));
  try {
    const iconset = path.join(tmp, 'icon.iconset');
    await mkdir(iconset, { recursive: true });
    const entries = [
      ['icon_16x16.png', 16],
      ['icon_16x16@2x.png', 32],
      ['icon_32x32.png', 32],
      ['icon_32x32@2x.png', 64],
      ['icon_128x128.png', 128],
      ['icon_128x128@2x.png', 256],
      ['icon_256x256.png', 256],
      ['icon_256x256@2x.png', 512],
      ['icon_512x512.png', 512],
      ['icon_512x512@2x.png', 1024],
    ];
    for (const [file, size] of entries) {
      await writeFile(
        path.join(iconset, file),
        await pngFromSvg(tileSvg('light'), size, { alpha: false }),
      );
    }
    const result = spawnSync(
      'iconutil',
      ['-c', 'icns', iconset, '-o', path.join(assetsDir, name)],
      {
        stdio: 'inherit',
      },
    );
    if (result.status !== 0) {
      throw new Error(`iconutil failed with exit code ${result.status}`);
    }
    written.push({ file: name, width: 1024, height: 1024, alpha: 'icns' });
  } finally {
    await rm(tmp, { recursive: true, force: true });
  }
}

async function main() {
  await mkdir(assetsDir, { recursive: true });

  // iOS / desktop tiles (opaque).
  await writePng(
    'icon.png',
    await pngFromSvg(tileSvg('light'), CANVAS, { alpha: false }),
  );
  await writePng(
    'icon-dark.png',
    await pngFromSvg(tileSvg('dark'), CANVAS, { alpha: false }),
  );
  await writePng(
    'icon-tinted.png',
    await pngFromSvg(tileSvg('tinted'), CANVAS, { alpha: false }),
  );

  // Android adaptive layers.
  await writePng(
    'android-icon-background.png',
    await pngFromSvg(gradientSvg('light'), CANVAS, { alpha: false }),
  );
  await writePng(
    'android-icon-foreground.png',
    await pngFromSvg(
      scaleAboutCenter(glyphSvg(SYMBOL_WHITE), ADAPTIVE_GLYPH_SCALE),
      CANVAS,
      { alpha: true },
    ),
  );
  await writePng(
    'android-icon-monochrome.png',
    await pngFromSvg(
      scaleAboutCenter(monochromeTemplate, ADAPTIVE_GLYPH_SCALE),
      CANVAS,
      { alpha: true },
    ),
  );

  // Splash (transparent glyph; blue on light, white on dark).
  await writePng(
    'splash-icon.png',
    await pngFromSvg(glyphSvg(BRAND_BLUE), CANVAS, { alpha: true }),
  );
  await writePng(
    'splash-icon-dark.png',
    await pngFromSvg(glyphSvg(SYMBOL_WHITE), CANVAS, { alpha: true }),
  );

  // Android notification small icon (white on transparent).
  await writePng(
    'notification-icon.png',
    await pngFromSvg(glyphSvg(SYMBOL_WHITE), 96, { alpha: true }),
  );

  // Web favicon.
  await writePng(
    'favicon.png',
    await pngFromSvg(tileSvg('light'), 48, { alpha: false }),
  );

  // Electron tray icons.
  await writePng(
    'tray-icon.png',
    await pngFromSvg(glyphSvg(BRAND_BLUE), 16, { alpha: true }),
  );
  await writePng(
    'tray-icon@2x.png',
    await pngFromSvg(glyphSvg(BRAND_BLUE), 32, { alpha: true }),
  );
  await writePng(
    'tray-iconTemplate.png',
    await pngFromSvg(monochromeTemplate, 16, { alpha: true }),
  );
  await writePng(
    'tray-iconTemplate@2x.png',
    await pngFromSvg(monochromeTemplate, 32, { alpha: true }),
  );

  // Windows ICO + legacy favicon.
  await buildIco('icon.ico', [16, 24, 32, 48, 64, 128, 256]);
  await buildIco('favicon.ico', [16, 32, 48]);

  // macOS ICNS.
  await buildIcns('icon.icns');

  console.log('Generated app icon assets:');
  for (const entry of written) {
    console.log(
      `  ${entry.file.padEnd(30)} ${String(entry.width).padStart(4)}x${String(entry.height).padEnd(4)} alpha=${entry.alpha === true ? 'yes' : entry.alpha === false ? 'no' : entry.alpha}`,
    );
  }

  const mustBeOpaque = [
    'icon.png',
    'icon-dark.png',
    'icon-tinted.png',
    'android-icon-background.png',
    'favicon.png',
  ];
  const mustHaveAlpha = [
    'android-icon-foreground.png',
    'android-icon-monochrome.png',
    'splash-icon.png',
    'splash-icon-dark.png',
    'notification-icon.png',
  ];
  for (const name of mustBeOpaque) {
    const entry = written.find((item) => item.file === name);
    if (!entry || entry.alpha !== false) {
      throw new Error(`Expected ${name} to be opaque (no alpha channel)`);
    }
  }
  for (const name of mustHaveAlpha) {
    const entry = written.find((item) => item.file === name);
    if (!entry || entry.alpha !== true) {
      throw new Error(`Expected ${name} to have an alpha channel`);
    }
  }
  console.log('All alpha/opacity assertions passed.');
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
