// Mailing da Escola do Parlamento, dentro do portal de participantes (20/11/2026).
// A edição vem do Gerador de mailing (botão "Enviar pelo portal de participantes"), pelo armazenamento do navegador.
// Aqui: conferir a aprovação no Mutirão, escolher o público na base de participantes (sem quem recusou nem quem pediu
// descadastro), dividir em lotes e gerar, para cada lote, um e-mail para o Outlook com os destinatários em cópia oculta.
// O banco guarda só o registro do envio (mail_envios): título, filtro, destinatários, lotes enviados.
// Usa do index.html: SB, app, esc, dt, mil, todas, EU, mascara; e de certificados.js: janela, fechaJanela.
"use strict";
const ML = { peca: null, apv: null, pub: null, filtro: { mailing: "pode" }, opcoes: null, envio: null };
const ML_CAMPOS = [["segmento", "Segmento"], ["vinculo", "Vínculo"], ["regiao", "Região"], ["zona", "Zona"], ["comportamento", "Comportamento"], ["estagio", "Estágio"], ["faixa_etaria", "Faixa etária"], ["atuacao", "Atuação"], ["cidade", "Cidade"]];
const mlOk = e => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e);
function mlIdb() { return new Promise((ok, er) => { const r = indexedDB.open("ep-mailing", 1); r.onupgradeneeded = () => r.result.createObjectStore("kv"); r.onsuccess = () => ok(r.result); r.onerror = () => er(r.error); }); }
async function mlIdbGet(k) { const db = await mlIdb(); const v = await new Promise((ok, er) => { const q = db.transaction("kv").objectStore("kv").get(k); q.onsuccess = () => ok(q.result); q.onerror = () => er(q.error); }); db.close(); return v; }
async function mlIdbDel(k) { const db = await mlIdb(); await new Promise(ok => { const t = db.transaction("kv", "readwrite"); t.objectStore("kv").delete(k); t.oncomplete = ok; }); db.close(); }
const mlLS = (k, v) => { try { if (v === undefined) return localStorage.getItem(k) || ""; localStorage.setItem(k, v); } catch (e) { return ""; } };
const mlApvGeral = L => L.some(x => x.status === "changes") ? "changes" : (L.length && L.every(x => x.status === "approved") ? "approved" : "pending");
async function mlAprovacao(id) {
  if (!id) return null;
  const { data } = await SB.from("mutirao_docs").select("data").eq("path", "tasks/" + id).maybeSingle(); if (!data) return { status: "sumiu" };
  const t = data.data || {}, L = t.aprovadores || [];
  return { id, nome: t.name, parentId: t.parentId || null, status: L.length ? mlApvGeral(L) : ((t.nuceApv || t.approval || {}).status || "pending"), n: L.length, ok: L.filter(x => x.status === "approved").length };
}

