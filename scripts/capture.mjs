// Case-study captures: builds a version of the game, opens it in this Mac's
// Chrome at iPhone size, plays a short scripted round and saves screenshots
// plus an MP4 into case-study/captures/<label>/.
//
//   npm run capture -- --label step-09-before         (current files)
//   npm run capture -- --ref ad4c7d7 --label step-09  (any commit)
//   npm run capture -- --history                       (every "Step N:" commit)
//   add --time 19:30 to show the sea at a set time of day (from Step 9 on)
//
// The same script every time, so before/after shots line up. Tilt and shake
// are simulated with the keyboard; record real-phone moments on the phone.
import { execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join, resolve } from 'node:path';
import puppeteer from 'puppeteer-core';

const ROOT = resolve(import.meta.dirname, '..');
const OUT = join(ROOT, 'case-study', 'captures');
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const VIEWPORT = { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true }; // iPhone 14 size

const args = process.argv.slice(2);
const opt = (name) => {
  const i = args.indexOf(`--${name}`);
  return i === -1 ? undefined : args[i + 1] ?? true;
};

const git = (...a) => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8' }).trim();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// Build `ref` (a commit) or the current files (ref undefined) into a temp folder
function build(ref) {
  // realpath: on macOS the temp folder is a symlink, which confuses Vite
  const tmp = realpathSync(mkdtempSync(join(tmpdir(), 'ringtoss-capture-')));
  let src = ROOT;
  const cleanup = () => {
    if (ref && existsSync(src)) git('worktree', 'remove', '--force', src);
    rmSync(tmp, { recursive: true, force: true });
  };
  if (ref) {
    src = join(tmp, 'src');
    git('worktree', 'add', '--quiet', '--detach', src, ref);
    symlinkSync(join(ROOT, 'node_modules'), join(src, 'node_modules')); // today's packages cover every step
  }
  const dist = join(tmp, 'dist');
  try {
    execFileSync(join(ROOT, 'node_modules', '.bin', 'vite'), ['build', src, '--base', '/', '--outDir', dist, '--logLevel', 'error'], {
    cwd: src,
    stdio: 'inherit',
    });
  } catch (err) {
    cleanup();
    throw err;
  }
  return { dist, cleanup };
}

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.woff': 'font/woff', '.svg': 'image/svg+xml', '.png': 'image/png' };
function serve(dist) {
  const server = createServer((req, res) => {
    let path = join(dist, decodeURIComponent(new URL(req.url, 'http://x').pathname));
    if (!existsSync(path) || path.endsWith('/')) path = join(dist, 'index.html');
    res.writeHead(200, { 'Content-Type': TYPES[extname(path)] ?? 'application/octet-stream' });
    res.end(readFileSync(path));
  });
  return new Promise((r) => server.listen(0, () => r({ server, url: `http://localhost:${server.address().port}/` })));
}

