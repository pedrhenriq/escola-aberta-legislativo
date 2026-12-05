import { carregarAssinatura } from './_comum/assinatura.js';
// Motor Riso-Vozes (v0.1, 27/11/2026) — colagem explicativa à la Vox, impressa em risografia de três tintas.
// Extraído do filme da Lauda ep. 1. O vídeo é descrito em roteiro.json; nada é programado por vídeo.
// Chapas: R = azul (registro, fotos), G = amarelo (marca-texto), B = coral (carimbos, setas, marcas da mão).
// Contrato Lemo: READY, render(t), DUR, EV. Desenha sempre em 1080×1920; o --size só muda o tamanho da captura.
import { W, H, plate, g, clear, over, inkA, poly, line, rect, circle, text } from './draw.js';
import { makeRiso } from './riso.js';

const Q = new URLSearchParams(location.search), RASCUNHO = Q.has('rascunho');
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t;
const seg = (t, a, b) => clamp((t - a) / (b - a)), eo = x => 1 - Math.pow(1 - x, 3);
const eio = x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
const back = (x, s = 1.70158) => { x = clamp(x) - 1; return 1 + x * x * ((s + 1) * x + s); };
const hash = n => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

const INKS = [[46, 72, 132], [247, 190, 40], [238, 96, 82]], PAPER = [246, 240, 228];
const B = [1, 0, 0], Y = [0, 1, 0], C = [0, 0, 1], P = [0, 0, 0], SHADOW = [1, 0, 1];
const COR = { azul: B, amarelo: Y, coral: C, papel: P, 'coral-claro': [0, 0, .35], 'azul-claro': [.22, 0, 0] };
const cor = (n, d = P) => Array.isArray(n) ? n : (COR[n] || d);
const disp = px => `800 ${px}px Bricolage`, mono = (px, w = 700) => `${w} ${px}px "Courier Prime"`, sans = (px, w = 600) => `${w} ${px}px Jost`;
const twos = t => Math.floor(t * 12 + 1e-6) / 12;                       // stop-motion: conteúdo a 12 qps
const TAM = { grande: 120, medio: 66, pequeno: 44 };

const out = document.getElementById('c'), ov = document.getElementById('ov'), OG = ov.getContext('2d');
const print = makeRiso(out, W, H);
let R, SC = [], END = 0, DUR = 10, TEMPOS = null; const EV = [], IMG = {};
const WIPE = .6, INICIO_VOZ = i => i ? .5 : .4, RESPIRO = .6, CREDITOS = 3.4, ASSINATURA = 3.0;