async function telaMailing() {
  app.innerHTML = `<h1>Mailing</h1><div class="sub">Escolha a edição no arquivo de mailings (feito no <a href="/mailing/">Gerador de mailing</a>), o público na base de participantes e gere os e-mails para o Outlook, em lotes com cópia oculta. Quem recusou o mailing ou pediu descadastro fica de fora.</div><div id="mlc"><div class="vazio">Carregando…</div></div>`;
  const ed = new URLSearchParams((location.hash.split("?")[1] || "")).get("ed");
  if (!ML.peca || ML.peca.origem !== "arquivo") { try { const p = await mlIdbGet("peca") || null; if (p) ML.peca = p; } catch (e) {} }
  const [eds, pfs] = await Promise.all([SB.from("mail_edicoes").select("id,titulo,tipo,dados,assunto,tarefa_id,criado_por,atualizado_em").eq("arquivada", false).order("atualizado_em", { ascending: false }).limit(40),
    SB.from("mail_perfis").select("*").order("nome")]);
  ML.edicoes = eds.error ? [] : eds.data || []; ML.perfis = pfs.error ? [] : pfs.data || []; if (eds.error && !/mail_edicoes/.test(ML.erroSql || "")) ML.erroSqlArq = eds.error.message;
  if (ed && (!ML.peca || ML.peca.edicaoId !== ed)) await mlEscolheEdicao(ed, true);
  try { ML.apv = ML.peca && ML.peca.tarefa ? await mlAprovacao(ML.peca.tarefa) : (ML.apv && ML.peca ? ML.apv : null); } catch (e) { ML.apv = null; }
  if (!ML.opcoes) { const r = await SB.rpc("mail_opcoes"); ML.opcoes = r.error ? null : r.data; if (r.error) ML.erroSql = r.error.message; }
  const env = await SB.from("mail_envios").select("id,titulo,assunto,total,lote,lotes,lotes_enviados,criado_por,criado_em,concluido_em,tarefa").order("criado_em", { ascending: false }).limit(20);
  if (env.error) ML.erroSql = env.error.message;
  desenhaMailing(env.data || []);
}
function apvTxt(a) {
  if (!a) return "";
  if (a.status === "sumiu") return `<span class="tag nao">a tarefa de aprovação não existe mais</span>`;
  const n = a.n ? ` (${a.ok} de ${a.n})` : "";
  return a.status === "approved" ? `<span class="tag ok">aprovada no Mutirão</span>` : a.status === "changes" ? `<span class="tag nao">ajustes pedidos${n}</span>` : `<span class="tag and">aguardando aprovação${n}</span>`;
}
function desenhaMailing(envios) {
  const P = ML.peca, A = ML.apv, f = ML.filtro, O = ML.opcoes || {};
  const sel = (k, rot) => { const L = O[k] || []; if (!L.length) return ""; const mar = [].concat(f[k] || []);
    return `<details class="mlmulti"><summary><span>${rot}</span><b>${mar.length ? esc(mar.length > 2 ? mar.length + " marcados" : mar.join(", ")) : "todos"}</b></summary><div>${L.map(v => `<label><input type="checkbox" data-mm="${k}" value="${esc(v)}" ${mar.includes(v) ? "checked" : ""}> ${esc(v)}</label>`).join("")}</div></details>`; };
  const podeEnviar = P && (A ? A.status === "approved" : ML.confirmou);
  document.getElementById("mlc").innerHTML = (ML.erroSql ? `<div class="cartao" style="margin-top:12px">${esc(ML.erroSql)}<div class="sub">${/timeout/i.test(ML.erroSql) ? "A consulta demorou demais: rode o desempenho.sql (pasta EP-crm/supabase) no Supabase." : "Se a mensagem fala de mail_envios ou mail_opcoes, falta rodar o mailing.sql no Supabase."}</div></div>` : "") +
  `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,420px),1fr));gap:14px;margin-top:12px">
   <div class="cartao"><h2 style="margin-top:0">1. Edição</h2>${P ? `<b>${esc(P.titulo)}</b><div class="sub">${P.campanha ? "campanha " + esc(P.campanha) + " · " : ""}imagens ${esc(P.imagens)} · trazida em ${dt(P.em)}</div>
      <label class="sub" style="display:block;margin-top:8px">Assunto do e-mail</label><input id="mla" style="width:100%" value="${esc(ML.assunto || P.assunto)}">
      <div style="margin-top:10px">${A ? apvTxt(A) + ` <span class="sub">“${esc(A.nome || "")}”</span>` : `<span class="tag cinza">sem pedido de aprovação ligado</span>`}</div>
      ${A ? "" : `<div class="sub" style="margin-top:6px">Ligue ao pedido feito no Gerador de mailing, ou confirme que o texto já foi aprovado.</div><div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:6px"><button class="sec peq" id="mlliga">Ligar ao pedido de aprovação</button></div>
        <label style="display:flex;gap:6px;align-items:center;font-size:14px;margin-top:8px"><input type="checkbox" id="mlconf" ${ML.confirmou ? "checked" : ""} style="width:auto"> Confirmo que o texto desta edição foi aprovado</label>`}
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px"><button class="sec peq" id="mlver">Ver a edição</button><button class="sec peq" id="mlapv">Atualizar a aprovação</button><button class="link" id="mldesc">Descartar esta edição</button></div>`
    : `<div class="sub">Escolha uma edição do arquivo de mailings, abaixo.</div>`}
      <details style="margin-top:12px" ${P ? "" : "open"}><summary class="sub" style="cursor:pointer"><b>Arquivo de mailings</b> (${(ML.edicoes || []).length})</summary>
        ${ML.erroSqlArq ? `<div class="sub">${esc(ML.erroSqlArq)} — falta rodar o integracao.sql no Supabase?</div>` : ""}
        <div style="max-height:320px;overflow:auto;margin-top:6px">${(ML.edicoes || []).map(x => `<div class="mled ${P && P.edicaoId === x.id ? "on" : ""}" data-ed="${x.id}"><b>${esc(x.titulo)}</b><span class="sub">${x.tipo === "evento" ? "uma atividade" : "coletivo"} · ${esc((x.criado_por || "").split("@")[0])} · ${dt(x.atualizado_em)}${x.tarefa_id ? " · com pedido de aprovação" : ""}</span></div>`).join("") || `<div class="sub">Vazio. No Gerador de mailing, use “Guardar no arquivo de mailings”.</div>`}</div></details></div>
   <div class="cartao"><h2 style="margin-top:0">2. Público</h2>
      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:8px"><select id="mlperfil" style="flex:1;min-width:180px"><option value="">Perfis de público salvos…</option>${(ML.perfis || []).map(x => `<option value="${x.id}">${esc(x.nome)}</option>`).join("")}</select><button class="sec peq" id="mlpsalva">Salvar como perfil</button>${ML.perfilAtual ? `<button class="link" id="mlpapaga">apagar o perfil “${esc((ML.perfis.find(x => x.id === ML.perfilAtual) || {}).nome || "")}”</button>` : ""}</div>
      <div class="sub" style="margin-bottom:6px">Marque quantas opções quiser em cada critério: dentro de um critério vale qualquer uma; entre critérios, todos ao mesmo tempo.</div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">${ML_CAMPOS.map(([k, r]) => sel(k, r)).join("")}
        <label class="sub" style="display:block">Participou desde<br><input type="date" data-mf="desde" value="${esc(f.desde || "")}" style="width:100%"></label>
        <label class="sub" style="display:block">Aceite do mailing<br><select data-mf="mailing" style="width:100%"><option value="pode" ${f.mailing !== "aceita" ? "selected" : ""}>Quem não recusou</option><option value="aceita" ${f.mailing === "aceita" ? "selected" : ""}>Só quem aceitou</option></select></label></div>
      <div style="margin-top:8px"><span class="sub">Atividade:</span> ${f.evento ? `<b>${esc(f.eventoNome)}</b> <select data-mf="quem"><option value="inscritos" ${f.quem !== "presentes" ? "selected" : ""}>inscritos</option><option value="presentes" ${f.quem === "presentes" ? "selected" : ""}>presentes</option></select> <button class="link" id="mlevx">tirar</button>` : `<button class="link" id="mlev">só quem se inscreveu numa atividade…</button>`}</div>
      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:10px"><button id="mlcontar">Contar o público</button><span id="mlres" class="sub">${ML.pub ? `<b>${mil(ML.pub.length)}</b> pessoa(s) · ${mil(ML.fora || 0)} fora por recusa, descadastro ou e-mail inválido` : ""}</span></div>
      ${ML.pub && ML.pub.length ? `<div class="sub" style="margin-top:6px">${ML.pub.slice(0, 6).map(p => esc(p.nome || mascara(p.email))).join(" · ")}${ML.pub.length > 6 ? " …" : ""}</div>` : ""}
      <div class="sub" style="margin-top:10px"><button class="link" id="mldescs">Descadastros</button>: quem pediu na página pública ou foi incluído pela equipe.</div></div></div>
   <div class="cartao" style="margin-top:14px"><h2 style="margin-top:0">3. Envio pelo Outlook</h2>
      <div style="display:grid;grid-template-columns:2fr 1fr;gap:8px"><label class="sub" style="display:block">Endereço no “Para” (o da Escola; os destinatários vão em cópia oculta)<br><input id="mlpara" style="width:100%" value="${esc(mlLS("ep-mail-para"))}" placeholder="e-mail da Escola"></label>
        <label class="sub" style="display:block">Pessoas por lote<br><input id="mllote" type="number" min="20" max="500" value="${esc(mlLS("ep-mail-lote") || "300")}" style="width:100%"></label></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px"><button id="mlprep" ${podeEnviar && ML.pub && ML.pub.length ? "" : "disabled"}>Preparar o envio</button>
        ${!P ? `<span class="sub">Falta a edição.</span>` : !podeEnviar ? `<span class="sub">A edição precisa estar aprovada.</span>` : !(ML.pub && ML.pub.length) ? `<span class="sub">Conte o público primeiro.</span>` : ""}</div>
      <div class="sub" style="margin-top:8px">Cada lote vira um arquivo .eml: no Outlook do Windows ele abre como rascunho pronto, com o “Para”, a cópia oculta, o assunto e as imagens. No Mac, se abrir só para leitura, use “Copiar endereços” num e-mail novo. O limite por mensagem do Outlook da Câmara pode ser menor que o lote; se o Outlook recusar, diminua o lote.</div>
      <div id="mllotes">${ML.envio ? lotesHTML(ML.envio) : ""}</div></div>
   <h2>Envios anteriores</h2><div class="cartao" style="padding:0">${envios.length ? `<table><tbody>${envios.map(e => `<tr class="clic" data-env="${e.id}"><td><b>${esc(e.titulo)}</b><div class="sub">${dt(e.criado_em)} · ${esc(e.criado_por || "")}</div></td><td style="text-align:right;white-space:nowrap">${mil(e.total)} pessoas · ${(e.lotes_enviados || []).length} de ${e.lotes} lote(s) ${e.concluido_em ? `<span class="tag ok">enviado</span>` : `<span class="tag and">em andamento</span>`}</td></tr>`).join("")}</tbody></table>` : `<div class="vazio">Nenhum envio ainda.</div>`}</div>`;
  ligaMailing();
}
function lotesHTML(E) {
  const n = E.lotes, feitos = new Set(E.lotes_enviados || []);
  return `<h2>Envio de ${dt(E.criado_em)}: ${mil(E.total)} pessoas em ${n} lote(s)</h2><div class="cartao" style="padding:0"><table><tbody>${Array.from({ length: n }, (_, i) => { const a = i * E.lote + 1, b = Math.min(E.total, (i + 1) * E.lote);
    return `<tr><td>Lote ${i + 1} <span class="sub">· pessoas ${mil(a)} a ${mil(b)}</span></td><td style="text-align:right;white-space:nowrap">${feitos.has(i + 1) ? `<span class="tag ok">enviado</span> ` : ""}<button class="sec peq" data-ml-eml="${i + 1}" ${ML.peca ? "" : "disabled"}>Abrir no Outlook (.eml)</button> <button class="sec peq" data-ml-copia="${i + 1}">Copiar endereços</button> ${feitos.has(i + 1) ? "" : `<button class="peq" data-ml-feito="${i + 1}">Marcar como enviado</button>`}</td></tr>`; }).join("")}</tbody></table></div>
    <div style="margin-top:8px"><button class="link" id="mlcsv">Baixar a lista (CSV)</button>${ML.peca ? "" : ` <span class="sub">Para gerar os e-mails de novo, traga a edição do Gerador de mailing.</span>`}</div>`;
}
function ligaMailing() {
  const g = id => document.getElementById(id);
  const sujou = () => { ML.pub = null; ML.perfilAtual = null; const r = g("mlres"); if (r) r.textContent = "Conte de novo."; const b = g("mlprep"); if (b) b.disabled = true; };
  document.querySelectorAll("[data-mf]").forEach(x => x.onchange = () => { ML.filtro[x.dataset.mf] = x.value; sujou(); });
  document.querySelectorAll("[data-mm]").forEach(x => x.onchange = () => { const k = x.dataset.mm; ML.filtro[k] = Array.from(document.querySelectorAll(`[data-mm="${k}"]:checked`)).map(c => c.value); if (!ML.filtro[k].length) delete ML.filtro[k];
    const s = x.closest("details").querySelector("summary b"), m = ML.filtro[k] || []; s.textContent = m.length ? (m.length > 2 ? m.length + " marcados" : m.join(", ")) : "todos"; sujou(); });
  document.querySelectorAll("[data-ed]").forEach(d => d.onclick = () => mlEscolheEdicao(d.dataset.ed));
  if (g("mlperfil")) { if (ML.perfilAtual) g("mlperfil").value = ML.perfilAtual; g("mlperfil").onchange = e => { const x = (ML.perfis || []).find(y => y.id === e.target.value); if (!x) return; ML.filtro = { mailing: "pode", ...x.filtros }; ML.pub = null; ML.perfilAtual = x.id; desenhaMailingDeNovo(); }; }
  if (g("mlpsalva")) g("mlpsalva").onclick = async () => { const n = prompt("Nome do perfil (ex.: Educadores da rede municipal, Zona Leste):"); if (!n) return; const fl = { ...ML.filtro }; delete fl.evento; delete fl.eventoNome; delete fl.quem;
    const ja = (ML.perfis || []).find(x => x.nome.trim().toLowerCase() === n.trim().toLowerCase());
    if (ja && !confirm("Já existe um perfil “" + ja.nome + "”. Atualizar com estes filtros?")) return;
    const r = ja ? await SB.from("mail_perfis").update({ filtros: fl }).eq("id", ja.id).select("*").single() : await SB.from("mail_perfis").insert({ nome: n.trim(), filtros: fl, criado_por: EU.email }).select("*").single(); if (r.error) return alert(r.error.message + (/mail_perfis/.test(r.error.message) ? " (falta rodar o integracao.sql)" : "")); ML.perfis = [...(ML.perfis || []).filter(x => x.id !== r.data.id), r.data].sort((a, b) => a.nome.localeCompare(b.nome)); ML.perfilAtual = r.data.id; desenhaMailingDeNovo(); };
  if (g("mlpapaga")) g("mlpapaga").onclick = async () => { if (!confirm("Apagar este perfil salvo?")) return; const r = await SB.from("mail_perfis").delete().eq("id", ML.perfilAtual); if (r.error) return alert(r.error.message); ML.perfis = ML.perfis.filter(x => x.id !== ML.perfilAtual); ML.perfilAtual = null; desenhaMailingDeNovo(); };
  if (g("mla")) g("mla").oninput = e => ML.assunto = e.target.value;
  if (g("mlconf")) g("mlconf").onchange = e => { ML.confirmou = e.target.checked; desenhaMailingDeNovo(); };
  if (g("mlver")) g("mlver").onclick = () => { const w = window.open(URL.createObjectURL(new Blob([ML.peca.html], { type: "text/html" })), "_blank"); if (!w) alert("O navegador bloqueou a janela."); };
  if (g("mlapv")) g("mlapv").onclick = async () => { ML.apv = await mlAprovacao(ML.peca.tarefa || (ML.apv && ML.apv.id)); desenhaMailingDeNovo(); };
  if (g("mldesc")) g("mldesc").onclick = async () => { if (!confirm("Trocar de edição? Ela continua no arquivo de mailings e no SharePoint.")) return; try { await mlIdbDel("peca"); } catch (e) {} ML.peca = null; ML.apv = null; ML.envio = null; telaMailing(); };
  if (g("mlliga")) g("mlliga").onclick = ligaPedido;
  if (g("mlev")) g("mlev").onclick = escolheAtividade;
  if (g("mlevx")) g("mlevx").onclick = () => { delete ML.filtro.evento; delete ML.filtro.eventoNome; ML.pub = null; desenhaMailingDeNovo(); };
  if (g("mlcontar")) g("mlcontar").onclick = contaPublico;
  if (g("mldescs")) g("mldescs").onclick = descadastros;
  if (g("mlprep")) g("mlprep").onclick = preparaEnvio;
  if (g("mlpara")) g("mlpara").onchange = e => mlLS("ep-mail-para", e.target.value.trim());
  if (g("mllote")) g("mllote").onchange = e => mlLS("ep-mail-lote", String(Math.max(20, Math.min(500, +e.target.value || 300))));
  document.querySelectorAll("[data-env]").forEach(tr => tr.onclick = () => abreEnvio(tr.dataset.env));
  ligaLotes();
}
function ligaLotes() {
  const box = document.getElementById("mllotes"); if (!box) return;
  box.onclick = async e => { const t = e.target, E = ML.envio; if (!E) return;
    const lote = n => E.destinatarios.slice((n - 1) * E.lote, n * E.lote);
    if (t.dataset.mlEml) emlLote(E, +t.dataset.mlEml, lote(+t.dataset.mlEml));
    else if (t.dataset.mlCopia) { const s = lote(+t.dataset.mlCopia).join("; "); try { await navigator.clipboard.writeText(s); t.textContent = "copiado"; } catch (er) { prompt("Endereços do lote (copie):", s); } }
    else if (t.dataset.mlFeito) { const n = +t.dataset.mlFeito, L = [...new Set([...(E.lotes_enviados || []), n])].sort((a, b) => a - b), fim = L.length >= E.lotes;
      const r = await SB.from("mail_envios").update({ lotes_enviados: L, concluido_em: fim ? new Date().toISOString() : null }).eq("id", E.id); if (r.error) return alert(r.error.message);
      E.lotes_enviados = L; if (fim) await mlNoMutirao(E.tarefa, `Mailing “${E.titulo}” enviado pelo portal de participantes para ${E.total} pessoa(s), em ${E.lotes} lote(s).`, { mailing: { envio: E.id, total: E.total, enviadoEm: new Date().toISOString() } });
      telaMailing(); }
    else if (t.id === "mlcsv") { const q = s => `"${String(s == null ? "" : s).replace(/"/g, '""')}"`;
      const csv = "﻿" + ["lote;email"].concat(E.destinatarios.map((m, i) => [Math.floor(i / E.lote) + 1, m].map(q).join(";"))).join("\r\n");
      const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" })); a.download = "mailing-" + (E.titulo || "envio").replace(/[^\wÀ-ú]+/g, "-").slice(0, 50) + ".csv"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 3000); } };
}
function desenhaMailingDeNovo() { SB.from("mail_envios").select("id,titulo,assunto,total,lote,lotes,lotes_enviados,criado_por,criado_em,concluido_em,tarefa").order("criado_em", { ascending: false }).limit(20).then(r => desenhaMailing(r.data || [])); }

