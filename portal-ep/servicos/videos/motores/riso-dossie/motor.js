import { carregarAssinatura } from './_comum/assinatura.js';
// Motor Riso-Dossiê (protótipo, 27/11/2026). Um só código para todos os vídeos do estilo:
// o vídeo é descrito em roteiro.json (cenas com modelos), nunca programado à mão.
// Contrato Lemo: window.READY, window.render(t), window.DUR, window.EV. Desenha em 1080×1920 lógicos
// e escala para qualquer --size (rascunho 360×640, final 1080×1920).
const Q = new URLSearchParams(location.search);
const RASCUNHO = Q.has('rascunho');
const BLUE = '#2E4884', YEL = '#F7BE28', COR = '#EE6052', PAPER = '#F6F0E4', DESK = '#3b416f';
const LW = 1080, LH = 1920, SW = 960, SH = 1168, GLIDE = 1.0;

const cv = document.getElementById('c');
cv.width = innerWidth; cv.height = innerHeight;
const g = cv.getContext('2d');
const K = cv.width / LW;

// ── utilidades ──
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const seg = (t, a, b) => clamp((t - a) / (b - a), 0, 1);
const eio = x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
const eo = x => 1 - Math.pow(1 - x, 3);
const hash = n => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
function wrap(txt, font, maxW) {
  g.font = font; const out = []; let line = '';
  for (const w of String(txt).split(/\s+/)) {
    const tryL = line ? line + ' ' + w : w;
    if (g.measureText(tryL).width > maxW && line) { out.push(line); line = w; } else line = tryL;
  }
  if (line) out.push(line); return out;
}

