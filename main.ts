// A working best-game-01 entry (Node 22, standard library only): the game is this directory's
// game/ folder, plain static files a desktop browser loads offline (game/index.html and its ES
// modules, no library and no network request), and the program hands it in. It copies game/ and
// screenshots/ from beside this file to /output and writes /output/dossier.json, the summary the
// judge reads, with the vendored make.fun library. A starting point, not a winner: Block Dodger, a
// plain 2D canvas game where a paddle dodges falling blocks and catches coins, with a title screen,
// score, lives and levels, game over and restart, flat colours and no sound. Build your own game
// (any genre, any library you vendor under game/, or none), put your 3 or 4 PNG or JPEG screenshots
// in screenshots/ (the first by name is the cover) and run it.
//
// Serve it locally with `node serve.ts`, then open http://localhost:8080.
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { closeSync, lstatSync, openSync, readdirSync, readSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';
import { DOSSIER_MAX_BYTES, DOSSIER_MAX_IMAGES, DossierError, GAME_PATH_MAX_BYTES, INDEX_HTML_MAX_BYTES, type DossierCaps } from './vendor/makefun-game.ts';
import { readFileSync, statSync } from 'node:fs';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// ---- pre-flight validation: this entry's own checks, run before the hand-over ----
// The hand-over below copies game/ and screenshots/ to the output directory and writes the
// dossier with buildDossier. Before any of that, this block walks the same tree and logs
// anything the gate would refuse — a missing or oversize index.html, a reference that
// leaves game/ or reaches the network, a screenshot over its cap — one line per finding,
// then a summary. It only reads and logs: it writes nothing and changes no flow, so the
// bytes the hand-over produces are exactly what it produces without this block.

interface PreflightFinding { level: 'ok' | 'problem'; text: string }

function preflightFindings(root: string): PreflightFinding[] {
  const findings: PreflightFinding[] = [];
  const ok = (text: string): void => { findings.push({ level: 'ok', text }); };
  const problem = (text: string): void => { findings.push({ level: 'problem', text }); };
  const gameDir = join(root, 'game');
  const shotsDir = join(root, 'screenshots');

  // The page itself: present, a plain file, and under the index.html cap.
  const indexPath = join(gameDir, 'index.html');
  if (!existsSync(indexPath)) problem('game/index.html is missing');
  else {
    const indexBytes = statSync(indexPath).size;
    if (indexBytes > INDEX_HTML_MAX_BYTES) problem(`game/index.html is ${indexBytes} bytes (max ${INDEX_HTML_MAX_BYTES})`);
    else ok(`game/index.html present (${indexBytes} bytes)`);
  }

  // The whole game tree: entry count, byte total, path lengths, no links,
  // and every script file collected for the reference scan below.
  let entries = 0;
  let totalBytes = 0;
  let textBytes = 0;
  const scripts: string[] = [];
  const walk = (dir: string, rel: string): void => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const path = rel === '' ? e.name : `${rel}/${e.name}`;
      entries++;
      if (Buffer.byteLength(path) > GAME_PATH_MAX_BYTES) problem(`game/${path} is a path over ${GAME_PATH_MAX_BYTES} bytes`);
      const full = join(dir, e.name);
      if (e.isSymbolicLink()) problem(`game/${path} is a symbolic link (game/ holds plain files only)`);
      else if (e.isDirectory()) walk(full, path);
      else if (e.isFile()) {
        const size = statSync(full).size;
        totalBytes += size;
        if (/\.(html|js|mjs|css|json)$/.test(path)) textBytes += size;
        if (path.endsWith('.js') || path.endsWith('.mjs')) scripts.push(full);
      }
    }
  };
  if (existsSync(gameDir)) walk(gameDir, '');
  if (entries > 993) problem(`game/ holds ${entries} files and directories (max 993)`);
  if (totalBytes > 50331648) problem(`game/'s files total ${totalBytes} bytes (max 50331648)`);
  ok(`game/ tree walked: ${entries} entries, ${totalBytes} bytes, ${scripts.length} script files`);
  ok(`game/ source text: ${textBytes} bytes (the dossier text cap is 163840; sources past it are truncated)`);

  // References: every src/href in index.html and every static import in the game's
  // scripts must resolve to a file inside game/ (or be a data: URI); a network URL,
  // a bare specifier with no import map, or a path climbing out of game/ is a problem.
  let refsChecked = 0;
  const checkRef = (ref: string, baseDir: string, from: string): void => {
    if (ref === '' || ref.startsWith('#')) return;
    refsChecked++;
    if (ref.startsWith('data:')) return;
    if (/^[a-z][a-z0-9+.-]*:/i.test(ref) || ref.startsWith('//')) { problem(`${from} loads ${ref} from the network`); return; }
    const target = ref.startsWith('/') ? join(gameDir, `.${ref}`) : join(baseDir, ref);
    if (!existsSync(target)) problem(`${from} references ${ref}, which is not a file inside game/`);
  };
  if (existsSync(indexPath)) {
    const html = readFileSync(indexPath, 'utf8');
    for (const m of html.matchAll(/(?:src|href)\s*=\s*"([^"]+)"/g)) checkRef(m[1]!, gameDir, 'game/index.html');
  }
  for (const script of scripts) {
    const source = readFileSync(script, 'utf8');
    const baseDir = join(script, '..');
    for (const m of source.matchAll(/(?:from\s+|import\s+|import\s*\(\s*)['"]([^'"]+)['"]/g)) checkRef(m[1]!, baseDir, script.slice(root.length + 1));
  }
  ok(`${refsChecked} references in index.html and its scripts checked against game/`);

  // Screenshots: 3 or 4 images, well-formed names, each under 256 KiB, PNG or JPEG.
  if (!existsSync(shotsDir)) problem('screenshots/ is missing');
  else {
    const shots = readdirSync(shotsDir).filter((name) => !name.startsWith('.')).sort();
    if (shots.length < 3 || shots.length > 4) problem(`screenshots/ holds ${shots.length} files (3 or 4 expected)`);
    const pngMagic = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
    for (const name of shots) {
      if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) problem(`screenshots/${name}: a name is letters, digits and . _ -`);
      const bytes = statSync(join(shotsDir, name)).size;
      if (bytes > 262144) problem(`screenshots/${name} is ${bytes} bytes (max 262144)`);
      const head = readFileSync(join(shotsDir, name)).subarray(0, 8);
      const isPng = pngMagic.every((b, i) => head[i] === b);
      const isJpeg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
      if (!isPng && !isJpeg) problem(`screenshots/${name} is neither a PNG nor a JPEG`);
    }
    if (shots.length > 0) ok(`screenshots/: ${shots.length} images, cover is ${shots[0]}`);
  }
  return findings;
}