async function ligaPedido() {
  const { data, error } = await SB.from("mutirao_docs").select("id,data").eq("col", "tasks").eq("data->peca->>origem", "mailing").order("updated_at", { ascending: false }).limit(20);
  const L = error ? [] : (data || []).map(x => ({ id: x.id, ...x.data }));
  const m = janela(`<h2 style="margin-top:0">Ligar ao pedido de aprovação</h2><div class="sub">Pedidos de mailing enviados ao Mutirão, do mais recente ao mais antigo.</div>
    <div style="margin-top:8px;max-height:50vh;overflow:auto">${L.length ? L.map(t => `<button class="sec" style="display:block;width:100%;text-align:left;margin:4px 0" data-tid="${esc(t.id)}"><b>${esc(t.name)}</b> <span class="sub">${t.peca && t.peca.enviadaEm ? dt(t.peca.enviadaEm) : ""}${t.peca && t.peca.codigo ? " · " + esc(t.peca.codigo) : ""}</span></button>`).join("") : `<div class="vazio">Nenhum pedido de mailing no Mutirão.</div>`}</div>
    <div style="display:flex;justify-content:flex-end;margin-top:8px"><button class="sec" data-fecha>Fechar</button></div>`);
  m.addEventListener("click", async e => { const b = e.target.closest("[data-tid]"); if (!b) return; ML.peca.tarefa = b.dataset.tid; ML.apv = await mlAprovacao(b.dataset.tid); fechaJanela(); desenhaMailingDeNovo(); });
}
async function escolheAtividade() {
  const m = janela(`<h2 style="margin-top:0">Atividade</h2><input id="mleq" type="search" placeholder="Parte do nome" style="width:100%"><div id="mler" style="margin-top:8px;max-height:50vh;overflow:auto"></div><div style="display:flex;justify-content:flex-end;margin-top:8px"><button class="sec" data-fecha>Fechar</button></div>`);
  const busca = async () => { const v = m.querySelector("#mleq").value.trim(); let q = SB.from("part_resumo_evento").select("evento_id,nome,inicio,inscritos,presentes").order("inicio", { ascending: false }).limit(25);
    v.split(/\s+/).filter(w => w.length > 1).forEach(w => q = q.ilike("nome", `%${w}%`)); const { data } = await q;
    m.querySelector("#mler").innerHTML = (data || []).map(e => `<button class="sec" style="display:block;width:100%;text-align:left;margin:4px 0" data-ev="${esc(e.evento_id)}" data-nm="${esc(e.nome)}"><b>${esc(e.nome)}</b> <span class="sub">${dt(e.inicio)} · ${mil(e.inscritos)} inscritos · ${mil(e.presentes)} presentes</span></button>`).join("") || `<div class="vazio">Nada encontrado.</div>`; };
  let tm; m.querySelector("#mleq").oninput = () => { clearTimeout(tm); tm = setTimeout(busca, 300); }; busca();
  m.addEventListener("click", e => { const b = e.target.closest("[data-ev]"); if (!b) return; Object.assign(ML.filtro, { evento: b.dataset.ev, eventoNome: b.dataset.nm, quem: "inscritos" }); ML.pub = null; fechaJanela(); desenhaMailingDeNovo(); });
}
async function contaPublico() {
  const b = document.getElementById("mlcontar"), r = document.getElementById("mlres"), f = ML.filtro; b.disabled = true; r.textContent = "Contando…";
  try {
    const consulta = () => { let q = SB.from("part_pessoas").select("email,nome").order("email");
      ML_CAMPOS.forEach(([k]) => { const v = [].concat(f[k] || []).filter(Boolean); if (v.length === 1) q = q.eq(k, v[0]); else if (v.length > 1) q = q.in(k, v); });
      q = f.mailing === "aceita" ? q.eq("mailing", "aceita") : q.or("mailing.is.null,mailing.neq.recusa");
      if (f.desde) q = q.gte("ultima", f.desde); return q; };
    const [pes, desc] = await Promise.all([todas(consulta), todas(() => SB.from("mail_descadastros").select("email").order("email"))]);
    let L = pes;
    if (f.evento) { const ins = await todas(() => SB.from("part_inscricoes").select("email").eq("evento_id", f.evento).eq("valida", true).order("id"));
      let ok = new Set(ins.map(x => String(x.email).toLowerCase()));
      if (f.quem === "presentes") { const pr = await todas(() => SB.from("part_presencas").select("email").eq("evento_id", f.evento).eq("presente", true).order("encontro_id")); ok = new Set(pr.map(x => String(x.email).toLowerCase())); }
      L = L.filter(p => ok.has(String(p.email).toLowerCase())); }
    const fora = new Set(desc.map(d => String(d.email).toLowerCase())), vistos = new Set(), out = [];
    let tirados = 0;
    L.forEach(p => { const e = String(p.email || "").trim().toLowerCase(); if (!mlOk(e) || fora.has(e)) { tirados++; return; } if (vistos.has(e)) return; vistos.add(e); out.push({ email: e, nome: p.nome }); });
    ML.pub = out; ML.fora = tirados; ML.envio = null;
  } catch (e) { ML.pub = null; r.textContent = e.message || String(e); b.disabled = false; return; }
  desenhaMailingDeNovo();
}
async function descadastros() {
  const { data } = await SB.from("mail_descadastros").select("*").order("em", { ascending: false }).limit(200);
  const m = janela(`<h2 style="margin-top:0">Descadastros</h2><div class="sub">Quem está aqui não recebe nenhum mailing. A página pública é ${esc(location.origin)}/descadastro/ (o aviso do Gerador de mailing já aponta para ela).</div>
    <div style="display:flex;gap:8px;margin-top:10px"><input id="mldn" type="email" placeholder="e-mail para tirar dos envios" style="flex:1"><button id="mldok">Incluir</button></div>
    <div style="margin-top:10px;max-height:45vh;overflow:auto">${(data || []).map(d => `<div style="display:flex;gap:8px;font-size:14px;padding:3px 0;border-bottom:1px solid var(--linha)"><span style="flex:1">${esc(mascara(d.email))}</span><span class="sub">${dt(d.em)} · ${d.origem === "equipe" ? "equipe" : "pediu na página"}</span></div>`).join("") || `<div class="vazio">Ninguém.</div>`}</div>
    <div style="display:flex;justify-content:flex-end;margin-top:8px"><button class="sec" data-fecha>Fechar</button></div>`);
  m.querySelector("#mldok").onclick = async () => { const e = m.querySelector("#mldn").value.trim().toLowerCase(); if (!mlOk(e)) return alert("Confira o e-mail.");
    const r = await SB.from("mail_descadastros").upsert({ email: e, origem: "equipe", observacao: "incluído por " + EU.email }); if (r.error) return alert(r.error.message); ML.pub = null; fechaJanela(); descadastros(); };
}
async function preparaEnvio() {
  const P = ML.peca, lote = Math.max(20, Math.min(500, +document.getElementById("mllote").value || 300)), para = document.getElementById("mlpara").value.trim();
  if (!mlOk(para)) return alert("Informe o e-mail da Escola no campo “Para”.");
  mlLS("ep-mail-para", para); mlLS("ep-mail-lote", String(lote));
  const dest = ML.pub.map(p => p.email), n = Math.ceil(dest.length / lote), assunto = (ML.assunto || P.assunto || P.titulo).trim();
  if (!confirm(`Preparar o envio de “${P.titulo}” para ${dest.length} pessoa(s), em ${n} lote(s) de até ${lote}?`)) return;
  const f = { ...ML.filtro }; const row = { edicao_id: P.edicaoId || null, titulo: P.titulo, assunto, campanha: P.campanha || null, filtro: f, total: dest.length, lote, lotes: n, destinatarios: dest, tarefa: P.tarefa || (ML.apv && ML.apv.id) || null, criado_por: EU.email };
  const r = await SB.from("mail_envios").insert(row).select("*").single(); if (r.error) return alert(r.error.message);
  ML.envio = r.data;
  await mlNoMutirao(row.tarefa, `Mailing “${P.titulo}” preparado no portal de participantes: ${dest.length} pessoa(s) em ${n} lote(s).`);
  desenhaMailingDeNovo();
}
async function abreEnvio(id) { const { data, error } = await SB.from("mail_envios").select("*").eq("id", id).single(); if (error) return alert(error.message); ML.envio = data; desenhaMailingDeNovo(); setTimeout(() => { const b = document.getElementById("mllotes"); if (b) b.scrollIntoView({ behavior: "smooth" }); }, 200); }