// ───────── linha do tempo: cenas, palavras e quedas ─────────
function estimar(c) { const p = (c.fala || '').split(/\s+/).filter(Boolean).length; return Math.max(3.5, p / 2.6 + 1.4); }
function montar() {
  let t = 0;
  SC = R.cenas.map((c, i) => {
    const v = TEMPOS && TEMPOS[i];
    const dur = c.dur || (v ? INICIO_VOZ(i) + v + RESPIRO : estimar(c));
    const s = { ...c, i, t0: t, t1: t + dur, dur, vz0: t + INICIO_VOZ(i), vz1: t + INICIO_VOZ(i) + (v || dur - INICIO_VOZ(i) - RESPIRO) };
    t += dur; return s;
  });
  END = t; DUR = END + (R.creditos?.length ? CREDITOS : 0) + ASSINATURA;
  SC.forEach(legendas); SC.forEach(tempos); SC.forEach(eventos);
  if (R.creditos?.length) EV.push({ t: +END.toFixed(3), type: 'folha', d: .6 });
  EV.push({ t: +(DUR - ASSINATURA).toFixed(3), type: 'fim' });
  EV.sort((a, b) => a.t - b.t);
}
// momento de uma palavra da fala: posição do texto dentro do trecho de voz (o mesmo método da Lauda 1)
function palavra(s, w) {
  const f = (s.fala || ''), i = f.toLowerCase().indexOf(String(w).toLowerCase());
  return i < 0 ? null : s.vz0 + i / Math.max(1, f.length) * (s.vz1 - s.vz0) - .08;
}
function tempos(s) {                                       // cada elemento ganha t (segundos absolutos)
  (s.elementos || []).forEach((e, k) => {
    let t = typeof e.em === 'number' ? s.t0 + e.em : (e.em ? palavra(s, e.em) : null);
    if (t == null) t = s.t0 + (s.i ? .35 : .2) + k * .45;
    e.t = clamp(t, s.t0, s.t1 - .3);
  });
}
function legendas(s) {
  const w = (s.fala || '').split(/\s+/).filter(Boolean), nb = Math.ceil(w.length / 8), tam = Math.ceil(w.length / Math.max(1, nb)), bl = [];
  for (let k = 0; k < w.length; k += tam) bl.push(w.slice(k, k + tam).join(' '));
  let acc = 0; const tot = w.length || 1, a = s.vz0, b = s.vz1;
  s.legs = bl.map(txt => { const n0 = txt.split(' ').length, l0 = a + (b - a) * acc / tot; acc += n0; return { txt, t0: l0, t1: a + (b - a) * acc / tot }; });
  s.legs.forEach(l => EV.push({ t: +l.t0.toFixed(3), d: +(l.t1 - l.t0).toFixed(3), type: 'fala', txt: l.txt }));
}
// eventos de som no vocabulário de comum/SOM.md
function eventos(s) {
  const e = (t, type, o = {}) => EV.push({ t: +Math.max(0, t).toFixed(3), type, ...o });
  if (s.i) e(s.t0 - .3, 'folha', { d: .6 });
  for (const x of s.elementos || []) {
    if (x.tipo === 'carimbo' || x.tipo === 'numero') e(x.t, 'carimbo');
    else if (x.tipo === 'plenario') e(x.t, 'digitar', { n: 55, cps: 40 });
    else if (x.tipo === 'seta' || x.tipo === 'regua') e(x.t, 'caneta', { d: .6 });
    else if (x.tipo === 'lei') { e(x.t, 'tique'); e(x.t + .6, 'marca', { d: 1.2 }); }
    else if (x.tipo === 'calendario') { e(x.t, 'tique'); e(x.t + .5, 'marca', { d: .5 }); }
    else e(x.t, 'tique');
  }
}
const cenaEm = t => { for (const s of SC) if (t < s.t1) return s; return SC[SC.length - 1]; };

// ───────── câmera em camadas (paralaxe) + tremor de stop-motion ─────────
let CAM = { p: 0, k: 0 };
function cam(depth, seed = 0) {
  const sc = 1 + .05 * CAM.p * depth, dx = (.5 - CAM.p) * 36 * depth, dy = (.5 - CAM.p) * 10 * depth;
  const jx = (hash(CAM.k * 3.1 + seed * 7.7 + depth * 13) - .5) * 2.6, jy = (hash(CAM.k * 5.3 + seed * 3.3 + depth * 17) - .5) * 2.6;
  g.setTransform(sc, 0, 0, sc, 540 - 540 * sc + dx + jx, 760 - 760 * sc + dy + jy);
}

