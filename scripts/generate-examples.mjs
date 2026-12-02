import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { packExampleAssets } from './pack-example-assets.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');
const examplesDir = path.join(rootDir, 'examples');
const entryFile = path.join(rootDir, 'apps', 'mosaika-web', 'src', 'exampleProjects.ts');

function loadEsbuild() {
  const appPkg = path.join(rootDir, 'apps', 'mosaika-web', 'package.json');
  const appRequire = createRequire(appPkg);
  try {
    return appRequire('esbuild');
  } catch {
    const viteEntry = appRequire.resolve('vite');
    const viteRequire = createRequire(viteEntry);
    return viteRequire('esbuild');
  }
}

async function main() {
  // 1. Always re-pack visual assets -> apps/mosaika-web/src/exampleAssets.ts first
  const packedAssets = packExampleAssets();
  console.log(`Packed ${packedAssets.length} visual assets into src/exampleAssets.ts`);

  const esbuild = loadEsbuild();
  const tmpFile = path.join(
    os.tmpdir(),
    `mosaika-example-projects-${process.pid}-${Date.now()}.mjs`
  );

  try {
    await esbuild.build({
      entryPoints: [entryFile],
      bundle: true,
      format: 'esm',
      platform: 'node',
      target: 'node20',
      outfile: tmpFile,
      logLevel: 'silent',
    });

    const mod = await import(pathToFileURL(tmpFile).href);
    const { FEATURED_PROJECTS, buildFeaturedProjectJson } = mod;
    if (!Array.isArray(FEATURED_PROJECTS) || typeof buildFeaturedProjectJson !== 'function') {
      throw new Error(
        'Could not load FEATURED_PROJECTS / buildFeaturedProjectJson from exampleProjects.ts'
      );
    }

    fs.mkdirSync(examplesDir, { recursive: true });
    // Remove stale .mosaika files so examples/ always mirrors FEATURED_PROJECTS cleanly
    for (const existing of fs.readdirSync(examplesDir)) {
      if (existing.endsWith('.mosaika')) {
        fs.unlinkSync(path.join(examplesDir, existing));
      }
    }

    const rows = [];
    for (const project of FEATURED_PROJECTS) {
      const json = buildFeaturedProjectJson(project.id);
      if (!json) {
        throw new Error(`buildFeaturedProjectJson returned null for "${project.id}"`);
      }
      const parsed = JSON.parse(json);
      const slideCards = parsed.slides.flatMap((s) => s.cards);
      const imageCards = slideCards.filter(
        (c) => Boolean(c.imageDataUrl) || (Array.isArray(c.images) && c.images.length > 0)
      ).length;

      const outPath = path.join(examplesDir, `${project.id}.mosaika`);
      fs.writeFileSync(outPath, `${json}\n`, 'utf8');
      const kb = (Buffer.byteLength(json, 'utf8') / 1024).toFixed(1);
      console.log(
        `  Generated ${path.relative(rootDir, outPath)} (${kb} KB · ${parsed.slides.length} board(s) · ${slideCards.length} cards · ${imageCards} media card(s))`
      );
      rows.push({ project, fileName: `${project.id}.mosaika`, kb, imageCards });
    }

    const readmeLines = [
      '# Mosaika Flagship `.mosaika` Showcase Projects',
      '',
      `${rows.length} art-directed, asset-rich studio projects built around four fictitious design brands (**SORA Acoustic**, **KŌRO Botanical**, **VELORA Mobility**, and **AETHER Studio**) with bespoke product photography, UI mockups, vector emblem, and realistic specs.`,
      '',
      '## How to Open',
      '',
      '1. **Inside Mosaika Web Studio:** Click **Examples** in the top bar (or **Explore 4 Examples** on an empty stage) and click **Open Project** on any showcase.',
      '2. **Drag & Drop:** Drag any `.mosaika` file below directly onto the Motion Stage canvas.',
      '',
      '## Flagship Projects',
      '',
      '| Brand & Project | Category | Mode | File | Highlights |',
      '| :--- | :--- | :--- | :--- | :--- |',
      ...rows.map(
        ({ project, fileName, kb }) =>
          `| **${project.name}** | ${project.category} | ${project.mode === 'stage' ? 'Motion Stage' : 'Boards'} | [\`${fileName}\`](./${fileName}) (${kb} KB) | ${project.description} |`
      ),
      '',
      '---',
      '',
      'Regenerate `exampleAssets.ts` and all 4 flagship `.mosaika` files with:',
      '',
      '```bash',
      'node scripts/generate-examples.mjs',
      '```',
      '',
    ];
    fs.writeFileSync(path.join(examplesDir, 'README.md'), readmeLines.join('\n'), 'utf8');
    console.log(`Generated ${rows.length} flagship .mosaika projects -> ${examplesDir}`);
  } finally {
    if (fs.existsSync(tmpFile)) {
      fs.unlinkSync(tmpFile);
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