function runPreflight(root: string): void {
  let findings: PreflightFinding[] = [];
  try {
    findings = preflightFindings(root);
  } catch {
    findings = [{ level: 'problem', text: 'the pre-flight walk itself failed' }];
  }
  for (const f of findings) console.log(`pre-flight: ${f.text}`);
  const problems = findings.filter((f) => f.level === 'problem').length;
  console.log(problems === 0
    ? 'pre-flight: no problems found'
    : `pre-flight: ${problems} problem(s) above — the hand-over still runs; fix them before submitting`);
}
runPreflight(here);

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });

// The scorer's own caps (reference/gate.json): only text_max_bytes shapes the bytes; the others refuse an entry the
// scorer would refuse (more than 4 screenshots or one over 256 KiB; more than 993 files in game/ or 48 MiB of game
// files, in all, or a path under game/ over 1000 bytes: game/ counts beside /output's own 1000-entry cap, its
// screenshots/ and dossier.json).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};
try {
  writeFileSync(
    join(out, 'dossier.json'),
    buildDossier(out, caps),
  );
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  // buildDossier stops at its first refusal; print every one, each path with the cap it is over, and exit 1. The
  // grader keeps a run's output from you, so a local run (above) is where you read this before you submit.
  console.error(refusalReport(out, 'game', caps, err));
  process.exitCode = 1;
}

// ---- dossier refusals: this block is the same in every make.fun game and app kit's main.ts ----

/**
 * Every refusal buildDossier would make of `dir` under `caps`, one line each, where buildDossier itself stops at the
 * first: a cap (`dossier cap:`) with the path over it and what was measured, a count or bytes, or another rule a file
 * breaks (`dossier:`). `root` is the directory the kit hands in, game or app. It reads only directory listings and
 * each screenshot's first 8 bytes.
 */