// ───────── primitivas da colagem (as mesmas da Lauda 1) ─────────
function bg(c) { g.setTransform(1, 0, 0, 1, 0, 0); rect(-10, -10, W + 20, H + 20, c); }
function tornPts(x, y, w, h, seed, jag = 7, step = 16) {
  const pts = [];
  for (let u = 0; u <= w; u += step) pts.push([x + u, y + (hash(seed + u * .37) - .5) * jag]);
  for (let v = 0; v <= h; v += step) pts.push([x + w + (hash(seed + 91 + v * .41) - .5) * jag * .5, y + v]);
  for (let u = w; u >= 0; u -= step) pts.push([x + u, y + h + (hash(seed + 53 + u * .29) - .5) * jag]);
  for (let v = h; v >= 0; v -= step) pts.push([x + (hash(seed + 17 + v * .43) - .5) * jag * .5, y + v]);
  return pts;
}
const torn = (x, y, w, h, c, seed = 1, jag = 7) => poly(tornPts(x, y, w, h, seed, jag), c);
function rotAt(x, y, r, fn) { g.save(); g.translate(x, y); g.rotate(r); fn(); g.restore(); }
const linhas = v => Array.isArray(v) ? v : String(v ?? '').split('\n');
function caber(lines, fontFn, px, maxW) {                  // reduz o corpo até a linha mais larga caber
  let p = px; g.font = fontFn(p);
  while (p > px * .5 && Math.max(...lines.map(s => g.measureText(s).width)) > maxW) { p -= 2; g.font = fontFn(p); }
  return p;
}
function strip(lines, x, y, o = {}) {
  const k = o.k ?? 1; if (k <= 0) return;
  const ff = o.ff || disp, px0 = o.px || 64, pad = o.pad ?? 22, lh = o.lh ?? 1.08;
  const px = caber(lines, ff, px0, (o.maxW || 960) - pad * 2), font = ff(px);
  g.font = font; const w = Math.max(...lines.map(s => g.measureText(s).width)) + pad * 2, h = lines.length * px * lh + pad * 1.2;
  const yy = y - (1 - back(k, 1.5)) * 140, rr = (o.rot ?? 0) + (1 - clamp(k)) * .12, seed = o.seed ?? 3;
  rotAt(x, yy, rr, () => {
    if (o.shadow !== false) torn(-w / 2 + 9, -h / 2 + 11, w, h, SHADOW, seed + 5);
    torn(-w / 2, -h / 2, w, h, o.bg || P, seed);
    lines.forEach((s, i) => text(s, 0, -h / 2 + pad * .6 + px * lh * (i + .5) + px * .02, font, o.fg || B, 'center', 'middle'));
  });
}
function stamp(lines, x, y, size, rot, k) {
  if (k <= 0) return;
  const sc = 1 + (1 - eo(clamp(k))) * .55, a = clamp(k * 3);
  size = caber(lines, disp, size, 900);
  g.font = disp(size); const w = Math.max(...lines.map(s => g.measureText(s).width)) + size * .9, h = lines.length * size * 1.05 + size * .55;
  rotAt(x, y, rot, () => {
    g.scale(sc, sc);
    torn(-w / 2 - 18, -h / 2 - 16, w + 36, h + 32, P, 77 + size);
    over(() => {
      g.lineWidth = size * .09; g.strokeStyle = inkA([0, 0, a]); g.strokeRect(-w / 2, -h / 2, w, h);
      lines.forEach((s, i) => text(s, 0, -h / 2 + size * .3 + size * 1.05 * (i + .5), disp(size), [0, 0, a], 'center', 'middle'));
    });
  });
}
function cut(name, cx, cy, w, k, rot = 0, seed = 0) {
  if (k <= 0 || !IMG[name]) return; const I = IMG[name]; const s = w / I.im.width;
  const yy = cy - (1 - back(clamp(k), 1.6)) * 320, rr = rot + (1 - clamp(k)) * .3 * (seed % 2 ? 1 : -1);
  rotAt(cx, yy, rr, () => {
    g.scale(s, s);
    const ox = -I.im.width / 2 - I.pad, oy = -I.im.height / 2 - I.pad;
    g.drawImage(I.shadow, ox + 14 / s, oy + 16 / s); g.drawImage(I.halo, ox, oy); g.drawImage(I.im, -I.im.width / 2, -I.im.height / 2);
  });
}
const hl = (x, y, w, h, k) => { if (k > 0) over(() => rect(x, y, w * clamp(k), h, Y)); };
function greek(x, y, w, n, lh = 30, seed = 0) { for (let i = 0; i < n; i++) rect(x, y + i * lh, w * (i === n - 1 ? .55 : .86 + hash(seed + i) * .14), 9, [.3, 0, 0]); }
function clipping(x, y, w, ref, rows, khl, seed = 4) {
  let h = 96; rows.forEach(r => h += r.greek ? r.greek * 30 + 14 : 54);
  torn(x + 12, y + 14, w, h, SHADOW, seed + 3, 9); torn(x, y, w, h, P, seed, 9);
  text(ref, x + 36, y + 46, mono(24), [.75, 0, 0]); rect(x + 36, y + 60, w - 72, 3, [.75, 0, 0]);
  let yy = y + 86, li = 0;
  rows.forEach(r => {
    if (r.greek) { greek(x + 36, yy + 6, w - 72, r.greek, 30, seed + yy); yy += r.greek * 30 + 14; return; }
    const px = caber([r.t], p => mono(p), 36, w - 72); g.font = mono(px); const tw = g.measureText(r.t).width;
    if (r.hl) { hl(x + 30, yy - 4, tw + 12, 46, khl - li * .9); li++; }
    text(r.t, x + 36, yy + 32, mono(px), B); yy += 54;
  });
}
function arrow(a, b, bend, k, c, w = 7) {
  if (k <= 0) return; const n = 30, m = Math.max(2, Math.round(n * clamp(k)));
  const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - bend];
  const q = u => [lerp(lerp(a[0], mid[0], u), lerp(mid[0], b[0], u), u), lerp(lerp(a[1], mid[1], u), lerp(mid[1], b[1], u), u)];
  const pts = []; for (let i = 0; i <= m; i++) pts.push(q(i / n));
  over(() => {
    line(pts, w, c);
    if (k >= 1) { const e = q(1), d = q(.95), ang = Math.atan2(e[1] - d[1], e[0] - d[0]);
      poly([[e[0] + Math.cos(ang) * 10, e[1] + Math.sin(ang) * 10], [e[0] + Math.cos(ang + 2.5) * 34, e[1] + Math.sin(ang + 2.5) * 34], [e[0] + Math.cos(ang - 2.5) * 34, e[1] + Math.sin(ang - 2.5) * 34]], c); }
  });
}
// plenário: 55 quadrados de cantos arredondados em cinco fileiras (8, 10, 11, 12, 14), virados para o centro
const SEATS = (() => {
  const rows = [8, 10, 11, 12, 14], s = []; let i = 0;
  rows.forEach((n, r) => { const R0 = 190 + r * 62; for (let j = 0; j < n; j++) { const a = Math.PI + (j + .5) / n * Math.PI; s.push({ x: Math.cos(a) * R0, y: Math.sin(a) * R0, a, i: i++ }); } });
  return s.sort((a, b) => Math.atan2(a.y, a.x) - Math.atan2(b.y, b.x));
})();
function seat(x, y, a, sz, mode, c) {
  rotAt(x, y, a + Math.PI / 2, () => {
    g.beginPath(); g.roundRect(-sz / 2, -sz / 2, sz, sz, sz * .24);
    if (mode === 'dash') { g.setLineDash([8, 5]); g.lineWidth = 6; g.strokeStyle = inkA(c); g.stroke(); g.setLineDash([]); } else { g.fillStyle = inkA(c); g.fill(); }
  });
}
// e: {grupos:[{n,cor}], tracejadas:[índices], circulo: índice}; o resto em papel
function plenary(tt, e) {
  const cx = e.x ?? 540, cy = e.y ?? 1120, sc = e.escala ?? 1, cores = [];
  (e.grupos || []).forEach(gr => { for (let j = 0; j < gr.n; j++) cores.push(cor(gr.cor, Y)); });
  const dash = new Set(e.tracejadas || []);
  SEATS.forEach((s, i) => {
    const k = seg(tt, e.t + i * .025, e.t + i * .025 + .2); if (k <= 0) return;
    const x = cx + s.x * sc, y = cy + s.y * sc - (1 - back(k)) * 40, sz = 34 * sc;
    if (dash.has(i)) seat(x, y, s.a, sz, 'dash', e.fundo_escuro === false ? B : Y);
    else { seat(x + 4, y + 5, s.a, sz, 'solid', SHADOW); seat(x, y, s.a, sz, 'solid', cores[i] || P); }
    if (e.circulo === i) { const kc = seg(tt, e.t + 1.6, e.t + 2.2); over(() => { g.lineWidth = 7; g.strokeStyle = inkA(C); g.beginPath(); g.arc(x, y, sz * 1.3, 0, Math.PI * 2 * kc); g.stroke(); }); }
  });
}

