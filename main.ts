// Rooftop Rumble — entry point for the make.fun grader (Node 22, no
// install): copies game/ and screenshots/ into MAKEFUN_OUTPUT_DIR (or
// /output) and writes dossier.json via the kit's buildDossier.
//
// The output directory is never deleted (the grader user cannot remove
// it), and files are copied one by one with copyFileSync — never a whole
// tree cpSync, which would carry read-only modes along and fail. The
// dossier is written last, from the copied tree, so it always matches
// exactly what the grader will score.

import { copyFileSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const root = dirname(fileURLToPath(import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR || '/output';

function copyTree(srcDir, destDir) {
  mkdirSync(destDir, { recursive: true });
  for (const entry of readdirSync(srcDir, { withFileTypes: true })) {
    const src = join(srcDir, entry.name);
    const dest = join(destDir, entry.name);
    if (entry.isDirectory()) copyTree(src, dest);
    else if (entry.isFile()) copyFileSync(src, dest);
  }
}

mkdirSync(out, { recursive: true });
copyTree(join(root, 'game'), join(out, 'game'));
copyTree(join(root, 'screenshots'), join(out, 'screenshots'));
writeFileSync(join(out, 'dossier.json'), buildDossier(out, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
}));
