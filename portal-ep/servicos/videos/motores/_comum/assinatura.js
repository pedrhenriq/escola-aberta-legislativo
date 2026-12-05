// Assinatura final comum a todos os motores (regras em ../../comum/MARCAS.md, números em identidade.json).
// Linha de baixo: Escola + Câmara (horizontal), na mesma linha. Linha de cima: parceiros, quando houver.
// A Câmara é a referência: todo outro logo fica com 70% da largura dela, sem passar de 70% da altura.
// Uso no motor:
//   import { carregarAssinatura } from './_comum/assinatura.js';
//   const ASS = await carregarAssinatura();            // lê identidade, marcas e assets/parceiros/parceiros.json
//   ASS.desenhar(ctx, { x, y, w, h, fundo: 'claro', alpha });   // dentro da caixa (coordenadas 1080×1920)

const PAPEL = '#F6F0E4', AZUL = '#2E4884';

async function imagem(src) {
  const im = new Image(); im.src = src;
  try { await im.decode(); return im; } catch (e) { return null; }
}

async function json(src, padrao) {
  try { const r = await fetch(src); if (r.ok) return await r.json(); } catch (e) { /* sem arquivo: padrão */ }
  return padrao;
}

export async function carregarAssinatura() {
  const ID = await json('_comum/identidade.json', {});
  const A = Object.assign({ camara_largura_px: 420, outros_logos_fracao: 0.7, espaco_entre_logos_fracao_da_camara: 0.3 }, ID.assinatura || {});
  const M = {};
  for (const n of ['camara_h_cor', 'camara_h_neg', 'ep_cor', 'ep_neg']) M[n] = await imagem(`_comum/marcas/${n}.png`);
  const lista = await json('assets/parceiros/parceiros.json', []);
  const parceiros = [];
  for (const p of lista) {
    if (p.status === 'não usar') continue;
    const item = { nome: p.nome, texto: p.status === 'escrever o nome' || !p.arquivo };
    if (!item.texto) {
      item.claro = p.fundo === 'escuro' ? null : await imagem(p.arquivo);
      item.escuro = p.arquivo_fundo_escuro ? await imagem(p.arquivo_fundo_escuro) : (p.fundo === 'escuro' ? await imagem(p.arquivo) : null);
      item.max = p.largura_max_px || 9999;
      if (!item.claro && !item.escuro) item.texto = true;
    }
    parceiros.push(item);
  }

  // cabe uma imagem numa caixa sem esticar
  const caber = (im, w, h) => { let ew = w, eh = ew * im.height / im.width; if (eh > h) { eh = h; ew = eh * im.width / im.height; } return [ew, eh]; };

  function desenhar(g, { x, y, w, h, fundo = 'claro', alpha = 1, fonte = '600 30px Jost' }) {
    const claro = fundo !== 'escuro';
    const C = claro ? M.camara_h_cor : M.camara_h_neg, E = claro ? M.ep_cor : M.ep_neg;
    if (!C || !E) return;
    g.save(); g.globalAlpha = alpha;
    const temP = parceiros.length > 0;
    // largura da Câmara: a da identidade, reduzida se a caixa não comporta as duas linhas
    let cw = A.camara_largura_px, ch = cw * C.height / C.width, H = ch * A.espaco_entre_logos_fracao_da_camara;
    const alturaTotal = c => { const chh = c * C.height / C.width; return chh + (temP ? chh * A.outros_logos_fracao + chh * A.espaco_entre_logos_fracao_da_camara : 0); };
    while (cw > 300 && alturaTotal(cw) > h) cw -= 10;        // 300 px: mínimo legível da horizontal
    ch = cw * C.height / C.width; H = ch * A.espaco_entre_logos_fracao_da_camara;
    const ow = cw * A.outros_logos_fracao, oh = ch * A.outros_logos_fracao;
    const [ew, eh] = caber(E, ow, oh);
    const yBase = y + h - ch;                                 // linha de baixo encostada no fim da caixa
    const tot = ew + H + cw, x0 = x + (w - tot) / 2;
    g.drawImage(E, x0, yBase + (ch - eh) / 2, ew, eh);
    g.drawImage(C, x0 + ew + H, yBase, cw, ch);
    if (temP) {
      // parceiros: cada um com 70% da Câmara; se a linha não cabe, todos encolhem por igual
      const dims = parceiros.map(p => {
        if (p.texto) { g.font = fonte; return [Math.min(g.measureText(p.nome).width, ow * 1.4), oh * .45]; }
        const im = claro ? (p.claro || p.escuro) : (p.escuro || p.claro);
        const [a, b] = caber(im, Math.min(ow, p.max), oh); return [a, b];
      });
      const larg = dims.reduce((s, d) => s + d[0], 0) + H * (dims.length - 1);
      const k = Math.min(1, w / larg);
      let xp = x + (w - larg * k) / 2; const yp = yBase - H - oh * k;
      parceiros.forEach((p, i) => {
        const [pw, ph] = dims[i].map(v => v * k), yy = yp + (oh * k - ph) / 2;
        if (p.texto) {
          g.fillStyle = claro ? AZUL : PAPEL; g.font = fonte; g.textBaseline = 'middle';
          g.fillText(p.nome, xp, yp + oh * k / 2, pw); g.textBaseline = 'alphabetic';
        } else {
          const im = claro ? (p.claro || p.escuro) : (p.escuro || p.claro);
          const caixa = claro ? !p.claro : !p.escuro;          // só tem a versão do outro fundo: caixa lisa atrás
          if (caixa) { g.fillStyle = claro ? AZUL : PAPEL; g.fillRect(xp - 12, yy - 12, pw + 24, ph + 24); }
          g.drawImage(im, xp, yy, pw, ph);
        }
        xp += pw + H * k;
      });
    }
    g.restore();
  }
  return { desenhar, parceiros, identidade: ID };
}