// ---------- e-mail do lote: HTML com as imagens embutidas (cid), texto alternativo, destinatários em cópia oculta
function emlLote(E, n, dest) {
  const P = ML.peca; if (!P) return alert("Traga a edição do Gerador de mailing para gerar os e-mails.");
  const para = mlLS("ep-mail-para") || "", b64 = s => btoa(unescape(encodeURIComponent(s))), quebra = s => s.replace(/.{1,76}/g, "$&\r\n"), fr = k => "=_ep" + k + Math.random().toString(36).slice(2, 10);
  const imgs = []; const html = P.html.replace(/src="data:(image\/(?:png|jpe?g|gif|webp));base64,([^"]+)"/g, (m0, tipo, dados) => { const cid = "img" + imgs.length + "@escola-parlamento"; imgs.push({ tipo, dados, cid }); return `src="cid:${cid}"`; });
  const A = fr("a"), R = fr("r"), assunto = E.assunto || P.titulo;
  const linhas = ["X-Unsent: 1", "To: " + para, "Bcc: " + dest.join(", "), "Subject: =?UTF-8?B?" + b64(assunto) + "?=", "MIME-Version: 1.0", `Content-Type: multipart/alternative; boundary="${A}"`, "",
    "--" + A, "Content-Type: text/plain; charset=utf-8", "Content-Transfer-Encoding: base64", "", quebra(b64(P.texto || "")),
    "--" + A, `Content-Type: multipart/related; boundary="${R}"`, "",
    "--" + R, "Content-Type: text/html; charset=utf-8", "Content-Transfer-Encoding: base64", "", quebra(b64(html))];
  imgs.forEach((im, i) => linhas.push("--" + R, `Content-Type: ${im.tipo}; name="imagem${i + 1}.${im.tipo.split("/")[1].replace("jpeg", "jpg")}"`, "Content-Transfer-Encoding: base64", `Content-ID: <${im.cid}>`, `Content-Disposition: inline; filename="imagem${i + 1}.${im.tipo.split("/")[1].replace("jpeg", "jpg")}"`, "", quebra(im.dados.replace(/\s+/g, ""))));
  linhas.push("--" + R + "--", "--" + A + "--", "");
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([linhas.join("\r\n")], { type: "message/rfc822" }));
  a.download = ((P.campanha || "mailing") + "-lote-" + String(n).padStart(2, "0") + "-de-" + E.lotes).replace(/[^\w-]+/g, "-") + ".eml"; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}


