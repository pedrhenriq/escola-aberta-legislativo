// Avaliação e avisos aos alunos, dentro do portal de participantes (20/11/2026).
// Avaliação: formulário padronizado (/avaliacao/modelo.js), aberto por um link próprio de cada atividade, sem login.
// Avisos: lembrete, link do encontro on-line, convite para a avaliação ou mensagem livre, para inscritos ou presentes,
// gerados como e-mails para o Outlook (lotes com cópia oculta), com o mesmo leiaute.
// O Mutirão recebe o resumo da avaliação (na iniciativa ligada à atividade do Sympla) e o registro dos avisos.
// Usa do index.html: SB, app, esc, dt, mil, todas, EU, mascara; de certificados.js: janela, fechaJanela; de mailing.js: mlLS, mlOk.
"use strict";
const AV = { ev: null, tipo: "lembrete", quem: "inscritos" };
const avUrl = c => location.origin + "/avaliacao/?f=" + encodeURIComponent(c);
const avNum = n => String(Math.round(n * 10) / 10).replace(".", ",");
const avHora = ts => { const m = String(ts || "").match(/T(\d{2}):(\d{2})/) || String(ts || "").match(/ (\d{2}):(\d{2})/); return m && m[1] + m[2] !== "0000" ? (+m[1]) + "h" + (m[2] === "00" ? "" : m[2]) : ""; };

async function telaAvisosLista() {
  app.innerHTML = `<h1>Avaliação e avisos</h1><div class="sub">Formulário de avaliação padronizado e avisos por e-mail para quem se inscreveu. Escolha a atividade.</div>
    <input id="aq" type="search" placeholder="Nome da atividade" style="width:100%;margin:12px 0"><div id="al"><div class="vazio">Carregando…</div></div>`;
  const lista = async termo => { const box = document.getElementById("al");
    try { let q = SB.from("part_resumo_evento").select("evento_id,nome,inicio,tipo,encontros,realizados,inscritos,presentes").order("inicio", { ascending: false }).limit(50);
      if (termo && termo.length >= 3) termo.split(/\s+/).forEach(t => q = q.ilike("nome", `%${t}%`)); else q = q.lte("inicio", new Date(Date.now() + 90 * 864e5).toISOString().slice(0, 10));
      const { data, error } = await q; if (error) throw error; const ids = (data || []).map(e => e.evento_id);
      const fo = ids.length ? await SB.from("aval_formularios").select("evento_id,aberto").in("evento_id", ids) : { data: [] };
      const F = Object.fromEntries((fo.data || []).map(x => [x.evento_id, x]));
      box.innerHTML = (data || []).length ? `<div class="cartao" style="padding:0"><table><tbody>${data.map(e => `<tr class="clic" data-aev="${esc(e.evento_id)}"><td><b>${esc(e.nome)}</b><div class="sub">${dt(e.inicio)} · ${esc(e.tipo || "")} · ${mil(e.inscritos)} inscritos · ${mil(e.presentes)} presentes</div></td>
        <td style="text-align:right;white-space:nowrap">${F[e.evento_id] ? (F[e.evento_id].aberto ? `<span class="tag ok">avaliação aberta</span>` : `<span class="tag cinza">avaliação fechada</span>`) : ""}</td></tr>`).join("")}</tbody></table></div>` : `<div class="cartao vazio">Nenhuma atividade.</div>`;
      box.querySelectorAll("[data-aev]").forEach(tr => tr.onclick = () => location.hash = "#/avisos/" + encodeURIComponent(tr.dataset.aev));
    } catch (e) { box.innerHTML = `<div class="cartao">${esc(e.message || e)}</div>`; } };
  let t; const q = document.getElementById("aq"); q.oninput = () => { clearTimeout(t); t = setTimeout(() => lista(q.value.trim()), 300); }; lista("");
}