// fonte que cabe: reduz o corpo até o texto caber na largura (nunca abaixo de 60% do tamanho pedido)
function caber(txt, peso, fam, max, maxW) {
  let px = max; g.font = `${peso} ${px}px ${fam}`;
  while (px > max * .6 && g.measureText(String(txt)).width > maxW) { px -= 2; g.font = `${peso} ${px}px ${fam}`; }
  return g.font;
}
// ── roteiro → linha do tempo ──
let R, SC = [], DUR = 0, EV = [];
function estimar(c) {
  const p = (c.fala || '').split(/\s+/).filter(Boolean).length;
  return Math.max(3.5, p / 2.6 + 1.6);                 // ~2,6 palavras/s de locução + respiro
}
let TEMPOS = null;                                       // tempos.json (gerado pelo ep_video.py a partir da voz)
const INICIO_VOZ = (i) => i ? GLIDE * .6 + .1 : .4;
function montar() {
  let t = 0;
  SC = R.cenas.map((c, i) => {
    const v = TEMPOS && TEMPOS[i];
    const dur = c.dur || (v ? INICIO_VOZ(i) + v + .7 : estimar(c));
    const s = { ...c, i, t0: t, t1: t + dur, dur, pos: posFolha(i), g: i ? GLIDE : 0 };
    t += dur; return s;
  });
  DUR = t;
  SC.forEach(eventos);
  // legendas: blocos de até 7 palavras distribuídos depois do deslize
  SC.forEach(s => {
    const w = (s.fala || '').split(/\s+/).filter(Boolean), blocos = [];
    const nb = Math.ceil(w.length / 7), tam = Math.ceil(w.length / Math.max(1, nb));   // blocos equilibrados, nunca uma palavra sozinha
    for (let k = 0; k < w.length; k += tam) blocos.push(w.slice(k, k + tam).join(' '));
    const v = TEMPOS && TEMPOS[s.i];
    const a = s.t0 + INICIO_VOZ(s.i), b = v ? a + v : s.t1 - .15;
    const tot = w.length || 1; let acc = 0;
    s.legs = blocos.map(txt => { const n0 = txt.split(' ').length, l0 = a + (b - a) * acc / tot; acc += n0; return { txt, t0: l0, t1: a + (b - a) * acc / tot }; });
    s.legs.forEach(l => EV.push({ t: +l.t0.toFixed(3), d: +(l.t1 - l.t0).toFixed(3), type: 'fala', txt: l.txt }));   // vira cues.json (a música abaixa)
  });
}
// Eventos de som, no vocabulário de comum/SOM.md: folha, marca, caneta, carimbo, digitar, tique, fim (+ fala, para as cues).
// Os tempos repetem os das funções de desenho abaixo: mudou um, mude o outro.
function eventos(s) {
  const T = x => +(s.t0 + s.g + x).toFixed(3), e = (x, type, o = {}) => EV.push({ t: T(x), type, ...o });
  if (s.i) EV.push({ t: +s.t0.toFixed(3), d: GLIDE, type: 'folha' });
  if (s.tipo === 'lei') wrap(s.trecho || '', '700 42px Cour', SW - 160).forEach((l, k) => {
    if ((s.destaque || []).some(w => l.toLowerCase().includes(w.toLowerCase()))) e(.6 + k * .5, 'marca', { d: .5 });
  });
  if (s.tipo === 'lista') (s.itens || []).slice(0, 7).forEach((x, k) => {
    const a = .5 + k * (s.ritmo || .55); e(a, 'digitar', { n: x.length, cps: Math.max(12, x.length / .35) });
    if (s.marcar === k) e(a + .8, 'caneta', { d: .6 });
  });
  if (s.tipo === 'numero') e(1.2, 'marca', { d: .5 });
  if (s.tipo === 'conta') { (s.linhas || []).forEach((x, k) => e(.4 + k * .7, 'digitar', { n: x.length, cps: 22 })); e(contaResultado(s), 'marca', { d: .5 }); }
  if (s.tipo === 'barra') { e(.4, 'folha', { d: .9 }); e(1.5, 'caneta', { d: .5 }); }
  if (s.tipo === 'divisao') { e(.3, 'tique'); e(1.0, 'folha', { d: .5 }); }
  const pl = planoPlenario(s);
  if (pl) pl.acende.forEach((x, k) => { if (k % 3 === 0) e(x, 'tique'); });
  if (s.carimbo) e(s.carimbo.em ?? s.dur * .6 - s.g, 'carimbo');
  if (s.tipo === 'encerramento') EV.push({ t: +s.t0.toFixed(3), type: 'fim' });
}
function posFolha(i) {                                  // cobra de 3 colunas sobre a mesa
  const row = Math.floor(i / 3), col0 = i % 3, col = row % 2 ? 2 - col0 : col0;
  return [col * 1220, row * 1520];
}
function cenaEm(t) { for (const s of SC) if (t < s.t1) return s; return SC[SC.length - 1]; }

// ── materiais ──
let GRAO = [], PONTOS;
function preparar() {
  for (let k = 0; k < 4; k++) {                         // 4 telhas de grão, trocadas "em dois"
    const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
    const im = x.createImageData(256, 256);
    for (let p = 0; p < im.data.length; p += 4) { const v = 228 + hash(p * .37 + k * 91) * 27; im.data[p] = im.data[p + 1] = im.data[p + 2] = v; im.data[p + 3] = 255; }
    x.putImageData(im, 0, 0); GRAO.push(g.createPattern(c, 'repeat'));
  }
  const c = document.createElement('canvas'); c.width = c.height = 12; const x = c.getContext('2d');
  x.fillStyle = COR; x.beginPath(); x.arc(6, 6, 3.2, 0, 7); x.fill(); PONTOS = g.createPattern(c, 'repeat');
}
function registro(s, placa) {                           // desregistro fixo por folha, salta no carimbo
  const b = [[0, 0], [3, -2], [-3, 2.5]][placa];
  return [b[0] + (hash(s.i * 3 + placa) - .5) * 3, b[1] + (hash(s.i * 7 + placa) - .5) * 3];
}

