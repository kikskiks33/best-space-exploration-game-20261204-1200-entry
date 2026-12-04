// Starfall Survey — the hand-in. A Node 22 program, standard library only:
// it copies game/ and screenshots/ from beside this file into /output and
// writes /output/dossier.json, the summary the judge reads, with the
// vendored make.fun library. Run it locally first, outside the grader:
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// The grader runs it twice in a fresh container with no network; both runs
// must write the same bytes, and they do — the copy is a copy, and the
// dossier is a pure function of the files it reads.
import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { lstatSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildDossier,
  DossierError,
  type DossierCaps,
} from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The scorer's own caps: only text_max_bytes shapes the bytes; the rest
// refuse an entry the scorer would refuse anyway (too many screenshots or
// one too big; game/ too many files, too big, or a path too long).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  // buildDossier stops at its first refusal; print every one, each path
  // with the cap it broke, and fail, so a local run shows it first.
  for (const refusal of dossierRefusals(out, caps)) console.error(refusal);
  process.exitCode = 1;
}

// Every refusal buildDossier would make of `dir` under `caps`, one line
// each. It reads only directory listings and each screenshot's first bytes,
// so it stays cheap even on a big game folder.
function dossierRefusals(dir: string, caps: DossierCaps): string[] {
  const found: string[] = [];
  const fmt = (v: number): string => v.toLocaleString('en-US');

  function walk(path: string, shown: string): void {
    let entries;
    try {
      entries = readdirSync(path, { withFileTypes: true });
    } catch {
      found.push(`dossier: ${shown} cannot be read`);
      return;
    }
    for (const entry of entries) {
      const child = join(path, entry.name);
      const childShown = `${shown}/${entry.name}`;
      if (entry.isDirectory()) walk(child, childShown);
    }
  }

  const gameDir = join(dir, 'game');
  const shotDir = join(dir, 'screenshots');
  let gameFiles = 0;
  let gameBytes = 0;
  const countGame = (path: string): void => {
    for (const entry of readdirSync(path, { withFileTypes: true })) {
      const child = join(path, entry.name);
      if (entry.isDirectory()) countGame(child);
      else {
        gameFiles += 1;
        gameBytes += lstatSync(child).size;
        if (Buffer.byteLength(child, 'utf8') > caps.game_path_max_bytes) {
          found.push(`dossier cap: ${child} path over ${fmt(caps.game_path_max_bytes)} bytes`);
        }
      }
    }
  };
  try {
    countGame(gameDir);
  } catch {
    found.push('dossier: game/ cannot be read');
  }
  if (gameFiles > caps.game_max_files) found.push(`dossier cap: game/ has ${fmt(gameFiles)} files, over ${fmt(caps.game_max_files)}`);
  if (gameBytes > caps.game_max_bytes) found.push(`dossier cap: game/ is ${fmt(gameBytes)} bytes, over ${fmt(caps.game_max_bytes)}`);

  const indexHtml = join(gameDir, 'index.html');
  try {
    if (lstatSync(indexHtml).size > 1048576) found.push('dossier cap: game/index.html over 1 MiB');
  } catch {
    found.push('dossier: game/index.html is missing');
  }

  let shots: string[] = [];
  try {
    shots = readdirSync(shotDir).filter((n) => !n.startsWith('.')).sort();
  } catch {
    found.push('dossier: screenshots/ cannot be read');
  }
  if (shots.length > caps.screenshots.max) found.push(`dossier cap: ${shots.length} screenshots, over ${caps.screenshots.max}`);
  for (const name of shots) {
    if (!/^[A-Za-z0-9._-]{1,128}$/.test(name) || name.startsWith('-')) {
      found.push(`dossier: screenshot name ${name} is not allowed`);
      continue;
    }
    const size = lstatSync(join(shotDir, name)).size;
    if (size > caps.screenshots.max_bytes) {
      found.push(`dossier cap: screenshots/${name} is ${fmt(size)} bytes, over ${fmt(caps.screenshots.max_bytes)}`);
    }
  }
  walk(gameDir, 'game');
  return found;
}