async function telaAvisos(ev) {
  /* aviso de alteração vindo do Mutirão (20/11/2026): #/avisos/<evento>?alt=<texto em base64url> */
  if (String(ev).includes("?alt=")) { const [e0, q0] = String(ev).split("?alt="); ev = e0;
    try { AV.alt = decodeURIComponent(escape(atob(q0.replace(/-/g, "+").replace(/_/g, "/")))); AV.tipo = "alteracao"; AV.msg = null; } catch (_) {} }
  app.innerHTML = `<button class="link" onclick="location.hash='#/avisos'">← atividades</button><div id="av" style="margin-top:6px"><div class="vazio">Carregando…</div></div>`;
  let E, F, R, enc;
  try { const [a, b, c, d] = await Promise.all([SB.from("part_eventos").select("id,nome,inicio,fim,tipo,modalidade,local,url").eq("id", ev).maybeSingle(), SB.from("aval_formularios").select("*").eq("evento_id", ev).maybeSingle(),
      SB.from("aval_respostas").select("respostas,email,em").eq("evento_id", ev).order("em"), SB.from("part_encontros").select("data,titulo").eq("evento_id", ev).order("data")]);
    if (a.error) throw a.error; if (b.error) throw b.error; E = a.data; F = b.data; R = c.data || []; enc = d.data || []; if (!E) throw new Error("Atividade não encontrada.");
  } catch (e) { return document.getElementById("av").innerHTML = `<div class="cartao">${esc(e.message || e)}<div class="sub">Se a mensagem fala de aval_formularios, falta rodar o avaliacao.sql no Supabase.</div></div>`; }
  AV.ev = ev; AV.E = E; AV.F = F; AV.R = R; AV.enc = enc;
  document.getElementById("av").innerHTML = `<h1>${esc(E.nome)}</h1><div class="sub">${dt(E.inicio)}${avHora(E.inicio) ? " · " + avHora(E.inicio) : ""} · ${esc(E.tipo || "")}${E.local ? " · " + esc(E.local) : ""}${enc.length > 1 ? ` · ${enc.length} encontros` : ""}</div>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,440px),1fr));gap:14px;margin-top:12px">
      <div class="cartao" id="avf">${blocoForm()}</div><div class="cartao" id="ava">${blocoAvisos()}</div></div>
    <h2>Resultados da avaliação</h2><div id="avr">${blocoResultados()}</div>`;
  ligaAvisos();
}
function blocoForm() {
  const F = AV.F; if (!F) return `<h2 style="margin-top:0">Avaliação</h2><div class="sub">Esta atividade ainda não tem formulário. Ele usa as perguntas padronizadas da Escola (nota geral, conteúdo, condução, organização, uso do que foi visto, recomendação de 0 a 10, como soube da atividade e três perguntas abertas), e você pode acrescentar até 3 perguntas próprias.</div><p><button id="afcria">Criar o formulário</button></p>`;
  const ex = F.extras || [];
  return `<h2 style="margin-top:0">Avaliação ${F.aberto ? `<span class="tag ok">aberta</span>` : `<span class="tag cinza">fechada</span>`}</h2>
    <div class="sub">Link para os participantes (sem login, respostas anônimas):</div>
    <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:6px 0"><code style="font-size:13px;word-break:break-all">${esc(avUrl(F.codigo))}</code><button class="sec peq" id="afcopia">Copiar</button><button class="sec peq" id="afqr">QR code</button></div>
    <div style="display:flex;gap:12px;flex-wrap:wrap;align-items:end;margin-top:8px"><label class="sub">Recebe respostas até<br><input type="date" id="affim" value="${esc(F.fecha_em || "")}"></label>
      <button class="sec" id="afabre">${F.aberto ? "Fechar o formulário" : "Reabrir o formulário"}</button></div>
    <div class="sub" style="margin-top:10px">Perguntas próprias desta atividade (até 3), depois das padronizadas:</div>
    ${[0, 1, 2].map(i => `<div style="display:flex;gap:6px;margin-top:6px"><input data-afx="${i}" value="${esc((ex[i] || {}).texto || "")}" placeholder="Pergunta ${i + 1} (opcional)" style="flex:1"><select data-aft="${i}"><option value="escala" ${(ex[i] || {}).tipo !== "texto" ? "selected" : ""}>nota de 1 a 5</option><option value="texto" ${(ex[i] || {}).tipo === "texto" ? "selected" : ""}>resposta aberta</option></select></div>`).join("")}
    <div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap"><button class="sec peq" id="afsalva">Salvar perguntas e prazo</button><a class="sub" href="${esc(avUrl(F.codigo))}" target="_blank" rel="noopener">ver o formulário</a></div>
    ${AV.R.length ? `<div class="sub" style="margin-top:6px">Já há respostas: mudar as perguntas próprias não apaga as respostas dadas.</div>` : ""}`;
}
function resumoAval() {
  const R = AV.R.map(r => r.respostas || {}), Q = (window.AVAL_MODELOS[(AV.F || {}).modelo] || window.AVAL_MODELOS["padrao-2026"]).concat((AV.F || {}).extras || []);
  const out = { n: R.length, notas: {}, nps: null, canal: {}, abertas: {} };
  Q.forEach(q => { const v = R.map(r => r[q.k]).filter(x => x != null && x !== "");
    if (q.tipo === "escala" && v.length) out.notas[q.k] = { texto: q.texto, media: v.reduce((a, b) => a + +b, 0) / v.length, n: v.length, dist: [1, 2, 3, 4, 5].map(i => v.filter(x => +x === i).length) };
    else if (q.tipo === "nps" && v.length) { const p = v.filter(x => x >= 9).length, d = v.filter(x => x <= 6).length; out.nps = { valor: Math.round((p - d) / v.length * 100), n: v.length, p, d }; }
    else if (q.tipo === "escolha") v.forEach(x => out.canal[x] = (out.canal[x] || 0) + 1);
    else if (q.tipo === "texto" && v.length) out.abertas[q.k] = { texto: q.texto, lista: v }; });
  return out;
}
function blocoResultados() {
  if (!AV.F) return `<div class="cartao vazio">Crie o formulário para começar a receber respostas.</div>`;
  const S = resumoAval(); if (!S.n) return `<div class="cartao vazio">Nenhuma resposta ainda.</div>`;
  const barra = (v, max) => `<span style="display:inline-block;height:9px;width:${Math.round(120 * v / Math.max(max, 1))}px;background:var(--azul);border-radius:3px;vertical-align:middle"></span>`;
  const can = Object.entries(S.canal).sort((a, b) => b[1] - a[1]), maxc = Math.max(1, ...can.map(x => x[1]));
  return `<div class="cartao"><div style="display:flex;gap:18px;flex-wrap:wrap;align-items:baseline"><div><b style="font-size:26px">${mil(S.n)}</b> <span class="sub">resposta(s)</span></div>
      ${S.notas.geral ? `<div><b style="font-size:26px">${avNum(S.notas.geral.media)}</b> <span class="sub">nota geral (de 1 a 5)</span></div>` : ""}
      ${S.nps ? `<div><b style="font-size:26px">${S.nps.valor}</b> <span class="sub">índice de recomendação (de −100 a 100)</span></div>` : ""}<span style="flex:1"></span>
      <button class="sec peq" id="arcsv">Baixar respostas (CSV)</button><button class="peq" id="armut">Levar para a Memória do Mutirão</button></div>
    <table style="margin-top:10px"><tbody>${Object.values(S.notas).map(x => `<tr><td>${esc(x.texto)}</td><td style="white-space:nowrap;text-align:right"><b>${avNum(x.media)}</b> <span class="sub">(${x.n})</span></td><td class="sub" style="white-space:nowrap">${x.dist.map((c, i) => `${i + 1}: ${c}`).join(" · ")}</td></tr>`).join("")}</tbody></table>
    ${S.nps ? `<div class="sub" style="margin-top:6px">Recomendação: ${S.nps.p} nota 9 ou 10 · ${S.nps.n - S.nps.p - S.nps.d} nota 7 ou 8 · ${S.nps.d} nota até 6 (índice = % de 9–10 menos % de até 6).</div>` : ""}
    ${can.length ? `<h2>Como souberam da atividade</h2>${can.map(([k, v]) => `<div style="font-size:14px">${barra(v, maxc)} ${esc(k)} <span class="sub">${v}</span></div>`).join("")}` : ""}
    ${Object.values(S.abertas).map(a => `<h2>${esc(a.texto)}</h2><ul style="margin:0;padding-left:18px">${a.lista.map(t => `<li style="margin-bottom:4px">${esc(t)}</li>`).join("")}</ul>`).join("")}</div>`;
}