// ── peças desenhadas (coordenadas da folha, origem no canto superior esquerdo) ──
function folha(s, lt) {
  const [ox, oy] = registro(s, 2);
  g.save(); if (s.tipo !== 'encerramento') g.rotate(((hash(s.i) - .5) * 2) * Math.PI / 180);
  g.fillStyle = PONTOS; g.globalAlpha = .55; g.fillRect(20 + ox, 24 + oy, SW, SH); g.globalAlpha = 1;   // sombra em retícula
  g.fillStyle = PAPER; g.fillRect(0, 0, SW, SH);
  g.fillStyle = DESK; for (const y of [300, 868]) { g.beginPath(); g.arc(40, y, 14, 0, 7); g.fill(); }  // furos
  g.fillStyle = BLUE; g.font = '700 30px Cour'; g.textBaseline = 'alphabetic';
  g.fillText(s.folha || `FL. ${String(s.i + 1).padStart(2, '0')}`, 80, 78);
  g.textAlign = 'right'; g.fillText(R.cabecalho || 'ESCOLA DO PARLAMENTO · DOSSIÊ', SW - 60, 78); g.textAlign = 'left';
  g.fillRect(80, 96, SW - 140, 3);
  ({ abertura, lei, lista, numero, comparacao, encerramento, conta, plenarioCena, barra, divisao }[s.tipo === 'plenario' ? 'plenarioCena' : s.tipo] || abertura)(s, lt);
  const pl = planoPlenario(s); if (pl) plenario(pl, lt);
  if (s.carimbo) carimbo(s, lt);
  g.restore();
}
function grego(x, y, w, n, lt, a0 = 0) {                // linhas de texto ilegível, honestas sobre o tamanho da lei
  g.fillStyle = BLUE; g.globalAlpha = .28;
  for (let k = 0; k < n; k++) { const ww = w * (k === n - 1 ? .55 : .85 + hash(k + x) * .15) * eo(seg(lt, a0 + k * .04, a0 + k * .04 + .3)); g.fillRect(x, y + k * 34, ww, 12); }
  g.globalAlpha = 1;
}
function abertura(s, lt) {
  const ap = eo(seg(lt, .1, .6));
  g.globalAlpha = ap; g.fillStyle = BLUE; g.font = '800 150px Bric';
  const T = wrap(s.titulo || '', '800 150px Bric', SW - 160); T.forEach((l, k) => g.fillText(l, 80, 360 + k * 150));
  g.font = '400 40px Cour'; const ys = 360 + (T.length - 1) * 150 + 110;
  wrap(s.sub || '', '400 40px Cour', SW - 160).forEach((l, k) => g.fillText(l, 80, ys + k * 52));
  g.globalAlpha = 1; grego(80, 940, SW - 160, 4, lt, .4);
}
function lei(s, lt) {
  g.fillStyle = BLUE; g.font = '700 32px Cour'; g.fillText((s.ref || '').toUpperCase(), 80, 180);
  grego(80, 230, SW - 160, 4, lt);
  const F = '700 42px Cour', L = wrap(s.trecho || '', F, SW - 160), y0 = 440, LH2 = 62;
  const alvo = (s.destaque || []).map(w => w.toLowerCase());
  g.font = F;
  L.forEach((l, k) => {                                  // marca-texto chega antes do olho
    let x = 80; const pal = l.split(' ');
    const fx = eo(seg(lt, .6 + k * .5, 1.1 + k * .5));
    pal.forEach(w => {
      const ww = g.measureText(w + ' ').width, limpo = w.toLowerCase().replace(/[.,;:]/g, '');
      if (alvo.some(a => limpo.includes(a))) { const [ox, oy] = registro(s, 1); g.fillStyle = YEL; g.fillRect(x - 4 + ox, y0 + k * LH2 - 34 + oy, (ww - 6) * fx, 46); }
      x += ww;
    });
    g.fillStyle = BLUE; g.globalAlpha = eo(seg(lt, .2 + k * .1, .5 + k * .1)); g.fillText(l, 80, y0 + k * LH2); g.globalAlpha = 1;
  });
  grego(80, y0 + L.length * LH2 + 40, SW - 160, 5, lt, .3);
}
function lista(s, lt) {
  g.fillStyle = BLUE; g.font = '800 84px Bric';
  wrap(s.titulo || '', '800 84px Bric', SW - 160).forEach((l, k) => g.fillText(l, 80, 230 + k * 90));
  const it = (s.itens || []).slice(0, 7), y0 = 420, passo = Math.min(110, 600 / Math.max(1, it.length));
  it.forEach((txt, k) => {
    const a = .5 + k * (s.ritmo || .55), p = seg(lt, a, a + .35); if (!p) return;
    g.fillStyle = BLUE; g.fillRect(80, y0 + k * passo - 26, 26, 26);
    g.font = caber(txt, 700, 'Cour', 40, SW - 210); const n = Math.ceil(txt.length * p);   // datilografado
    g.fillText(txt.slice(0, n), 130, y0 + k * passo);
    if (s.marcar === k && lt > a + .8) circulo(130 - 20, y0 + k * passo - 50, g.measureText(txt).width + 40, 70, seg(lt, a + .8, a + 1.4), s);
  });
}
function numero(s, lt) {
  const m = String(s.valor).match(/^([\d.,]+)(.*)$/), p = eo(seg(lt, .3, 1.5));   // "10%", "105.110", "9,5"
  let mostra = s.valor;
  if (m) { const n = parseFloat(m[1].replace(/\./g, '').replace(',', '.')), dec = (m[1].split(',')[1] || '').length;
    mostra = (n * p).toLocaleString('pt-BR', { minimumFractionDigits: dec, maximumFractionDigits: dec }) + m[2]; }
  const F = String(s.valor).length > 5 ? '800 210px Bric' : '800 300px Bric';
  g.fillStyle = BLUE; g.font = F; g.fillText(mostra, 80, 450);
  const [ox, oy] = registro(s, 1); g.fillStyle = YEL; g.fillRect(80 + ox, 500 + oy, (SW - 160) * eo(seg(lt, 1.2, 1.7)), 22);
  g.fillStyle = BLUE; g.font = '700 48px Cour'; wrap(s.rotulo || '', '700 48px Cour', SW - 160).forEach((l, k) => g.fillText(l, 80, 600 + k * 56));
  g.font = '400 36px Cour'; wrap(s.nota || '', '400 36px Cour', SW - 160).forEach((l, k) => g.fillText(l, 80, 720 + k * 48));
}
// conta datilografada: linhas aparecem uma a uma; o resultado vem grande, com marca-texto
function contaResultado(s) { return .4 + (s.linhas || []).length * .7 + .3; }
function conta(s, lt) {
  g.fillStyle = BLUE; g.font = '700 34px Cour'; g.fillText((s.titulo || '').toUpperCase(), 80, 180);
  grego(80, 210, SW - 160, 2, lt);
  (s.linhas || []).forEach((x, k) => {
    const a = .4 + k * .7, p = seg(lt, a, a + x.length / 22); if (!p) return;
    g.fillStyle = BLUE; g.font = caber(x, 700, 'Cour', 50, SW - 160); g.fillText(x.slice(0, Math.ceil(x.length * p)), 80, 360 + k * 80);
  });
  const r = contaResultado(s), y = 360 + (s.linhas || []).length * 80 + 140;
  if (lt > r) {
    g.font = caber(s.resultado || '', 800, 'Bric', 170, SW - 190); const w = g.measureText(s.resultado || '').width;
    const [ox, oy] = registro(s, 1); g.fillStyle = YEL; g.fillRect(70 + ox, y - 120 + oy, (w + 30) * eo(seg(lt, r, r + .5)), 150);
    g.fillStyle = BLUE; g.globalAlpha = eo(seg(lt, r - .1, r + .3)); g.fillText(s.resultado || '', 80, y); g.globalAlpha = 1;
    g.font = '700 44px Cour'; wrap(s.rotulo || '', '700 44px Cour', SW - 160).forEach((l, k) => g.fillText(l, 80, y + 80 + k * 52));
  }
}
// plenário: 55 quadrados de cantos arredondados em semicírculo; grupos acendem nas tintas do estilo (nunca cores de partido)
const TINTA = { azul: BLUE, amarelo: YEL, coral: COR };
function planoPlenario(s) {
  if (s._pl !== undefined) return s._pl;
  const P = s.tipo === 'plenario' ? s : (s.plenario ? (typeof s.plenario === 'object' ? s.plenario : { total: +s.plenario, grupos: [{ n: +s.plenario, tinta: 'azul' }] }) : null);
  if (!P) return (s._pl = null);
  const total = P.total || 55, cores = [], acende = [];
  let k = 0, t = P.acender_em ?? .6;
  const passo = P.passo ?? .05;
  for (const gr of (P.grupos || [])) for (let j = 0; j < gr.n && k < total; j++, k++) { cores.push(TINTA[gr.tinta] || BLUE); acende.push(t + k * passo); }
  const t2 = (P.sobras_em ?? t + k * passo + .8);
  let js = 0;                                            // sobras: uma a uma, mais devagar (rodadas da maior média)
  for (const gr of (P.sobras || [])) for (let j = 0; j < gr.n && k < total; j++, k++, js++) { cores.push(TINTA[gr.tinta] || BLUE); acende.push(t2 + js * (P.passo_sobras ?? .35)); }
  const y = s.tipo === 'plenario' ? 760 : (s.tipo === 'conta' ? 1095 : 1110), esc = s.tipo === 'plenario' ? 1 : .7;
  return (s._pl = { total, cores, acende, y, esc, legenda: [...(P.grupos || []), ...(P.sobras || [])].filter(g2 => g2.rotulo) });
}
function plenario(pl, lt) {
  const filas = 5, cx = SW / 2, cy = pl.y, porFila = []; let tot = 0;
  for (let f = 0; f < filas; f++) { const c = Math.round(pl.total * (7 + f * 2) / (filas * 7 + 20)); porFila.push(c); tot += c; }
  porFila[filas - 1] += pl.total - tot;
  const pos = [];
  const E = pl.esc || 1;
  porFila.forEach((m, f) => { const r = (170 + f * 52) * E; for (let j = 0; j < m; j++) { const a = Math.PI * (1 - (j + .5) / m); pos.push([cx + Math.cos(a) * r, cy - Math.sin(a) * r, a]); } });
  pos.sort((p, q) => q[2] - p[2]);                       // acende da esquerda para a direita, como num painel de votação
  pos.forEach(([x, y], k) => {
    const on = k < pl.cores.length && lt >= pl.acende[k], pop = on ? 1 + .35 * Math.exp(-(lt - pl.acende[k]) * 12) : 1;
    g.fillStyle = on ? pl.cores[k] : 'rgba(46,72,132,.18)';
    const q = 17 * E * pop; g.beginPath(); g.roundRect(x - q, y - q, 2 * q, 2 * q, 8 * E); g.fill();
  });
  g.font = '700 30px Cour'; let lx = 80; const ly = cy + 40 * E;
  pl.legenda.forEach(gr => { g.fillStyle = TINTA[gr.tinta] || BLUE; g.fillRect(lx, ly, 26, 26); g.fillStyle = BLUE; g.fillText(gr.rotulo, lx + 36, ly + 24); lx += 60 + g.measureText(gr.rotulo).width; });
}
function plenarioCena(s, lt) {
  g.fillStyle = BLUE; g.font = '800 84px Bric';
  wrap(s.titulo || '', '800 84px Bric', SW - 160).forEach((l, k) => g.fillText(l, 80, 230 + k * 90));
  g.font = '400 36px Cour'; wrap(s.nota || '', '400 36px Cour', SW - 160).forEach((l, k) => g.fillText(l, 80, 900 + k * 46));
}
// barra: um valor contra uma linha de referência; o que passa da linha fica em coral
function barra(s, lt) {
  g.fillStyle = BLUE; g.font = '800 72px Bric';
  wrap(s.titulo || '', '800 72px Bric', SW - 160).forEach((l, k) => g.fillText(l, 80, 210 + k * 80));
  const base = 1010, topo = 380, max = Math.max(s.valor, s.linha) * 1.08, h = v => (base - topo) * v / max;
  const p = eo(seg(lt, .4, 1.4)), hv = h(s.valor) * p, hl = h(s.linha), x = 330, w = 300;
  g.fillStyle = BLUE; g.fillRect(x, base - Math.min(hv, hl), w, Math.min(hv, hl));
  if (hv > hl) { const [ox, oy] = registro(s, 2); g.fillStyle = COR; g.fillRect(x + ox, base - hv + oy, w, hv - hl); }
  const pl = seg(lt, 1.5, 2.0); g.strokeStyle = BLUE; g.lineWidth = 5; g.setLineDash([18, 12]);
  g.beginPath(); g.moveTo(80, base - hl); g.lineTo(80 + (SW - 160) * pl, base - hl); g.stroke(); g.setLineDash([]);
  g.fillStyle = BLUE; g.font = '700 32px Cour';
  if (pl > .9) g.fillText(s.rotulo_linha || '', 80, base - hl - 16);
  g.font = '800 64px Bric'; g.fillText(Math.round(s.valor * p).toLocaleString('pt-BR'), x, base - hv - 24);
  g.font = '700 34px Cour'; wrap(s.rotulo || '', '700 34px Cour', SW - 160).forEach((l, k) => g.fillText(l, 80, base + 60 + k * 44));
  if (s.excedente && lt > 2.2 && hv > hl) { g.fillStyle = PAPER; g.font = caber(s.excedente, 700, 'Cour', 34, w - 30); g.textAlign = 'center'; g.fillText(s.excedente, x + w / 2, base - (hv + hl) / 2 + 12); g.textAlign = 'left'; }
}
// divisão: um item que se parte em dois rótulos
function divisao(s, lt) {
  g.fillStyle = BLUE; g.font = '800 84px Bric';
  wrap(s.titulo || '', '800 84px Bric', SW - 160).forEach((l, k) => g.fillText(l, 80, 230 + k * 90));
  const p = eio(seg(lt, 1.0, 1.6)), cx = SW / 2, cy = 640, L = 340, d = 190 * p;
  [[-1, YEL, s.partes?.[0]], [1, COR, s.partes?.[1]]].forEach(([sg, cor, rot]) => {
    g.save(); g.beginPath(); g.rect(sg < 0 ? cx - L / 2 - 400 : cx, cy - L / 2 - 10, L / 2 + 400, L + 20); g.clip();
    g.fillStyle = p > .05 ? cor : BLUE; g.globalAlpha = eo(seg(lt, .2, .5));
    g.beginPath(); g.roundRect(cx - L / 2 + sg * d, cy - L / 2, L, L, 40); g.fill(); g.restore();
    if (p > .8 && rot) { g.fillStyle = BLUE; g.font = '700 40px Cour'; g.textAlign = 'center'; g.fillText(rot, cx + sg * (L / 4 + d), cy + L / 2 + 70); g.textAlign = 'left'; }
  });
  g.globalAlpha = 1 - p; g.fillStyle = PAPER; g.font = '800 80px Bric'; g.textAlign = 'center'; g.fillText(s.item || '', cx, cy + 28); g.textAlign = 'left'; g.globalAlpha = 1;
}
function comparacao(s, lt) {
  g.fillStyle = BLUE; g.font = '800 72px Bric';
  wrap(s.titulo || '', '800 72px Bric', SW - 160).forEach((l, k) => g.fillText(l, 80, 220 + k * 80));
  [s.a, s.b].forEach((c, k) => {
    if (!c) return; const y = 420 + k * 330, p = eo(seg(lt, .4 + k * .8, 1 + k * .8));
    g.globalAlpha = p; g.strokeStyle = BLUE; g.lineWidth = 4; g.strokeRect(80, y, SW - 160, 280);
    g.fillStyle = BLUE; const R2 = (c.rotulo || '').toUpperCase(); g.font = caber(R2, 700, 'Cour', 36, SW - 220); g.fillText(R2, 110, y + 60);
    g.font = caber(c.valor || '', 800, 'Bric', 130, SW - 220); g.fillText(c.valor || '', 110, y + 210); g.globalAlpha = 1;
  });
}
// ── assinatura oficial (comum/MARCAS.md, _comum/identidade.json): por cima de todo efeito, sem inclinação, sem textura ──
let ASS = null;
function reguaLogos(alpha) {
  if (!ASS) return;
  const comP = ASS.parceiros.length > 0;                 // com parceiros: duas linhas, a caixa sobe
  ASS.desenhar(g, { x: 80, y: comP ? 1105 : 1140, w: SW - 160, h: comP ? 280 : 160, fundo: 'claro', alpha, fonte: '600 30px Jost' });
}
function encerramento(s, lt) {
  g.fillStyle = BLUE; g.font = '800 96px Bric';
  const T = wrap(s.titulo || '', '800 96px Bric', SW - 160); T.forEach((l, k) => g.fillText(l, 80, 280 + k * 104));
  g.font = '400 30px Cour';
  let yc = 280 + (T.length - 1) * 104 + 90; (s.creditos || []).forEach(l => wrap(l, '400 30px Cour', SW - 160).forEach(x => { g.fillText(x, 80, yc); yc += 42; }));
  g.fillStyle = BLUE; g.fillRect(80, SH - 300, SW - 160, 3);   // a régua de logos entra por cima, em reguaLogos()
}
function circulo(x, y, w, h, p, s) {                    // círculo de caneta, desenhado em ~0,6 s
  const [ox, oy] = registro(s, 2); g.strokeStyle = COR; g.lineWidth = 6; g.beginPath();
  for (let k = 0; k <= 60 * p; k++) { const a = -1.2 + k / 60 * Math.PI * 2.15, j = 1 + (hash(k) - .5) * .04; g.lineTo(x + w / 2 + ox + Math.cos(a) * w / 2 * j, y + h / 2 + oy + Math.sin(a) * h / 2 * j); }
  g.stroke();
}
function carimbo(s, lt) {
  const c = s.carimbo, em = c.em ?? s.dur * .6 - s.g, x = lt - em; if (x < 0) return;
  const esc = 1 + 1.4 * Math.exp(-x * 14), [ox, oy] = registro(s, 2);
  g.save(); g.translate(SW - 300 + ox, SH - 330 + oy); g.rotate(-.18); g.scale(esc, esc);
  g.globalAlpha = Math.min(1, x * 8) * .92; g.strokeStyle = COR; g.lineWidth = 10; g.font = '800 92px Bric';
  const w = g.measureText(c.texto).width + 60; g.strokeRect(-w / 2, -70, w, 120);
  g.fillStyle = COR; g.textAlign = 'center'; g.fillText(c.texto, 0, 22); g.restore();
}
function legenda(t, s) {
  if (Q.has('nosub')) return;
  const l = (s.legs || []).find(l => t >= l.t0 && t < l.t1); if (!l) return;
  g.font = '600 48px Jost'; const L = wrap(l.txt, '600 48px Jost', 860), h = L.length * 60 + 30, y = 1560;
  g.fillStyle = PAPER; g.fillRect(540 - 470, y, 940, h);
  g.fillStyle = BLUE; g.textAlign = 'center'; L.forEach((x, k) => g.fillText(x, 540, y + 62 + k * 60)); g.textAlign = 'left';
}