// ---------- edição escolhida do arquivo de mailings (20/11/2026)
// O arquivo guarda o texto e o HTML de envio. As imagens: se a edição foi salva na pasta da iniciativa, o portal lê de lá a versão
// com as imagens embutidas (Chrome ou Edge do computador, com a pasta da Escola ligada); senão, valem as imagens do endereço-base.
async function mlEscolheEdicao(id, silencioso) {
  const { data: x, error } = await SB.from("mail_edicoes").select("*").eq("id", id).maybeSingle();
  if (error || !x) { if (!silencioso) alert(error ? error.message : "Edição não encontrada."); return; }
  const D = x.dados || {}, camp = D.campanha || "mailing";
  let html = x.html, imagens = D.base ? "no endereço-base" : "faltando (sem endereço-base)";
  if (D.pasta && window.EPPecas && EPPecas.temPasta) { try { const h = await EPPecas.lerDaPasta(D.pasta, camp + "-PREVIA.html"); if (h) { html = h; imagens = "embutidas (da pasta da iniciativa)"; } } catch (e) {} }
  ML.peca = { origem: "arquivo", edicaoId: x.id, titulo: x.titulo, assunto: x.assunto || x.titulo, preheader: D.preheader || "", campanha: D.campanha || "", html, texto: x.texto || "", imagens, tarefa: x.tarefa_id || D.tarefa || null, em: x.atualizado_em, pasta: D.pasta || null };
  ML.apv = ML.peca.tarefa ? await mlAprovacao(ML.peca.tarefa) : null; ML.envio = null; ML.assunto = null;
  if (!silencioso) desenhaMailingDeNovo();
}

// ---------- registro no Mutirão (na tarefa da peça e na iniciativa dela)
async function mlNoMutirao(tarefa, texto, patch) {
  if (!tarefa) return;
  try { const { data: { user } } = await SB.auth.getUser(), t = new Date().toISOString(), rid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-5);
    const { data } = await SB.from("mutirao_docs").select("data").eq("path", "tasks/" + tarefa).maybeSingle(); const par = data && data.data && data.data.parentId;
    for (const id of [tarefa, par].filter(Boolean)) { const aid = rid(); await SB.from("mutirao_docs").insert({ path: "activity/" + aid, col: "activity", id: aid, data: { taskId: id, by: "u:" + user.id, at: t, text: texto }, updated_at: t, updated_by: user.id }); }
    if (patch) await SB.rpc("mutirao_merge_doc", { p_path: "tasks/" + tarefa, p_patch: patch });
  } catch (e) {}
}