// ---------- avisos: modelos de mensagem
function avModelo(tipo) {
  const E = AV.E, dia = dt(E.inicio), hora = avHora(E.inicio), onde = E.local || (E.modalidade && /on.?line|remot|virtual/i.test(E.modalidade) ? "on-line" : ""), aval = AV.F ? avUrl(AV.F.codigo) : "";
  const prox = (AV.enc || []).find(x => x.data >= new Date().toISOString().slice(0, 10)), quando = prox ? dt(prox.data) : dia;
  if (tipo === "lembrete") return { assunto: `Lembrete: ${E.nome} – ${quando}`, texto: `Olá!\n\nPassando para lembrar que ${E.nome} acontece em ${quando}${hora ? ", às " + hora : ""}${onde ? ", " + (onde === "on-line" ? "on-line" : "em " + onde) : ""}.\n\nChegue com alguns minutos de antecedência. Qualquer dúvida, é só responder a este e-mail.`, botao: E.url ? ["Ver a página da atividade", E.url] : null };
  if (tipo === "link") return { assunto: `Link de acesso: ${E.nome} – ${quando}`, texto: `Olá!\n\nO encontro de ${E.nome} é em ${quando}${hora ? ", às " + hora : ""}. Para entrar, use o botão abaixo. A sala abre alguns minutos antes.\n\nGuarde este e-mail para encontrar o link na hora.`, botao: ["Entrar no encontro", ""] };
  if (tipo === "alteracao") return { assunto: `Mudança em ${E.nome}`, texto: `Olá!\n\nHouve uma mudança em ${E.nome}, atividade em que você está inscrita ou inscrito:\n\n${AV.alt || "(descreva aqui o que mudou: data, horário ou local)"}\n\nSua inscrição continua valendo. Se não puder participar na nova data ou no novo local, é só responder a este e-mail.`, botao: E.url ? ["Ver a página da atividade", E.url] : null };
  if (tipo === "avaliacao") return { assunto: `Conte como foi: ${E.nome}`, texto: `Olá!\n\nObrigado por participar de ${E.nome}. Queremos saber como foi para você: a avaliação é anônima e leva uns 2 minutos.\n\nSua resposta ajuda a Escola do Parlamento a planejar as próximas atividades.`, botao: aval ? ["Responder à avaliação", aval] : null };
  return { assunto: E.nome, texto: "Olá!\n\n", botao: null };
}
function blocoAvisos() {
  const M = AV.msg || avModelo(AV.tipo);
  return `<h2 style="margin-top:0">Avisos por e-mail</h2><div class="seg" id="avt">${[["lembrete", "Lembrete"], ["link", "Link on-line"], ["alteracao", "Alteração"], ["avaliacao", "Avaliação"], ["livre", "Livre"]].map(([k, n]) => `<button data-avt="${k}" class="${AV.tipo === k ? "on" : ""}">${n}</button>`).join("")}</div>
    ${AV.tipo === "avaliacao" && !AV.F ? `<div class="sub" style="margin-top:6px;color:var(--verm)">Crie o formulário de avaliação antes; o link entra no botão.</div>` : ""}
    <label class="sub" style="display:block;margin-top:10px">Para quem</label><select id="avq" style="width:100%"><option value="inscritos" ${AV.quem === "inscritos" ? "selected" : ""}>Todos os inscritos</option><option value="presentes" ${AV.quem === "presentes" ? "selected" : ""}>Quem esteve presente</option><option value="ausentes" ${AV.quem === "ausentes" ? "selected" : ""}>Inscritos que não vieram</option></select>
    <label class="sub" style="display:block;margin-top:8px">Assunto</label><input id="ava1" style="width:100%" value="${esc(M.assunto)}">
    <label class="sub" style="display:block;margin-top:8px">Texto</label><textarea id="ava2" rows="7" style="width:100%;font:inherit;padding:9px 11px;border:1px solid var(--linha);border-radius:9px">${esc(M.texto)}</textarea>
    <div style="display:grid;grid-template-columns:1fr 2fr;gap:8px"><label class="sub" style="display:block">Botão (opcional)<br><input id="ava3" style="width:100%" value="${esc(M.botao ? M.botao[0] : "")}"></label><label class="sub" style="display:block">Endereço do botão<br><input id="ava4" style="width:100%" value="${esc(M.botao ? M.botao[1] : "")}" placeholder="https://"></label></div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px"><button class="sec" id="avprev">Ver a mensagem</button><button id="avprep">Preparar os e-mails</button></div>
    <div class="sub" style="margin-top:6px">Sai do e-mail da Escola (campo “Para” da aba Mailing), com os participantes em cópia oculta, em lotes. Aviso de atividade vai a todos os inscritos, mesmo a quem pediu para não receber a divulgação.</div>
    <div id="avlotes"></div>`;
}
function avLeMsg() { const g = id => document.getElementById(id).value; AV.msg = { assunto: g("ava1").trim(), texto: g("ava2"), botao: g("ava3").trim() && g("ava4").trim() ? [g("ava3").trim(), g("ava4").trim()] : null }; return AV.msg; }
function avHtml(M) {
  const p = M.texto.split(/\n\s*\n/).filter(x => x.trim()).map(x => `<p style="margin:0 0 14px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:24px;color:#1C1E2B">${esc(x.trim()).replace(/\n/g, "<br>")}</p>`).join("");
  const b = M.botao ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:6px 0 18px"><tr><td style="background:#2E4884;border-radius:8px"><a href="${esc(M.botao[1])}" style="display:inline-block;padding:12px 22px;font-family:Arial,Helvetica,sans-serif;font-size:16px;font-weight:bold;color:#ffffff;text-decoration:none">${esc(M.botao[0])}</a></td></tr></table>` : "";
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(M.assunto)}</title></head><body style="margin:0;padding:0;background:#F6F0E4">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#F6F0E4"><tr><td align="center" style="padding:20px 10px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background:#ffffff;border-radius:10px">
<tr><td style="background:#2E4884;border-radius:10px 10px 0 0;padding:16px 24px;font-family:Arial,Helvetica,sans-serif;font-size:15px;font-weight:bold;letter-spacing:.06em;color:#ffffff;text-transform:uppercase">Escola do Parlamento<span style="font-weight:normal;opacity:.8"> · Câmara Municipal de São Paulo</span></td></tr>
<tr><td style="height:6px;line-height:6px;font-size:0;background:#EE6052">&nbsp;</td></tr>
<tr><td style="padding:26px 24px 8px"><h1 style="margin:0 0 16px;font-family:Arial,Helvetica,sans-serif;font-size:22px;line-height:28px;color:#2E4884">${esc(AV.E.nome)}</h1>${p}${b}</td></tr>
<tr><td style="padding:14px 24px 22px;border-top:1px solid #E5E0D5;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:17px;color:#5A6275">Você recebe este aviso porque se inscreveu nesta atividade da Escola do Parlamento. Dúvidas: responda a este e-mail.</td></tr>
</table></td></tr></table></body></html>`;
}
function avTexto(M) { return [AV.E.nome, "", M.texto.trim(), M.botao ? "\n" + M.botao[0] + ": " + M.botao[1] : "", "", "Escola do Parlamento · Câmara Municipal de São Paulo"].join("\n"); }
async function avDestinatarios() {
  const ins = await todas(() => SB.from("part_inscricoes").select("email").eq("evento_id", AV.ev).eq("valida", true).order("id"));
  const todos = [...new Set(ins.map(x => String(x.email).trim().toLowerCase()).filter(mlOk))];
  if (AV.quem === "inscritos") return todos;
  const pr = await todas(() => SB.from("part_presencas").select("email").eq("evento_id", AV.ev).eq("presente", true).order("encontro_id"));
  const chk = await todas(() => SB.from("part_inscricoes").select("email").eq("evento_id", AV.ev).eq("checkin_sympla", true).order("id"));
  const P = new Set([...pr, ...chk].map(x => String(x.email).trim().toLowerCase()));
  return AV.quem === "presentes" ? todos.filter(e => P.has(e)) : todos.filter(e => !P.has(e));
}
function avEml(M, para, bcc, nome) {
  const b64 = s => btoa(unescape(encodeURIComponent(s))), quebra = s => s.replace(/.{1,76}/g, "$&\r\n"), A = "=_epav" + Math.random().toString(36).slice(2, 10);
  const eml = ["X-Unsent: 1", "To: " + para, "Bcc: " + bcc.join(", "), "Subject: =?UTF-8?B?" + b64(M.assunto) + "?=", "MIME-Version: 1.0", `Content-Type: multipart/alternative; boundary="${A}"`, "",
    "--" + A, "Content-Type: text/plain; charset=utf-8", "Content-Transfer-Encoding: base64", "", quebra(b64(avTexto(M))),
    "--" + A, "Content-Type: text/html; charset=utf-8", "Content-Transfer-Encoding: base64", "", quebra(b64(avHtml(M))), "--" + A + "--", ""].join("\r\n");
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([eml], { type: "message/rfc822" })); a.download = nome + ".eml"; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
async function avIniciativa() { const { data } = await SB.from("mutirao_docs").select("id,data").eq("col", "tasks").filter("data->cf->sympla", "cs", JSON.stringify([AV.ev])).limit(1); return data && data[0] ? { id: data[0].id, ...data[0].data } : null; }
async function avNoMutirao(texto, patch) {
  try { const ini = await avIniciativa(); if (!ini) return null; const { data: { user } } = await SB.auth.getUser(), t = new Date().toISOString(), id = Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-5);
    await SB.from("mutirao_docs").insert({ path: "activity/" + id, col: "activity", id, data: { taskId: ini.id, by: "u:" + user.id, at: t, text: texto }, updated_at: t, updated_by: user.id });
    if (patch) await SB.rpc("mutirao_merge_doc", { p_path: "tasks/" + ini.id, p_patch: patch }); return ini; } catch (e) { return null; }
}

function ligaAvisos() {
  const g = id => document.getElementById(id), ev = AV.ev;
  if (g("afcria")) g("afcria").onclick = async () => { const r = await SB.from("aval_formularios").insert({ evento_id: ev, titulo: AV.E.nome, criado_por: EU.email }).select("*").single(); if (r.error) return alert(r.error.message); telaAvisos(ev); };
  if (g("afcopia")) g("afcopia").onclick = async e => { try { await navigator.clipboard.writeText(avUrl(AV.F.codigo)); e.target.textContent = "copiado"; } catch (er) { prompt("Link da avaliação:", avUrl(AV.F.codigo)); } };
  if (g("afqr")) g("afqr").onclick = () => { const m = janela(`<h2 style="margin-top:0">QR code da avaliação</h2><div style="text-align:center"><canvas id="avqr"></canvas><div class="sub">${esc(avUrl(AV.F.codigo))}</div></div><div style="display:flex;gap:8px;justify-content:flex-end;margin-top:8px"><button class="sec" id="avqrb">Baixar imagem</button><button class="sec" data-fecha>Fechar</button></div>`);
    new QRious({ element: m.querySelector("#avqr"), value: avUrl(AV.F.codigo), size: 320, level: "M" });
    m.querySelector("#avqrb").onclick = () => { const a = document.createElement("a"); a.href = m.querySelector("#avqr").toDataURL("image/png"); a.download = "avaliacao-qr.png"; a.click(); }; };
  if (g("afabre")) g("afabre").onclick = async () => { const r = await SB.from("aval_formularios").update({ aberto: !AV.F.aberto, atualizado_em: new Date().toISOString() }).eq("evento_id", ev); if (r.error) return alert(r.error.message); telaAvisos(ev); };
  if (g("afsalva")) g("afsalva").onclick = async () => { const extras = [0, 1, 2].map(i => ({ k: "x" + (i + 1), texto: document.querySelector(`[data-afx="${i}"]`).value.trim(), tipo: document.querySelector(`[data-aft="${i}"]`).value })).filter(x => x.texto);
    const r = await SB.from("aval_formularios").update({ extras, fecha_em: g("affim").value || null, atualizado_em: new Date().toISOString() }).eq("evento_id", ev); if (r.error) return alert(r.error.message); telaAvisos(ev); };
  if (g("arcsv")) g("arcsv").onclick = () => { const Q = (window.AVAL_MODELOS[AV.F.modelo] || window.AVAL_MODELOS["padrao-2026"]).concat(AV.F.extras || []), q = s => `"${String(s == null ? "" : s).replace(/"/g, '""')}"`;
    const csv = "﻿" + [["data"].concat(Q.map(x => x.texto), ["e-mail"]).map(q).join(";")].concat(AV.R.map(r => [dt(r.em)].concat(Q.map(x => (r.respostas || {})[x.k]), [r.email || ""]).map(q).join(";"))).join("\r\n");
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" })); a.download = "avaliacao-" + AV.E.nome.replace(/[^\wÀ-ú]+/g, "-").slice(0, 50) + ".csv"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 3000); };
  if (g("armut")) g("armut").onclick = async e => { const S = resumoAval(), b = e.target; b.disabled = true;
    const av = { n: S.n, geral: S.notas.geral ? Math.round(S.notas.geral.media * 100) / 100 : null, nps: S.nps ? S.nps.valor : null, notas: Object.fromEntries(Object.entries(S.notas).map(([k, v]) => [k, Math.round(v.media * 100) / 100])), canal: S.canal, atualizado: new Date().toISOString() };
    const ini = await avNoMutirao(`Avaliação de “${AV.E.nome}”: ${S.n} resposta(s)${av.geral != null ? ", nota geral " + avNum(av.geral) : ""}${av.nps != null ? ", índice de recomendação " + av.nps : ""}.`, { avaliacao: av });
    b.disabled = false; b.textContent = ini ? "Levado para “" + ini.name + "”" : "Nenhuma iniciativa do Mutirão ligada a esta atividade"; };
  document.getElementById("avt").onclick = e => { const b = e.target.closest("[data-avt]"); if (!b) return; AV.tipo = b.dataset.avt; AV.msg = null; document.getElementById("ava").innerHTML = blocoAvisos(); ligaAvisos(); };
  g("avq").onchange = e => { AV.quem = e.target.value; avLeMsg(); };
  ["ava1", "ava2", "ava3", "ava4"].forEach(id => g(id).oninput = avLeMsg);
  g("avprev").onclick = () => { const M = avLeMsg(); const w = window.open(URL.createObjectURL(new Blob([avHtml(M)], { type: "text/html" })), "_blank"); if (!w) alert("O navegador bloqueou a janela."); };
  g("avprep").onclick = async () => { const M = avLeMsg(), para = mlLS("ep-mail-para"), lote = +mlLS("ep-mail-lote") || 300, box = g("avlotes");
    if (!mlOk(para)) return alert("Informe o e-mail da Escola no campo “Para” da aba Mailing.");
    if (!M.assunto) return alert("Escreva o assunto."); if (AV.tipo === "link" && !M.botao) return alert("Cole o endereço da sala on-line no botão.");
    box.innerHTML = `<div class="sub">Juntando os destinatários…</div>`; const D = await avDestinatarios();
    if (!D.length) return box.innerHTML = `<div class="sub">Ninguém nesse grupo.</div>`;
    const n = Math.ceil(D.length / lote), nome = i => ("aviso-" + AV.tipo + "-" + AV.E.nome).normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\w-]+/g, "-").slice(0, 60) + "-lote-" + i;
    box.innerHTML = `<div class="sub" style="margin-top:10px"><b>${mil(D.length)}</b> pessoa(s) em ${n} lote(s).</div>` + Array.from({ length: n }, (_, i) => `<div style="display:flex;gap:6px;align-items:center;margin-top:6px"><span style="flex:1">Lote ${i + 1}</span><button class="sec peq" data-avl="${i}">Abrir no Outlook (.eml)</button><button class="sec peq" data-avc="${i}">Copiar endereços</button></div>`).join("");
    box.onclick = async e => { const t = e.target, i = +(t.dataset.avl ?? t.dataset.avc); if (isNaN(i)) return; const L = D.slice(i * lote, (i + 1) * lote);
      if (t.dataset.avl != null) avEml(M, para, L, nome(i + 1)); else { try { await navigator.clipboard.writeText(L.join("; ")); t.textContent = "copiado"; } catch (er) { prompt("Endereços:", L.join("; ")); } } };
    avNoMutirao(`Aviso “${M.assunto}” preparado no portal de participantes para ${D.length} pessoa(s) (${AV.quem}).`); };
}
