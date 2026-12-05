/* Desenho do certificado da Escola do Parlamento (frente e verso, A4 deitado).
   Usado em dois lugares: na prévia do portal de participantes e na página pública do certificado (/certificado/).
   Recebe o que foi gravado na emissão: {numero, codigo, nome, emitido_em, revogado, dados:{curso, tipo_atividade, carga_horaria,
   periodo, modalidade, programacao, frequencia, modelo:{titulo, texto, verso}, assinaturas:[{nome, cargo, assinatura}]}} */
(function(){
"use strict";
var MESES = ["janeiro","fevereiro","março","abril","maio","junho","julho","agosto","setembro","outubro","novembro","dezembro"];
function esc(s){ return String(s == null ? "" : s).replace(/[&<>"']/g, function(c){ return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]; }); }
function dataExtenso(iso){ var d = iso ? new Date(iso) : new Date(); var b = new Date(d.getTime() - 3 * 3600e3); return b.getUTCDate() + " de " + MESES[b.getUTCMonth()] + " de " + b.getUTCFullYear(); }
function num(v){ if(v == null || v === "") return ""; var n = Number(String(v).replace(",", ".")); return isFinite(n) ? String(n).replace(".", ",") : String(v); }
function campos(doc){
  var d = doc.dados || {};
  return {nome:doc.nome, curso:d.curso, tipo_atividade:d.tipo_atividade || "atividade", periodo:d.periodo, modalidade:d.modalidade,
    carga_horaria:num(d.carga_horaria), frequencia:d.frequencia != null && d.frequencia !== "" ? (/%$/.test(String(d.frequencia)) ? d.frequencia : num(d.frequencia) + "%") : "",
    data_emissao:dataExtenso(doc.emitido_em), numero:doc.numero};
}
/* troca {campo} pelo valor; {nome} e {curso} saem em destaque */
function preenche(texto, c){
  return esc(texto || "").replace(/\{([a-z_]+)\}/g, function(_, k){ var v = c[k]; if(v == null || v === "") return "<span class=\"cr-falta\">[" + k + "]</span>"; v = esc(v);
    return k === "nome" ? "<b class=\"cr-nome-t\">" + v + "</b>" : k === "curso" ? "<b>" + v + "</b>" : v; });
}
var CSS = "@page{size:A4 landscape;margin:0}" +
  ".cr-pg{width:297mm;height:210mm;box-sizing:border-box;background:#fff;color:#1C1E2B;position:relative;overflow:hidden;font-family:'Source Serif 4',Georgia,serif;page-break-after:always;break-after:page;margin:0 auto 10mm}" +
  ".cr-pg:last-child{page-break-after:auto;break-after:auto}" +
  ".cr-borda{position:absolute;inset:9mm;border:1.2mm solid #25336F;outline:.35mm solid #B7895A;outline-offset:-3mm}" +
  ".cr-in{position:absolute;inset:16mm 22mm 20mm;display:flex;flex-direction:column}" +
  ".cr-topo{display:flex;align-items:center;justify-content:space-between;gap:10mm}.cr-topo img.ep{height:17mm}.cr-topo .cm{display:flex;align-items:center;gap:3mm;font-family:'Source Sans 3',Arial,sans-serif;font-size:3.4mm;color:#25336F;font-weight:600;text-transform:uppercase;letter-spacing:.06em;text-align:right;line-height:1.25}.cr-topo .cm img{height:17mm}" +
  ".cr-tit{font-size:15mm;font-weight:600;color:#25336F;text-align:center;letter-spacing:.04em;margin:9mm 0 4mm;line-height:1}" +
  ".cr-fio{width:40mm;height:.6mm;background:#B7895A;margin:0 auto 8mm}" +
  ".cr-txt{font-size:5.6mm;line-height:1.55;text-align:center;max-width:225mm;margin:0 auto;flex:1}.cr-txt .cr-nome-t{display:block;font-size:9mm;color:#25336F;margin:2mm 0 3mm;font-weight:600}" +
  ".cr-data{text-align:center;font-family:'Source Sans 3',Arial,sans-serif;font-size:4mm;color:#5A6275;margin:4mm 0 6mm}" +
  ".cr-ass{display:flex;justify-content:center;gap:22mm;align-items:flex-end}.cr-ass>div{width:72mm;text-align:center;font-family:'Source Sans 3',Arial,sans-serif}" +
  ".cr-ass .img{height:17mm;display:flex;align-items:flex-end;justify-content:center}.cr-ass img{max-height:17mm;max-width:66mm}" +
  ".cr-ass .lin{border-top:.3mm solid #1C1E2B;margin-top:1mm;padding-top:1.6mm;font-size:3.9mm;font-weight:700}.cr-ass .car{font-size:3.3mm;color:#5A6275}" +
  ".cr-rod{position:absolute;left:22mm;right:22mm;bottom:12mm;display:flex;justify-content:space-between;font-family:'Source Sans 3',Arial,sans-serif;font-size:2.9mm;color:#5A6275}" +
  ".cr-verso .cr-in{inset:18mm 24mm 16mm}.cr-verso h2{font-size:7mm;color:#25336F;margin:0 0 5mm;font-weight:600}" +
  ".cr-prog{font-family:'Source Sans 3',Arial,sans-serif;font-size:4mm;line-height:1.5;white-space:pre-wrap;columns:2;column-gap:12mm;flex:1;overflow:hidden}" +
  ".cr-reg{display:flex;gap:6mm;align-items:stretch;border-top:.3mm solid #DCD6C8;padding-top:4mm;font-family:'Source Sans 3',Arial,sans-serif;font-size:3.3mm;color:#1C1E2B;line-height:1.4}.cr-reg canvas,.cr-reg img{width:24mm;height:24mm;flex:none}" +
  ".cr-reg-t{flex:1;min-width:0;display:flex;flex-direction:column;justify-content:space-between;gap:2.5mm}.cr-reg-g{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;gap:5mm}.cr-reg-g div{display:flex;flex-direction:column}" +
  ".cr-reg-g span,.cr-reg-l span{font-size:2.5mm;letter-spacing:.06em;text-transform:uppercase;color:#5A6275}.cr-reg-g b{font-size:3.6mm}.cr-reg-l{display:grid;grid-template-columns:1fr 1fr;gap:5mm;border-top:.25mm solid #ECE7DC;padding-top:2mm}.cr-reg-l span{display:block}" +
  ".cr-reg b{color:#25336F}.cr-falta{background:#FFE9A8;color:#7a4a00;padding:0 1mm;border-radius:1mm}" +
  ".cr-bg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;z-index:0}.cr-pg>*:not(.cr-bg){z-index:1}.cr-borda{z-index:1}" +
  ".cr-tab{width:100%;border-collapse:collapse;font-family:'Source Sans 3',Arial,sans-serif;font-size:3.6mm;line-height:1.35}.cr-tab th{background:#25336F;color:#fff;text-align:left;padding:1.6mm 2.2mm;font-weight:600}.cr-tab td{border-bottom:.25mm solid #DCD6C8;padding:1.5mm 2.2mm;vertical-align:top}.cr-tab tr:nth-child(even) td{background:rgba(37,51,111,.04)}" +
  ".cr-vimg{flex:1;display:flex;align-items:center;justify-content:center;overflow:hidden;min-height:0}.cr-vimg img{max-width:100%;max-height:100%;object-fit:contain}.cr-tabw{flex:1;overflow:hidden}" +
  ".cr-pt{width:100%;border-collapse:collapse;font-family:'Source Sans 3',Arial,sans-serif;line-height:1.3}.cr-pt th{background:#25336F;color:#fff;text-align:left;padding:1.3mm 2mm;font-weight:600}.cr-pt td{border-bottom:.25mm solid #DCD6C8;padding:1.1mm 2mm;vertical-align:top}" +
  ".cr-pt td.ch,.cr-pt th.ch{text-align:right;white-space:nowrap;width:14mm}.cr-pt tr.md td{background:rgba(37,51,111,.07);color:#25336F;font-weight:700;border-bottom:.3mm solid #25336F}.cr-pt tr.tot td{font-weight:700;border-bottom:0;border-top:.4mm solid #25336F}" +
  ".cr-pt .em{display:block;color:#5A6275;font-size:.86em;margin-top:.4mm}.cr-pt .tt{color:#5A6275;font-size:.88em}.cr-pw{flex:1;overflow:hidden;min-height:0}" +
  ".cr-ext{font-family:'Source Sans 3',Arial,sans-serif;font-size:3.2mm;line-height:1.4;margin:3mm 0 4mm;columns:2;column-gap:10mm}.cr-ext div{break-inside:avoid}.cr-ext b{color:#25336F}" +
  ".cr-rev{position:absolute;top:50%;left:50%;transform:translate(-50%,-50%) rotate(-18deg);font-family:'Source Sans 3',Arial,sans-serif;font-size:22mm;font-weight:800;color:rgba(163,38,28,.22);border:2mm solid rgba(163,38,28,.22);padding:2mm 8mm;white-space:nowrap}";
function tabela(t){
  var L = String(t || "").split(/\r?\n/).filter(function(l){ return l.trim(); }); if(!L.length) return "";
  var sep = L.some(function(l){ return l.indexOf("\t") >= 0; }) ? "\t" : "|";
  var R = L.map(function(l){ return l.split(sep).map(function(x){ return x.trim(); }); }).map(function(r){ if(sep === "|" && r[0] === "") r.shift(); if(sep === "|" && r[r.length - 1] === "") r.pop(); return r; }).filter(function(r){ return !r.every(function(x){ return /^:?-{2,}:?$/.test(x); }); });
  var n = Math.max.apply(null, R.map(function(r){ return r.length; })), cab = R.shift();
  var cel = function(r, tag){ var o = ""; for(var i = 0; i < n; i++) o += "<" + tag + ">" + esc(r[i] || "") + "</" + tag + ">"; return "<tr>" + o + "</tr>"; };
  return "<table class=\"cr-tab\"><thead>" + cel(cab, "th") + "</thead><tbody>" + R.map(function(r){ return cel(r, "td"); }).join("") + "</tbody></table>";
}
/* verso com o programa: disciplinas agrupadas por módulo, docentes com titulação, carga horária por disciplina e total.
   A letra diminui conforme o tamanho do programa; se mesmo assim não couber, o programa continua numa segunda folha de verso. */
function linhasPrograma(pg){
  var D = (pg && pg.disciplinas) || [], L = [], mod = null, md = null, temMod = D.some(function(x){ return x.modulo; }), temPer = D.some(function(x){ return x.periodo; });
  D.forEach(function(x){
    if(temMod && (x.modulo || "") !== mod){ mod = x.modulo || ""; md = {t:"md", nome:mod || "Outras disciplinas", ch:0}; L.push(md); }
    if(md) md.ch += Number(x.carga_horaria) || 0;
    L.push({t:"d", x:x, peso:1 + (pg.ementa && x.ementa ? Math.ceil(String(x.ementa).length / 120) : 0)});
  });
  return {L:L, temPer:temPer, total:D.reduce(function(a, x){ return a + (Number(x.carga_horaria) || 0); }, 0)};
}
function docentesTxt(ds){ return (ds || []).map(function(o){ return "<div>" + esc(o.nome) + (o.titulacao || o.instituicao ? " <span class=\"tt\">· " + esc([o.titulacao, o.instituicao].filter(Boolean).join(", ")) + "</span>" : "") + "</div>"; }).join(""); }
/* altura estimada (mm) de cada linha da tabela, para escolher a letra e decidir se o programa precisa de outra folha */
function alturaLinha(l, f, pg, temPer){
  var lh = f * 1.32, cpm = 1 / (0.5 * f), colD = (temPer ? 104 : 124) * cpm, colO = 80 * cpm;
  if(l.t === "md") return lh + 2.6;
  var x = l.x, ld = Math.ceil(String(x.nome || "").length / colD) || 1, le = pg.ementa && x.ementa ? Math.ceil(String(x.ementa).length / (colD / 0.86)) * 0.86 : 0;
  var lo = (x.docentes || []).reduce(function(a, o){ return a + Math.max(1, Math.ceil((String(o.nome || "").length + String(o.titulacao || "").length * 0.88 + String(o.instituicao || "").length * 0.88 + 3) / colO)); }, 0);
  return Math.max(ld + le, lo, 1) * lh + 2.3;
}
function paginasPrograma(pg){
  var P = linhasPrograma(pg), L = P.L, ext = (pg.extras || []).filter(function(e){ return e && (e.rotulo || e.valor); });
  var cheia = 176 - 16 - 10, extH = ext.length ? Math.ceil(ext.length / 2) * 4.6 + 7 : 0, ultima = 176 - 16 - 33 - extH;
  var soma = function(ls, f){ return ls.reduce(function(a, l){ return a + alturaLinha(l, f, pg, P.temPer); }, 0) + 2 * (f * 1.32 + 2.6); };
  var fonte = [3.6, 3.2, 2.85, 2.6].filter(function(f){ return soma(L, f) <= ultima; })[0], pags;
  if(fonte) pags = [L];
  else { /* não cabe numa folha: volta à letra média enche as primeiras folhas e deixa na última uma parte razoável, nunca uma linha sozinha */
    fonte = 2.85; pags = []; var resto = L.slice(), tot = soma(L, fonte), n = 1 + Math.ceil(Math.max(tot - ultima, 0) / cheia), ultimaParte = Math.min(ultima, Math.max(ultima * 0.4, tot - cheia * (n - 1))), alvo = Math.min(cheia, (tot - ultimaParte) / (n - 1) * 1.04);
    while(soma(resto, fonte) > ultima){ var pag = [], h = 2 * (fonte * 1.32 + 2.6);
      while(resto.length > 1){ var a = alturaLinha(resto[0], fonte, pg, P.temPer); if(h + a > alvo && pag.length) break; h += a; pag.push(resto.shift()); }
      if(pag.length && pag[pag.length - 1].t === "md") resto.unshift(pag.pop());
      if(!pag.length) break; pags.push(pag); }
    pags.push(resto); }
  var nc = P.temPer ? 4 : 3, cab = "<thead><tr><th>Disciplina</th><th>Docente(s)</th>" + (P.temPer ? "<th>Data(s)</th>" : "") + "<th class=\"ch\">CH</th></tr></thead>";
  var linha = function(l){
    if(l.t === "md") return "<tr class=\"md\"><td colspan=\"" + (nc - 1) + "\">" + esc(l.nome) + "</td><td class=\"ch\">" + num(l.ch) + " h</td></tr>";
    var x = l.x; return "<tr><td>" + esc(x.nome) + (pg.ementa && x.ementa ? "<span class=\"em\">" + esc(x.ementa) + "</span>" : "") + "</td><td>" + docentesTxt(x.docentes) + "</td>" + (P.temPer ? "<td>" + esc(x.periodo || "") + "</td>" : "") + "<td class=\"ch\">" + (x.carga_horaria != null && x.carga_horaria !== "" ? num(x.carga_horaria) + " h" : "") + "</td></tr>"; };
  return pags.map(function(pl, i){ var ult = i === pags.length - 1;
    return "<div class=\"cr-pw\"><table class=\"cr-pt\" style=\"font-size:" + fonte + "mm\">" + cab + "<tbody>" + pl.map(linha).join("") +
      (ult ? "<tr class=\"tot\"><td colspan=\"" + (nc - 1) + "\">Carga horária total</td><td class=\"ch\">" + num(P.total) + " h</td></tr>" : "") + "</tbody></table>" +
      (ult ? "" : "<div class=\"cr-ext\" style=\"columns:1\"><i>continua na próxima página</i></div>") +
      (ult && ext.length ? "<div class=\"cr-ext\">" + ext.map(function(e){ return "<div><b>" + esc(e.rotulo || "") + ":</b> " + esc(e.valor || "") + "</div>"; }).join("") + "</div>" : "") + "</div>"; });
}
function html(doc, op){
  op = op || {}; var d = doc.dados || {}, m = d.modelo || {}, c = campos(doc), ass = (d.assinaturas || []).slice(0, 3);
  var base = op.base || "", url = op.validarUrl || "";
  var rev = doc.revogado ? "<div class=\"cr-rev\">REVOGADO</div>" : "";
  var bgF = m.fundo_frente ? "<img class=\"cr-bg\" src=\"" + esc(m.fundo_frente) + "\" alt=\"\">" : "", bgV = m.fundo_verso ? "<img class=\"cr-bg\" src=\"" + esc(m.fundo_verso) + "\" alt=\"\">" : "";
  var bordaF = m.fundo_frente && m.moldura === false ? "" : "<div class=\"cr-borda\"></div>", bordaV = (m.fundo_verso || m.fundo_frente) && m.moldura === false ? "" : "<div class=\"cr-borda\"></div>";
  var frente = "<section class=\"cr-pg\">" + bgF + bordaF + rev + "<div class=\"cr-in\">" +
    "<div class=\"cr-topo\"><img class=\"ep\" src=\"" + base + (window.INSTITUICAO && INSTITUICAO.logo || "/ep-logo.svg") + "\" alt=\"" + esc(window.INSTITUICAO && INSTITUICAO.nome || "Escola Exemplo") + "\"><div class=\"cm\"><span>" + esc(window.INSTITUICAO && INSTITUICAO.orgao || "Órgão exemplo") + "</span><img src=\"" + base + (window.INSTITUICAO && INSTITUICAO.brasao || "/certificado/brasao.svg") + "\" alt=\"\"></div></div>" +
    "<div class=\"cr-tit\">" + esc(m.titulo || "Certificado") + "</div><div class=\"cr-fio\"></div>" +
    "<div class=\"cr-txt\">" + preenche(m.texto, c) + "</div>" +
    "<div class=\"cr-data\">São Paulo, " + esc(c.data_emissao) + ".</div>" +
    "<div class=\"cr-ass\">" + ass.map(function(a){ return "<div><div class=\"img\">" + (a.assinatura ? "<img src=\"" + esc(a.assinatura) + "\" alt=\"Assinatura de " + esc(a.nome) + "\">" : "") + "</div><div class=\"lin\">" + esc(a.nome) + "</div><div class=\"car\">" + esc(a.cargo) + "</div></div>"; }).join("") + "</div>" +
    "</div><div class=\"cr-rod\"><span>" + (doc.numero ? "Certificado nº " + esc(doc.numero) : "Prévia, sem número") + "</span><span>" + (doc.codigo ? "Código de validação " + esc(doc.codigo) : "") + "</span></div></section>";
  if(m.verso === false) return frente;
  var vt = d.verso_tipo || "texto", pg = d.programa && d.programa.disciplinas && d.programa.disciplinas.length && (vt === "programa" || d.modulo) ? d.programa : null;
  if(vt === "programa" && !pg) vt = "texto";
  var paginas = pg ? paginasPrograma(pg) : null, meio = pg ? paginas[paginas.length - 1] : vt === "imagem" && d.verso_imagem ? "<div class=\"cr-vimg\"><img src=\"" + esc(d.verso_imagem) + "\" alt=\"Programação\"></div>"
    : vt === "tabela" && d.programacao ? "<div class=\"cr-tabw\">" + tabela(d.programacao) + "</div>"
    : "<div class=\"cr-prog\">" + (d.programacao ? esc(d.programacao) : "<span class=\"cr-falta\">[programação]</span>") + "</div>";
  var extra = pg ? paginas.slice(0, -1).map(function(p){ return "<section class=\"cr-pg cr-verso\">" + bgV + bordaV + rev + "<div class=\"cr-in\"><h2>" + esc(d.curso || "") + "</h2>" + p + "</div></section>"; }).join("") : "";
  if(pg && paginas.length > 1) meio = "<h2 style=\"font-size:4.5mm\">" + esc(d.curso || "") + " (continuação)</h2>" + meio;
  var verso = "<section class=\"cr-pg cr-verso\">" + bgV + bordaV + rev + "<div class=\"cr-in\">" + (vt === "imagem" && d.verso_imagem || (pg && paginas.length > 1) ? "" : "<h2>" + esc(d.curso || "") + "</h2>") + meio +
    "<div class=\"cr-reg\">" + (doc.codigo ? "<canvas class=\"cr-qr\" data-url=\"" + esc(url) + "\"></canvas>" : "") + "<div class=\"cr-reg-t\"><div class=\"cr-reg-g\">" +
    [["Carga horária", c.carga_horaria ? c.carga_horaria + " horas" : ""], ["Realização", c.periodo], ["Modalidade", c.modalidade], ["Frequência", c.frequencia]].filter(function(x){ return x[1]; })
      .map(function(x){ return "<div><span>" + x[0] + "</span><b>" + esc(x[1]) + "</b></div>"; }).join("") + "</div><div class=\"cr-reg-l\">" +
    (doc.numero ? "<div><span>Registro</span>Certificado nº <b>" + esc(doc.numero) + "</b>, emitido pela Escola do Parlamento da Câmara Municipal de São Paulo em " + esc(c.data_emissao) + ".</div>" : "<div><span>Registro</span>Prévia: o número e o código saem na emissão.</div>") +
    (doc.codigo ? "<div><span>Autenticidade</span>Acesse " + esc(url.replace(/^https?:\/\//, "").split("?")[0]) + " e informe o código <b>" + esc(doc.codigo) + "</b>, ou leia o QR code.</div>" : "") +
    "</div></div>"
    "</div></div></section>";
  return frente + extra + verso;
}
/* desenha os QR codes depois de o HTML entrar na página (precisa do qrious.js) */
function qr(raiz){ if(!window.QRious) return; Array.prototype.forEach.call((raiz || document).querySelectorAll("canvas.cr-qr"), function(cv){ if(!cv.dataset.url) return; try{ new window.QRious({element:cv, value:cv.dataset.url, size:300, level:"M", foreground:"#25336F"}); }catch(e){} }); }
window.CertRender = {tabela:tabela, html:html, css:CSS, qr:qr, campos:campos, dataExtenso:dataExtenso, esc:esc};
})();