// ───────── elementos do roteiro ─────────
const kd = (tt, t0, d = .33) => seg(tt, t0, t0 + d);
let TINTA_SOBRE = B;                                       // traço e números: azul sobre fundo claro, papel sobre o azul
function elemento(tt, e, k0) {
  const k = kd(tt, e.t, e.tipo === 'foto' ? .4 : .33), x = e.x ?? 540, y = e.y ?? 600, rot = e.rot ?? (hash(k0 * 7) - .5) * .05, seed = 20 + k0 * 7;
  switch (e.tipo) {
    case 'tira': cam(1, k0); strip(linhas(e.texto), x, y, { px: TAM[e.tam] || (e.tam === 'mono' ? 36 : +e.tam || 66), ff: e.tam === 'mono' ? mono : disp, bg: cor(e.fundo, P), fg: cor(e.cor, B), rot, k, seed }); break;
    case 'carimbo': cam(1, k0); stamp(linhas(e.texto), x, y, e.tam || 58, e.rot ?? -.04, kd(tt, e.t, .15)); break;
    case 'numero': cam(1, k0); if (k > 0) rotAt(x, y - (1 - back(k)) * 200, rot, () => text(String(e.valor), 0, 0, disp(e.tam || 380), cor(e.cor, TINTA_SOBRE), 'center', 'middle')); break;
    case 'foto': cam(.6, k0); cut(e.arquivo, x, y, e.largura || 230, k, rot * .6, k0);
      if (e.rotulo) { cam(1, k0); strip(linhas(e.rotulo), x, y + (e.rotulo_dy ?? (e.largura || 230) * .78), { px: 23, ff: mono, pad: 12, lh: 1.15, k: kd(tt, e.t + .3), rot: (hash(seed) - .5) * .06, seed }); } break;
    case 'lei': cam(.8, k0); if (k > 0) rotAt(0, (1 - back(k)) * 300, -.01, () =>
      clipping(e.x ?? 120, e.y ?? 700, e.largura || 840, e.ref || '', (e.linhas || []).map(l => typeof l === 'string' ? { t: l } : l), seg(tt, e.t + .6, e.t + 2.6) * 2.2, seed)); break;
    case 'plenario': cam(.6, k0); plenary(tt, e); break;
    case 'seta': cam(1, k0); arrow(e.de, e.ate, e.curva ?? 80, seg(tt, e.t, e.t + .6), cor(e.cor, C)); break;
    case 'regua': { cam(1, k0); const x0 = e.x0 ?? 190, x1 = e.x1 ?? 880, yy = e.y ?? 650, k1 = kd(tt, e.t), k2 = kd(tt, e.t + .4), kb = seg(tt, e.t + .8, e.t + 1.4);
      const T = TINTA_SOBRE;
      if (k1 > 0) { rect(x0, yy - (1 - back(k1)) * 100, 10, 170, T); text(String(e.de), x0 + 5, yy + 250, disp(96), T, 'center', 'middle'); }
      if (k2 > 0) { rect(x1, yy - (1 - back(k2)) * 100, 10, 170, T); text(String(e.ate), x1 + 5, yy + 250, disp(96), T, 'center', 'middle'); }
      if (kb > 0) over(() => line([[x0 + 5, yy - 50], [x0 + 5, yy - 90], [x0 + 5 + (x1 - x0) * kb, yy - 90], ...(kb >= 1 ? [[x1 + 5, yy - 50]] : [])], 9, C, 'butt'));
      if (e.rotulo) strip(linhas(e.rotulo), (x0 + x1) / 2, yy - 200, { px: 96, k: kd(tt, e.t + 1.2), seed }); break; }
    case 'calendario': cam(.7, k0); if (k > 0) rotAt(x, y - (1 - back(k)) * 240, .02, () => {
      torn(-300 + 14, -320 + 16, 600, 660, SHADOW, 81, 9); torn(-300, -320, 600, 660, P, 80, 9);
      rect(-300, -320, 600, 110, C); text(String(e.mes || '').toUpperCase(), 0, -262, disp(64), P, 'center', 'middle');
      for (let i = 0; i < 2; i++) circle(-180 + i * 360, -330, 16, B);
      hl(-150, -110, 300, 210, seg(tt, e.t + .5, e.t + 1));
      text(String(e.dia), 0, 0, disp(260), B, 'center', 'middle'); text(String(e.ano || ''), 0, 220, disp(110), B, 'center', 'middle');
    }); break;
    case 'faixa': cam(.35, k0); torn(e.x ?? -40, e.y ?? 1000, e.largura ?? 1160, e.altura ?? 600, cor(e.cor, B), seed, 12); break;
  }
}
function cena(s, tt) {
  bg(cor(s.fundo, P)); TINTA_SOBRE = s.fundo === 'azul' ? P : B;
  // faixas (camada do fundo) primeiro, depois o resto na ordem do roteiro
  (s.elementos || []).forEach((e, k) => { if (e.tipo === 'faixa') elemento(tt, e, k); });
  (s.elementos || []).forEach((e, k) => { if (e.tipo !== 'faixa') elemento(tt, e, k); });
}