function dossierRefusals(dir: string, root: 'game' | 'app', caps: DossierCaps): string[] {
  const found: string[] = [];
  const n = (v: number): string => v.toLocaleString('en-US');
  const cap = (k: 'max_files' | 'max_bytes' | 'path_max_bytes'): number | undefined => (caps as unknown as Record<string, number | undefined>)[`${root}_${k}`];
  const isDirectory = (path: string): boolean => {
    try {
      return lstatSync(path).isDirectory();
    } catch {
      return false;
    }
  };
  const listing = (path: string, shown: string) => {
    try {
      return readdirSync(path, { withFileTypes: true });
    } catch {
      found.push(`dossier: ${shown} cannot be read`);
      return [];
    }
  };

  // The tree, walked as buildDossier walks it: every file, directory and link is an entry, and the files' sizes are summed.
  const treeDir = join(dir, root);
  const maxEntries = cap('max_files') ?? Infinity;
  const maxTreeBytes = cap('max_bytes') ?? Infinity;
  const maxPathBytes = cap('path_max_bytes') ?? GAME_PATH_MAX_BYTES;
  if (!isDirectory(treeDir)) found.push(`dossier: ${root}/ is missing or not a directory (it is a directory of static files, its index.html at its root)`);
  else {
    const files: { path: string; bytes: number }[] = [];
    const directories: string[] = [];
    const longPaths: string[] = [];
    // The entries in each directory at the tree's root, at any depth: where a count over the cap comes from.
    const under = new Map<string, number>();
    let entries = 0;
    const stack = [''];
    while (stack.length > 0) {
      const rel = stack.pop()!;
      for (const e of listing(rel === '' ? treeDir : join(treeDir, rel), rel === '' ? `${root}/` : `${root}/${rel}/`)) {
        const path = rel === '' ? e.name : `${rel}/${e.name}`;
        const pathBytes = Buffer.byteLength(path);
        if (pathBytes > maxPathBytes) longPaths.push(`dossier cap: ${root}/${path} is a path of ${n(pathBytes)} bytes (max ${n(maxPathBytes)})`);
        entries++;
        const top = path.split('/')[0]!;
        const st = lstatSync(join(treeDir, path));
        if (st.isDirectory()) {
          directories.push(path);
          stack.push(path);
        } else if (st.isFile()) files.push({ path, bytes: st.size });
        else found.push(`dossier: ${root}/${path} is a symbolic link or special file (${root}/ holds plain files and directories only)`);
        if (rel !== '') under.set(top, (under.get(top) ?? 0) + 1);
      }
    }
    found.push(...longPaths.slice(0, 5));
    if (longPaths.length > 5) found.push(`dossier cap: ... and ${n(longPaths.length - 5)} more paths under ${root}/ over ${n(maxPathBytes)} bytes`);
    if (entries > maxEntries) {
      const most = [...under].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([top, count]) => `${root}/${top}/ (${n(count)})`);
      found.push(`dossier cap: ${root}/ has ${n(entries)} files and directories (max ${n(maxEntries)})${most.length > 0 ? `; the most in ${most.join(', ')}` : ''}`);
    }
    const total = files.reduce((sum, f) => sum + f.bytes, 0);
    if (total > maxTreeBytes) {
      const largest = [...files].sort((a, b) => b.bytes - a.bytes).slice(0, 3).map((f) => `${root}/${f.path} (${n(f.bytes)} bytes)`);
      found.push(`dossier cap: ${root}/'s files come to ${n(total)} bytes (max ${n(maxTreeBytes)}); the largest: ${largest.join(', ')}`);
    }
    const index = files.find((f) => f.path === 'index.html');
    if (directories.includes('index.html')) found.push(`dossier: ${root}/index.html is a directory, not the page`);
    else if (index === undefined) found.push(`dossier: ${root}/index.html is missing (the page a browser opens, at ${root}/'s root)`);
    else if (index.bytes > INDEX_HTML_MAX_BYTES) found.push(`dossier cap: ${root}/index.html is ${n(index.bytes)} bytes (max ${n(INDEX_HTML_MAX_BYTES)})`);
  }

  // screenshots/: its plain files whose names do not start with '.', in name order, as buildDossier reads them.
  const shotsDir = join(dir, 'screenshots');
  const maxShots = Math.min(caps.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
  const maxShotBytes = Math.min(caps.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);
  if (!isDirectory(shotsDir)) found.push('dossier: screenshots/ is missing or not a directory (it holds your PNG or JPEG screenshots, the first by name the cover)');
  else {
    const shots = listing(shotsDir, 'screenshots/')
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort();
    if (shots.length === 0) found.push('dossier: screenshots/ holds no image (the first by name is the cover)');
    if (shots.length > maxShots) found.push(`dossier cap: screenshots/ has ${n(shots.length)} files (max ${n(maxShots)}): ${shots.join(', ')}`);
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    for (const name of shots) {
      const path = join(shotsDir, name);
      if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) found.push(`dossier: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -`);
      const bytes = lstatSync(path).size;
      if (bytes > maxShotBytes) found.push(`dossier cap: screenshots/${name} is ${n(bytes)} bytes (max ${n(maxShotBytes)})`);
      const head = Buffer.alloc(8);
      const fd = openSync(path, 'r');
      try {
        readSync(fd, head, 0, 8, 0);
      } finally {
        closeSync(fd);
      }
      if (!head.equals(png) && !(head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff)) {
        found.push(`dossier: screenshots/${name} is neither a PNG nor a JPEG (screenshots/ holds only the images: keep a file such as shots.json beside it)`);
      }
    }
  }
  return found;
}

/** What main.ts prints on stderr when buildDossier refuses: every refusal dossierRefusals finds, then buildDossier's own words. */
function refusalReport(dir: string, root: 'game' | 'app', caps: DossierCaps, err: Error): string {
  let found: string[] = [];
  try {
    found = dossierRefusals(dir, root, caps);
  } catch {
    // A file that went away mid-walk: buildDossier's own words below still name what it refused.
  }
  if (found.length === 0) return `main.ts: no dossier.json written: ${err.message}`;
  return [
    `main.ts: no dossier.json written: buildDossier refuses this entry (${found.length === 1 ? '1 reason' : `${found.length} reasons`}):`,
    ...found.map((line) => `  ${line}`),
    `(buildDossier stopped at the first it met: ${err.message})`,
  ].join('\n');
}
