// eventos.mjs <pasta do projeto>: abre o film.js e grava eventos.json com window.DUR e window.EV (para o trilha.py)
import fs from 'fs'; import path from 'path'; import os from 'os';
const LIB = process.env.LIB || path.join(os.homedir(), 'lemo-opuscar');
const { openDemo, closeServer } = await import(LIB + '/core/render/page.mjs');
const dir = path.resolve(process.argv[2] || '.');
const { browser, page } = await openDemo(dir, { w: 1080, h: 1920 });
const r = await page.evaluate(() => ({ dur: window.DUR, eventos: (window.EV || []).filter(e => e && typeof e.t === 'number') }));
await browser.close(); closeServer();
const TIPOS = ['folha', 'marca', 'caneta', 'carimbo', 'digitar', 'tique', 'fim'];
const fora = [...new Set(r.eventos.map(e => e.type).filter(t => !TIPOS.includes(t)))];
fs.writeFileSync(path.join(dir, 'eventos.json'), JSON.stringify(r, null, 1));
console.log(`eventos.json: ${r.eventos.length} eventos, ${r.dur} s` + (fora.length ? ` · ignorados (fora do vocabulário): ${fora.join(', ')}` : ''));
if (!r.eventos.some(e => e.type === 'fim')) console.log('  aviso: nenhum evento "fim"; a música vai resolver 3 s antes do final');