// ───────── troca de cena, legendas, créditos, assinatura ─────────
function wipe(t) {
  for (let s = 1; s <= SC.length; s++) {
    const T = s < SC.length ? SC[s].t0 : END; if (s === SC.length && !R.creditos?.length) continue;
    const u = (t - (T - .3)) / WIPE; if (u < 0 || u > 1) continue;
    const x = lerp(1500, -1300, eio(u)); g.setTransform(1, 0, 0, 1, 0, 0);
    poly(tornPts(0, -200, 520, 2400, s * 13, 22, 30).map(p => [p[0] + x + (p[1] + 200) * -.18, p[1]]), Y);
    poly(tornPts(0, -200, 70, 2400, s * 7, 14, 30).map(p => [p[0] + x - 40 + (p[1] + 200) * -.18, p[1]]), P);
  }
}
function subs(t) {
  if (t >= END || Q.has('nosub')) return; const s = cenaEm(t), c = (s.legs || []).find(c => t >= c.t0 - .05 && t < c.t1 + .12); if (!c) return;
  g.setTransform(1, 0, 0, 1, 0, 0); g.font = sans(44);
  const words = c.txt.split(' '), ls = []; let cur = '';
  for (const w of words) { const x = (cur + ' ' + w).trim(); if (g.measureText(x).width > 900 && cur) { ls.push(cur); cur = w; } else cur = x; }
  ls.push(cur);
  const w = Math.max(...ls.map(s => g.measureText(s).width)) + 44, h = ls.length * 56 + 26, y = 1440 - h / 2;
  torn(540 - w / 2 + 7, y + 8, w, h, SHADOW, 7, 5); torn(540 - w / 2, y, w, h, P, 9, 5);
  ls.forEach((s, i) => text(s, 540, y + 41 + i * 56, sans(44), B, 'center', 'middle'));
}
function credits(tt) {
  bg(P); CAM = { p: 0, k: 0 }; cam(1);
  const k = kd(tt, END + .1);
  strip(['IMAGENS E CRÉDITOS'], 540, 420, { px: 70, bg: Y, k, seed: 191 });
  let y = 560; for (const r of R.creditos) { for (const l of linhas(r)) { const b = l.startsWith('*'); const s = b ? l.slice(1) : l;
    const px = caber([s], p => mono(p, b ? 700 : 400), 31, 960); if (k > 0) text(s, 540, y, mono(px, b ? 700 : 400), B, 'center', 'middle'); y += 48; } y += 20; }
}
// assinatura oficial (comum/MARCAS.md, _comum/identidade.json): Escola + Câmara na mesma linha, parceiros acima; sobre papel liso, fora da impressão
let ASS = null;
function signature(t) {
  OG.clearRect(0, 0, W, H); const t0 = DUR - ASSINATURA; if (t < t0 || !ASS) return;
  ASS.desenhar(OG, { x: 80, y: 560, w: 920, h: 450, fundo: 'claro', alpha: clamp((t - t0) / .4), fonte: mono(30) });
}
function marcaRascunho(t) {
  if (!RASCUNHO) return; const s = cenaEm(t);
  OG.fillStyle = 'rgba(0,0,0,.65)'; OG.fillRect(0, 0, W, 70); OG.fillStyle = '#fff'; OG.font = mono(44);
  const nome = t >= END ? (t >= DUR - ASSINATURA ? 'assinatura' : 'créditos') : `CENA ${s.i + 1}/${SC.length}`;
  OG.fillText(`${nome} · ${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`, 24, 50);
}

