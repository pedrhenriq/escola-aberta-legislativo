// capturar.mjs <projeto> [--size 1080x1920] [--fps 24] [--workers 2] [--out <arquivo.mp4>]
// Renderiza o filme inteiro em vídeo sem som, reaproveitando quadros com a mesma window.FRAMEKEY.
// Prévia: --size 540x960 --fps 12 (cerca de 8 vezes mais rápido). Final: os padrões.
import fs from 'fs'; import path from 'path'; import os from 'os'; import { spawn, execFileSync } from 'child_process';
const LIB = process.env.LIB || path.join(os.homedir(), 'lemo-opuscar');
const { openDemo, closeServer } = await import(LIB + '/core/render/page.mjs');
const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const dir = path.resolve(args[0]);
const [W, H] = opt('--size', '1080x1920').split('x').map(Number), FPS = +opt('--fps', 24), WK = +opt('--workers', 2);
const out = path.resolve(opt('--out', path.join(dir, 'out', 'video.mp4')));
const outDir = path.dirname(out); fs.mkdirSync(outDir, { recursive: true });
const tmp = fs.mkdtempSync(path.join(outDir, 'seg-'));
const probe = await openDemo(dir, { w: 1080, h: 1920 }); const DUR = await probe.page.evaluate(() => window.DUR); await probe.browser.close();
const TOTAL = Math.round(DUR * FPS), per = Math.ceil(TOTAL / WK), t0 = Date.now(); let uniq = 0;
await Promise.all([...Array(WK)].map(async (_, w) => {
  const a = w * per, b = Math.min(TOTAL, a + per); if (a >= b) return;
  const { browser, page } = await openDemo(dir, { w: 1080, h: 1920 });   // a página desenha sempre em 1080×1920; a redução é no ffmpeg
  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'png', '-i', '-',
    '-vf', `scale=${W}:${H}:flags=lanczos`, '-c:v', 'libx264', '-preset', 'medium', '-crf', '12', '-pix_fmt', 'yuv420p', path.join(tmp, `seg_${w}.mp4`)]);
  let last = null, buf = null;
  for (let f = a; f < b; f++) {
    const t = f / FPS, key = await page.evaluate(t => window.FRAMEKEY ? window.FRAMEKEY(t) : String(t), t);
    if (key !== last) { await page.evaluate(t => window.render(t), t); buf = await page.screenshot({ type: 'png' }); last = key; uniq++; }
    if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
    if ((f - a) % (FPS * 2) === 0) console.log(`w${w} ${f - a}/${b - a}  ${((Date.now() - t0) / 1000).toFixed(0)}s`);
  }
  ff.stdin.end(); await new Promise(r => ff.on('close', r)); await browser.close();
}));
const list = path.join(tmp, 'segs.txt');
fs.writeFileSync(list, [...Array(WK)].map((_, w) => `file 'seg_${w}.mp4'`).filter((_, w) => w * per < TOTAL).join('\n'));
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', out]);
fs.rmSync(tmp, { recursive: true, force: true });
console.log(`pronto: ${out} · ${TOTAL} quadros, ${uniq} desenhados · ${((Date.now() - t0) / 1000).toFixed(0)} s`);
closeServer();