// The scripted round. Guards keep it working on early steps that lack
// buttons, tilt, a start screen and so on.
async function play(page, dir) {
  let n = 0;
  const shot = async (name) => page.screenshot({ path: join(dir, `${String(++n).padStart(2, '0')}-${name}.png`) });
  const tap = async (key, holdMs = 120, gapMs = 280) => {
    await page.keyboard.down(key);
    await sleep(holdMs);
    await page.keyboard.up(key);
    await sleep(gapMs);
  };

  await sleep(1500);
  await shot('start');
  const started = await page.evaluate(() => {
    const b = document.querySelector('.start-screen button');
    b?.click();
    return !!b;
  });
  // Console versions (Step 9 on): no start screen; the LCD waits for a key
  const attract = !started && (await page.evaluate(() => window.game?.arcade?.state.mode === 'attract'));
  if (attract) {
    await page.keyboard.down('a');
    await sleep(120);
    await page.keyboard.up('a');
  }
  if (started || attract) await sleep(2200); // motion sensor check times out, then keys take over

  const video = await page.screencast({ path: join(dir, 'play.webm'), fps: 30 });
  await sleep(800);
  await shot('ready');

  // Rhythmic pumping on the left jet, then the right
  await tap('a');
  await tap('a');
  await tap('a', 120, 100);
  await shot('jet-left');
  await sleep(600);
  await tap('l');
  await tap('l', 120, 100);
  await shot('jet-right');
  await sleep(1200);

  // Tilt right, then shake
  await page.keyboard.down('ArrowRight');
  await sleep(1500);
  await shot('tilt');
  await page.keyboard.up('ArrowRight');
  await sleep(500);
  await tap(' ', 150, 250);
  await shot('shake');
  await sleep(1500);

  // Finish the round: put every ring on a peg (only steps that have a win)
  const canWin = await page.evaluate(() => {
    const g = window.game;
    if (!g?.Matter || !g.game || !g.pegs?.length) return false;
    g.rings.forEach((r, i) => {
      const peg = g.pegs[i % g.pegs.length];
      g.Matter.Body.setVelocity(r, { x: 0, y: 0 });
      g.Matter.Body.setAngle(r, 0);
      g.Matter.Body.setPosition(r, { x: peg.x, y: 255 + Math.floor(i / g.pegs.length) * 7 });
    });
    return true;
  });
  if (canWin) {
    await sleep(2000);
    await shot('win');
    // and the finished pegs without the win card in the way
    await page.evaluate(() => document.querySelector('.win-screen')?.style.setProperty('visibility', 'hidden'));
    await shot('rings-on-pegs');
    await page.evaluate(() => document.querySelector('.win-screen')?.style.removeProperty('visibility'));
  }
  await sleep(500);
  await video.stop();

  // MP4 plays everywhere (slides, Figma, Notion, phones)
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', join(dir, 'play.webm'), '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', '-movflags', '+faststart', join(dir, 'play.mp4')]);
  rmSync(join(dir, 'play.webm'));
}

async function capture({ ref, label, time }) {
  const gameChanged = !ref && git('status', '--porcelain', '--', 'src', 'index.html', 'public') !== '';
  const commit = ref ? git('rev-parse', '--short', ref) : git('rev-parse', '--short', 'HEAD') + (gameChanged ? ' + uncommitted changes' : '');
  const subject = ref ? git('log', '-1', '--format=%s', ref) : label;
  const dir = join(OUT, label);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  console.log(`\n▶ ${label}  (${commit})`);

  const { dist, cleanup } = build(ref);
  const { server, url } = await serve(dist);
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
  try {
    const page = await browser.newPage();
    await page.setViewport(VIEWPORT);
    await page.goto(time ? `${url}?time=${time}` : url, { waitUntil: 'networkidle0' });
    await play(page, dir);
    writeFileSync(
      join(dir, 'info.json'),
      JSON.stringify({ label, commit, subject, timeOfDay: time ?? 'clock', capturedAt: new Date().toISOString(), viewport: VIEWPORT }, null, 2) + '\n',
    );
    console.log(`  saved to case-study/captures/${label}/`);
  } finally {
    await browser.close();
    server.close();
    cleanup();
  }
}

if (opt('history')) {
  const lines = git('log', '--reverse', '--format=%h %s').split('\n');
  for (const line of lines) {
    const m = line.match(/^(\w+) Step (\d+): (.*)$/);
    if (!m) continue;
    const label = `step-${m[2].padStart(2, '0')}-${slug(m[3]).split('-').slice(0, 4).join('-')}`;
    try {
      await capture({ ref: m[1], label });
    } catch (err) {
      console.error(`  ✗ skipped ${label}: ${err.message.split('\n')[0]}`);
    }
  }
} else {
  const label = opt('label');
  if (!label || label === true) {
    console.error('Give a --label, e.g.  npm run capture -- --label step-09-before');
    process.exit(1);
  }
  await capture({ ref: opt('ref'), label: slug(label), time: opt('time') });
}