function render(t) {
  t = clamp(t, 0, DUR - 1e-3); const tt = twos(t);
  const s = cenaEm(t);
  CAM = { p: clamp((t - s.t0) / (s.t1 - s.t0)), k: Math.floor(t * 12) };
  g.setTransform(1, 0, 0, 1, 0, 0); clear(P);
  if (t < END) cena(s, tt); else if (t < DUR - ASSINATURA && R.creditos?.length) credits(tt); else bg(P);
  g.setTransform(1, 0, 0, 1, 0, 0); wipe(t); subs(t);
  const j = k => (hash(Math.floor(t * 12) * 1.7 + k) - .5) * 1.2;
  print(plate, { inks: INKS, paper: PAPER, off: [[0, 0], [3 + j(1), -2 + j(2)], [-2 + j(3), 3 + j(4)]], rot: [0, .0008, -.0006],
    seed: Math.floor(t * 12), sheet: s.i, period: 6, grain: .9, boil: .35 });
  signature(t); marcaRascunho(t);
}

// ───────── imagens: recorte com borda de papel; foto comum vira impressão em retícula azul com borda rasgada ─────────
function sil(img, pad, color) {
  const c = document.createElement('canvas'); c.width = img.width + pad * 2; c.height = img.height + pad * 2;
  const x = c.getContext('2d'), n = pad > 0 ? 24 : 1;
  for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; x.drawImage(img, pad + Math.cos(a) * pad, pad + Math.sin(a) * pad); }
  if (pad > 0) x.drawImage(img, pad, pad);
  x.globalCompositeOperation = 'source-in'; x.fillStyle = color; x.fillRect(0, 0, c.width, c.height); return c;
}
function paraChapa(im, nome) {                           // RGB → densidade na chapa azul (R); sem transparência → borda rasgada
  const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const x = c.getContext('2d');
  x.drawImage(im, 0, 0); const d = x.getImageData(0, 0, c.width, c.height), p = d.data;
  let pronta = true, opaca = true;
  for (let i = 0; i < p.length; i += 4 * 97) { if (p[i + 3] > 10 && (p[i + 1] > 12 || p[i + 2] > 12)) pronta = false; if (p[i + 3] < 250) opaca = false; }
  if (pronta) return im;                                 // já preparada (R = densidade, como na Lauda 1)
  for (let i = 0; i < p.length; i += 4) { const l = (.3 * p[i] + .59 * p[i + 1] + .11 * p[i + 2]) / 255; p[i] = Math.round(clamp((1 - l) * 1.15) * 255); p[i + 1] = p[i + 2] = 0; }
  x.putImageData(d, 0, 0);
  if (opaca) { x.globalCompositeOperation = 'destination-in'; x.beginPath(); const pts = tornPts(6, 6, c.width - 12, c.height - 12, nome.length * 7, 14, 18);
    x.moveTo(pts[0][0], pts[0][1]); pts.forEach(q => x.lineTo(q[0], q[1])); x.closePath(); x.fill(); }
  return c;
}
async function carregar(nome, src, pad = 10, chapa = true) {
  const im = new Image(); im.src = src;
  try { await im.decode(); } catch (e) { console.warn('imagem ausente: ' + src); return; }
  const fi = chapa ? paraChapa(im, nome) : im;
  IMG[nome] = { im: fi, halo: sil(fi, pad, 'rgb(0,0,0)'), shadow: sil(fi, pad, inkA(SHADOW)), pad };
}

R = await (await fetch(Q.get('roteiro') || 'roteiro.json')).json();
try { const r = await fetch('tempos.json'); if (r.ok) TEMPOS = await r.json(); } catch (e) {}
const fotos = new Set(); R.cenas.forEach(c => (c.elementos || []).forEach(e => { if (e.tipo === 'foto' && e.arquivo) fotos.add(e.arquivo); }));
await Promise.all([...[...fotos].map(n => carregar(n, `imagens/${n}`, 9))]);
ASS = await carregarAssinatura();
await Promise.all([disp(60), mono(30), mono(30, 400), sans(44)].map(f => document.fonts.load(f)));
montar();
Object.assign(window, { render, DUR, EV, SCENES: SC.map(s => ({ i: s.i + 1, t0: +s.t0.toFixed(2), t1: +s.t1.toFixed(2) })) });
window.READY = true;