// ── quadro ──
function render(t) {
  t = clamp(t, 0, DUR - 1e-3);
  const s = cenaEm(t), ant = SC[s.i - 1], lt = t - s.t0 - s.g;
  let [cx, cy] = s.pos, z = 1;
  if (ant && t < s.t0 + s.g) {                           // deslize de folha a folha, com zoom que mergulha a 0,86
    const p = eio(seg(t, s.t0, s.t0 + s.g)); cx = ant.pos[0] + (s.pos[0] - ant.pos[0]) * p; cy = ant.pos[1] + (s.pos[1] - ant.pos[1]) * p;
    z = 1 - .14 * Math.sin(Math.PI * p);
  }
  g.setTransform(K, 0, 0, K, 0, 0);
  g.fillStyle = DESK; g.fillRect(0, 0, LW, LH);
  g.save(); g.translate(LW / 2, LH * .42); g.scale(z, z); g.translate(-cx, -cy);
  g.strokeStyle = 'rgba(238,96,82,.22)'; g.lineWidth = 2;                       // grade da base de corte
  for (let x = Math.floor((cx - 1400) / 390) * 390; x < cx + 1400; x += 390) { g.beginPath(); g.moveTo(x, cy - 2400); g.lineTo(x, cy + 2400); g.stroke(); }
  for (let y = Math.floor((cy - 2400) / 390) * 390; y < cy + 2400; y += 390) { g.beginPath(); g.moveTo(cx - 1400, y); g.lineTo(cx + 1400, y); g.stroke(); }
  for (const f of SC) {
    if (Math.abs(f.pos[0] - cx) > 1900 || Math.abs(f.pos[1] - cy) > 2300) continue;
    g.save(); g.translate(f.pos[0] - SW / 2, f.pos[1] - SH / 2);
    folha(f, f === s ? lt : (f.i < s.i ? 99 : -1)); g.restore();
  }
  g.restore();
  legenda(t, s);
  g.globalCompositeOperation = 'multiply'; g.fillStyle = GRAO[Math.floor(t * 6) % 4]; g.fillRect(0, 0, LW, LH);
  g.globalCompositeOperation = 'source-over';
  if (s.tipo === 'encerramento' && lt > .2) reguaLogos(eo(seg(lt, .2, .8)));
  if (RASCUNHO) {                                        // rascunho: cena e tempo queimados, para comentar "cena 4, 0:12"
    g.fillStyle = 'rgba(0,0,0,.65)'; g.fillRect(0, 0, LW, 70); g.fillStyle = '#fff'; g.font = '700 44px Cour';
    const mm = Math.floor(t / 60), ss = (t % 60).toFixed(1).padStart(4, '0');
    g.fillText(`CENA ${s.i + 1}/${SC.length} · ${s.tipo} · ${mm}:${ss}`, 24, 50);
  }
}

// ── partida ──
const arq = Q.get('roteiro') || 'roteiro.json';
R = await (await fetch(arq)).json();
try { const r = await fetch('tempos.json'); if (r.ok) TEMPOS = await r.json(); } catch (e) {}
await document.fonts.load('800 40px Bric'); await document.fonts.load('700 40px Cour');
await document.fonts.load('400 40px Cour'); await document.fonts.load('600 40px Jost');
ASS = await carregarAssinatura();
preparar(); montar();
Object.assign(window, { render, DUR, EV, INICIOS: SC.map(s => +(s.t0 + INICIO_VOZ(s.i)).toFixed(3)), SCENES: SC.map(s => ({ i: s.i + 1, tipo: s.tipo, t0: +s.t0.toFixed(2), t1: +s.t1.toFixed(2) })) });
render(0); window.READY = true;
