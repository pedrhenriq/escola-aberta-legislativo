// Certificados próprios da Escola do Parlamento, dentro do portal de participantes.
// Usa o que o index.html já tem: SB, app, esc, dt, mil, todas, EU, mascara, hoje.
// Tabelas: cert_* (certificados.sql). A emissão grava número e código pelo banco (função cert_emitir).
// O Mutirão recebe: o pedido de aprovação da configuração (tarefa de aprovação), o registro das emissões
// no histórico da iniciativa e a contagem de certificados (pela visão part_resumo_evento).
"use strict";
const CERT = { ev: null, filtro: "aptos" };
const C_MESES = ["janeiro","fevereiro","março","abril","maio","junho","julho","agosto","setembro","outubro","novembro","dezembro"];
const cDia = s => { const [a, m, d] = String(s).slice(0, 10).split("-").map(Number); return { a, m, d }; };
function periodoTexto(datas) {
  const L = [...new Set(datas.map(x => String(x).slice(0, 10)))].sort(); if (!L.length) return "";
  const i = cDia(L[0]), f = cDia(L.at(-1)), mes = x => C_MESES[x.m - 1];
  if (L.length === 1) return `em ${i.d} de ${mes(i)} de ${i.a}`;
  if (i.a === f.a && i.m === f.m) return `de ${i.d} a ${f.d} de ${mes(f)} de ${f.a}`;
  if (i.a === f.a) return `de ${i.d} de ${mes(i)} a ${f.d} de ${mes(f)} de ${f.a}`;
  return `de ${i.d} de ${mes(i)} de ${i.a} a ${f.d} de ${mes(f)} de ${f.a}`;
}
const pct = n => String(Math.round(n * 10) / 10).replace(".", ",") + "%";
function cssCert() { if (document.getElementById("cr-css")) return; const s = document.createElement("style"); s.id = "cr-css"; s.textContent = window.CertRender.css; document.head.appendChild(s); }
function janela(html, larga) {
  fechaJanela(); const m = document.createElement("div"); m.id = "cj";
  m.style.cssText = "position:fixed;inset:0;background:rgba(20,27,50,.45);z-index:50;display:flex;align-items:flex-start;justify-content:center;padding:4vh 12px;overflow:auto";
  m.innerHTML = `<div class="cartao" role="dialog" aria-modal="true" style="max-width:${larga ? "1160px" : "560px"};width:100%;padding:18px 20px">${html}</div>`;
  m.onclick = e => { if (e.target === m || e.target.closest("[data-fecha]")) fechaJanela(); };
  document.body.appendChild(m); const f = m.querySelector("input,select,textarea"); if (f) f.focus(); return m;
}
function fechaJanela() { const m = document.getElementById("cj"); if (m) m.remove(); }
const certMarca = c => JSON.stringify([c.titulo, c.tipo_atividade, c.carga_horaria, c.periodo, c.modalidade, c.programacao, c.freq_minima, c.modelo_id, c.signatarios].concat(c.verso_tipo && c.verso_tipo !== "texto" ? [c.verso_tipo, c.verso_imagem || ""] : []).concat(c._prog ? [c._prog] : []));
/* fundos e verso em imagem (20/11/2026): reduz para A4 a 300 dpi e sobe para o bucket público cert-fundos */
async function sobeImagemCert(file, pasta) {
  const url = URL.createObjectURL(file); const im = await new Promise((ok, er) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => er(new Error("Não consegui ler a imagem.")); i.src = url; });
  const k = Math.min(1, 3508 / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement("canvas"); c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k);
  const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
  const blob = await new Promise(ok => c.toBlob(ok, "image/jpeg", 0.88)); const path = `${pasta}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}.jpg`;
  const { error } = await SB.storage.from("cert-fundos").upload(path, blob, { contentType: "image/jpeg", upsert: false });
  if (error) throw new Error(/bucket|not found/i.test(error.message || "") ? "Falta rodar o certificados-fundos.sql no Supabase." : error.message);
  return SB.storage.from("cert-fundos").getPublicUrl(path).data.publicUrl;
}
const imgCampo = (id, rot, url) => `<div style="flex:1;min-width:180px"><label class="sub" style="display:block">${rot}</label><div id="${id}-pv" style="height:84px;border:1px dashed var(--linha);border-radius:8px;margin:4px 0;display:flex;align-items:center;justify-content:center;overflow:hidden;background:#fff">${url ? `<img src="${esc(url)}" style="max-height:82px;max-width:100%">` : `<span class="sub">sem imagem</span>`}</div><input type="file" id="${id}" accept="image/jpeg,image/png,image/webp" style="width:100%">${url ? `<label class="sub" style="display:flex;gap:5px;align-items:center"><input type="checkbox" id="${id}-x" style="width:auto"> tirar</label>` : ""}</div>`;

// ------------------------------------------------------------ lista de atividades
async function telaCertLista() {
  app.innerHTML = `<h1>Certificados</h1><div class="sub">Certificados emitidos pela própria Escola, com número de emissão, assinaturas e validação pública. Escolha a atividade.</div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin:12px 0"><input id="qc" type="search" placeholder="Nome da atividade" style="flex:1;min-width:220px"><button class="sec" onclick="location.hash='#/certificados/config'">Assinaturas e modelos</button></div>
    <div id="lc"><div class="vazio">Carregando…</div></div>`;
  const desenhaLista = async (termo) => {
    const box = document.getElementById("lc");
    try {
      let q = SB.from("part_resumo_evento").select("evento_id,nome,inicio,tipo,modalidade,encontros,realizados,inscritos,presentes,certificados").order("inicio", { ascending: false }).limit(60);
      if (termo && termo.length >= 3) termo.split(/\s+/).filter(Boolean).forEach(t => q = q.ilike("nome", `%${t}%`));
      else q = q.lte("inicio", new Date(Date.now() + 60 * 864e5).toISOString().slice(0, 10));
      const { data, error } = await q; if (error) throw error;
      const ids = (data || []).map(e => e.evento_id);
      const [cc, ce] = ids.length ? await Promise.all([SB.from("cert_cursos").select("evento_id,aprovacao_tarefa").in("evento_id", ids), SB.from("cert_emissoes").select("evento_id").in("evento_id", ids).eq("revogado", false)]) : [{ data: [] }, { data: [] }];
      const conf = new Set((cc.data || []).map(x => x.evento_id)), nEm = {}; (ce.data || []).forEach(x => nEm[x.evento_id] = (nEm[x.evento_id] || 0) + 1);
      box.innerHTML = !(data || []).length ? `<div class="cartao vazio">Nenhuma atividade.</div>` : `<div class="cartao" style="padding:0"><table><tbody>${data.map(e => `<tr class="clic" data-cev="${esc(e.evento_id)}"><td><b>${esc(e.nome)}</b><div class="sub">${dt(e.inicio)} · ${esc(e.tipo || "")}${e.encontros > 1 ? ` · ${e.realizados} de ${e.encontros} encontros` : ""} · ${mil(e.inscritos)} inscritos · ${mil(e.presentes)} presentes</div></td>
        <td style="text-align:right;white-space:nowrap">${nEm[e.evento_id] ? `<span class="tag ok">${nEm[e.evento_id]} emitidos</span>` : conf.has(e.evento_id) ? `<span class="tag and">configurado</span>` : `<span class="tag cinza">a configurar</span>`}</td></tr>`).join("")}</tbody></table></div>`;
      box.querySelectorAll("[data-cev]").forEach(tr => tr.onclick = () => location.hash = "#/certificados/" + encodeURIComponent(tr.dataset.cev));
    } catch (e) { box.innerHTML = `<div class="cartao">${esc(e.message || e)}<div class="sub">Se a mensagem fala de cert_cursos ou cert_emissoes, falta rodar o certificados.sql no Supabase.</div></div>`; }
  };
  let t; const qc = document.getElementById("qc"); qc.oninput = () => { clearTimeout(t); t = setTimeout(() => desenhaLista(qc.value.trim()), 300); };
  desenhaLista("");
}

// ------------------------------------------------------------ assinaturas e modelos
async function telaCertConfig() {
  app.innerHTML = `<button class="link" onclick="location.hash='#/certificados'">← certificados</button><h1 style="margin-top:6px">Assinaturas e modelos</h1><div id="cfg"><div class="vazio">Carregando…</div></div>`;
  try {
    const [s, m] = await Promise.all([SB.from("cert_signatarios").select("*").order("ordem"), SB.from("cert_modelos").select("*").order("nome")]);
    if (s.error || m.error) throw (s.error || m.error);
    const DIR = await diretoria().catch(() => []), { data: { user } } = await SB.auth.getUser();
    const sigU = u => (s.data || []).find(x => x.user_id && x.user_id === u), antigas = (s.data || []).filter(x => !x.user_id);
    document.getElementById("cfg").innerHTML = `<h2>Quem assina</h2><div class="sub">A diretoria vem do Mutirão (tela Equipe, coluna “Cargo na direção”). Assinam a presidência e a direção acadêmica; a direção executiva só quando a presidência está de férias e ninguém responde pelo cargo. Cada pessoa cadastra a própria assinatura: o nome e o cargo saem do Mutirão. A imagem fica gravada em cada certificado emitido; trocar aqui não muda os já emitidos.</div>
      <div class="cartao" style="padding:0;margin-top:8px"><table><tbody>${DIR.map(d => { const x = sigU(d.user_id), eu = d.user_id && user && d.user_id === user.id;
        return `<tr><td style="width:140px">${x && x.assinatura ? `<img src="${esc(x.assinatura)}" alt="" style="max-height:44px;max-width:130px">` : `<span class="tag nao">sem assinatura</span>`}</td><td><b>${esc(d.nome)}</b><div class="sub">${esc(d.cargo)}${d.user_id ? "" : " · sem usuário do Mutirão ligado"}</div></td><td style="text-align:right">${eu ? `<button class="sec peq" data-minha="1">${x ? "Trocar minha assinatura" : "Cadastrar minha assinatura"}</button>` : `<span class="sub">só a própria pessoa cadastra</span>`}</td></tr>`; }).join("") || `<tr><td class="vazio">Ninguém com cargo de direção no Mutirão. Preencha a coluna “Cargo na direção” na tela Equipe.</td></tr>`}</tbody></table></div>
      ${antigas.length ? `<h2>Assinaturas antigas, sem usuário</h2><div class="sub">Cadastradas antes da ligação com o Mutirão. Não aparecem mais para escolha; podem ser apagadas.</div><div class="cartao" style="padding:0;margin-top:8px"><table><tbody>${antigas.map(x => `<tr><td><b>${esc(x.nome)}</b><div class="sub">${esc(x.cargo)}</div></td><td style="text-align:right"><button class="sec peq" data-apaga-sig="${x.id}">Apagar</button></td></tr>`).join("")}</tbody></table></div>` : ""}
      <h2>Modelos de texto</h2><div class="sub">O texto da frente do certificado. Use os campos entre chaves; eles são preenchidos com os dados da atividade e da pessoa.</div>
      <div class="cartao" style="padding:0;margin-top:8px"><table><tbody>${(m.data || []).map(x => `<tr><td><b>${esc(x.nome)}</b> <span class="tag cinza">${esc(x.tipo)}</span><div class="sub" style="max-width:720px">${esc(x.texto).slice(0, 220)}…</div></td><td style="text-align:right"><button class="sec peq" data-mod="${x.id}">Editar</button></td></tr>`).join("")}</tbody></table></div>
      <p><button class="sec" data-mod="">+ Modelo</button></p>`;
    const S = Object.fromEntries((s.data || []).map(x => [x.id, x])), M = Object.fromEntries((m.data || []).map(x => [x.id, x]));
    const mb = app.querySelector("[data-minha]"); if (mb) mb.onclick = () => minhaAssinatura(sigU(user.id) || null);
    app.querySelectorAll("[data-apaga-sig]").forEach(b => b.onclick = async () => { if (!confirm("Apagar esta assinatura antiga? Certificados já emitidos não mudam.")) return; const r = await SB.from("cert_signatarios").delete().eq("id", b.dataset.apagaSig); if (r.error) return alert(r.error.message); telaCertConfig(); });
    app.querySelectorAll("[data-mod]").forEach(b => b.onclick = () => editaMod(M[b.dataset.mod] || null));
  } catch (e) { document.getElementById("cfg").innerHTML = `<div class="cartao">${esc(e.message || e)}<div class="sub">Falta rodar o certificados.sql no Supabase?</div></div>`; }
}
/* lê a imagem da assinatura, reduz, e torna transparente o fundo claro (fotos e escaneamentos de papel branco) */
function leAssinatura(file, tirarFundo) {
  return new Promise((ok, erro) => { const img = new Image(), u = URL.createObjectURL(file);
    img.onload = () => { const r = Math.min(1, 700 / img.width, 240 / img.height), c = document.createElement("canvas"); c.width = Math.round(img.width * r); c.height = Math.round(img.height * r);
      const g = c.getContext("2d"); g.drawImage(img, 0, 0, c.width, c.height);
      if (tirarFundo) { const d = g.getImageData(0, 0, c.width, c.height), p = d.data; for (let i = 0; i < p.length; i += 4) { const l = (p[i] + p[i + 1] + p[i + 2]) / 3; if (l > 215) p[i + 3] = 0; else if (l > 170) p[i + 3] = Math.round(p[i + 3] * (215 - l) / 45); } g.putImageData(d, 0, 0); }
      URL.revokeObjectURL(u); ok(c.toDataURL("image/png")); };
    img.onerror = () => erro(new Error("Não consegui ler a imagem.")); img.src = u; });
}
function editaSig(x) {
  let img = x && x.assinatura || "";
  const m = janela(`<h2 style="margin-top:0">${x ? "Editar" : "Nova"} pessoa que assina</h2>
    <label class="sub">Nome</label><input id="sn" style="width:100%" value="${esc(x && x.nome || "")}">
    <label class="sub" style="display:block;margin-top:8px">Cargo, como sai no certificado</label><input id="sc" style="width:100%" value="${esc(x && x.cargo || "")}" placeholder="Diretora-Presidente da Escola do Parlamento">
    <label class="sub" style="display:block;margin-top:8px">Assinatura (foto ou escaneamento em PNG ou JPG)</label><input id="sf" type="file" accept="image/png,image/jpeg">
    <label class="sub" style="display:flex;gap:6px;align-items:center;margin-top:6px"><input type="checkbox" id="st" checked style="width:auto"> tirar o fundo branco</label>
    <div id="sp" style="margin-top:8px;min-height:50px;background:repeating-conic-gradient(#f2f2f2 0 25%,#fff 0 50%) 0 0/14px 14px;border-radius:8px;padding:6px;text-align:center">${img ? `<img src="${esc(img)}" style="max-height:80px;max-width:100%">` : `<span class="sub">sem imagem</span>`}</div>
    <div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap"><label class="sub"><input type="checkbox" id="sa" ${!x || x.ativo ? "checked" : ""} style="width:auto"> ativo</label><label class="sub">ordem <input id="so" type="number" value="${x ? x.ordem || 0 : 0}" style="width:70px"></label></div>
    <div id="se" style="color:var(--verm);font-size:13px;min-height:18px"></div>
    <div style="display:flex;gap:8px;justify-content:flex-end"><button class="sec" data-fecha>Cancelar</button><button id="sok">Salvar</button></div>`);
  const prev = () => m.querySelector("#sp").innerHTML = img ? `<img src="${esc(img)}" style="max-height:80px;max-width:100%">` : `<span class="sub">sem imagem</span>`;
  const ler = async () => { const f = m.querySelector("#sf").files[0]; if (!f) return; try { img = await leAssinatura(f, m.querySelector("#st").checked); prev(); } catch (e) { m.querySelector("#se").textContent = e.message; } };
  m.querySelector("#sf").onchange = ler; m.querySelector("#st").onchange = ler;
  m.querySelector("#sok").onclick = async () => { const d = { nome: m.querySelector("#sn").value.trim(), cargo: m.querySelector("#sc").value.trim(), assinatura: img || null, ativo: m.querySelector("#sa").checked, ordem: +m.querySelector("#so").value || 0, atualizado_em: new Date().toISOString(), atualizado_por: EU.email };
    if (!d.nome || !d.cargo) return m.querySelector("#se").textContent = "Preencha nome e cargo.";
    const r = x ? await SB.from("cert_signatarios").update(d).eq("id", x.id) : await SB.from("cert_signatarios").insert(d);
    if (r.error) return m.querySelector("#se").textContent = r.error.message; fechaJanela(); telaCertConfig(); };
}

function minhaAssinatura(x) {
  let img = x && x.assinatura || "";
  const m = janela(`<h2 style="margin-top:0">Minha assinatura</h2><div class="sub">Foto ou escaneamento da sua assinatura, em PNG ou JPG. O nome e o cargo saem do Mutirão.</div>
    <label class="sub" style="display:block;margin-top:8px">Arquivo</label><input id="sf" type="file" accept="image/png,image/jpeg">
    <label class="sub" style="display:flex;gap:6px;align-items:center;margin-top:6px"><input type="checkbox" id="st" checked style="width:auto"> tirar o fundo branco</label>
    <div id="sp" style="margin-top:8px;min-height:50px;background:repeating-conic-gradient(#f2f2f2 0 25%,#fff 0 50%) 0 0/14px 14px;border-radius:8px;padding:6px;text-align:center">${img ? `<img src="${esc(img)}" style="max-height:80px;max-width:100%">` : `<span class="sub">sem imagem</span>`}</div>
    <div id="se" style="color:var(--verm);font-size:13px;min-height:18px"></div>
    <div style="display:flex;gap:8px;justify-content:flex-end"><button class="sec" data-fecha>Cancelar</button><button id="sok">Salvar</button></div>`);
  const prev = () => m.querySelector("#sp").innerHTML = img ? `<img src="${esc(img)}" style="max-height:80px;max-width:100%">` : `<span class="sub">sem imagem</span>`;
  const ler = async () => { const f = m.querySelector("#sf").files[0]; if (!f) return; try { img = await leAssinatura(f, m.querySelector("#st").checked); prev(); } catch (e) { m.querySelector("#se").textContent = e.message; } };
  m.querySelector("#sf").onchange = ler; m.querySelector("#st").onchange = ler;
  m.querySelector("#sok").onclick = async () => { if (!img) return m.querySelector("#se").textContent = "Escolha a imagem da assinatura.";
    const { data: { user } } = await SB.auth.getUser();
    const d = { user_id: user.id, nome: EU.nome || "—", cargo: "—", assinatura: img, ativo: true, atualizado_em: new Date().toISOString(), atualizado_por: EU.email };
    const r = x ? await SB.from("cert_signatarios").update(d).eq("id", x.id) : await SB.from("cert_signatarios").insert(d);
    if (r.error) return m.querySelector("#se").textContent = r.error.message + (/user_id/.test(r.error.message) ? " (falta rodar o integracao.sql no Supabase)" : ""); fechaJanela(); telaCertConfig(); };
}
function editaMod(x) {
  const m = janela(`<h2 style="margin-top:0">${x ? "Editar" : "Novo"} modelo</h2>
    <label class="sub">Nome do modelo</label><input id="mn" style="width:100%" value="${esc(x && x.nome || "")}" placeholder="Certificado de participação">
    <div style="display:flex;gap:8px;margin-top:8px"><label class="sub" style="flex:1">Tipo<br><select id="mt" style="width:100%">${["certificado", "declaracao", "diploma"].map(t => `<option ${x && x.tipo === t ? "selected" : ""}>${t}</option>`).join("")}</select></label><label class="sub" style="flex:2">Título no documento<br><input id="mti" style="width:100%" value="${esc(x && x.titulo || "Certificado")}"></label></div>
    <label class="sub" style="display:block;margin-top:8px">Texto da frente</label><textarea id="mx" rows="6" style="width:100%;font:inherit;padding:9px 11px;border:1px solid var(--linha);border-radius:9px">${esc(x && x.texto || "")}</textarea>
    <div class="sub">Campos: {nome} {curso} {tipo_atividade} {periodo} {modalidade} {carga_horaria} {frequencia} {data_emissao}</div>
    <label class="sub" style="display:flex;gap:6px;align-items:center;margin-top:8px"><input type="checkbox" id="mv" ${!x || x.verso ? "checked" : ""} style="width:auto"> imprimir o verso com a programação e o registro</label>
    <div class="sub" style="margin-top:10px;font-weight:600">Arte de fundo <span style="font-weight:400">· opcional; A4 deitado (297 × 210 mm). O texto, as assinaturas e o registro vão por cima.</span></div>
    <div style="display:flex;gap:12px;flex-wrap:wrap;margin-top:4px">${imgCampo("mff", "Frente", x && x.fundo_frente)}${imgCampo("mfv", "Verso", x && x.fundo_verso)}</div>
    <label class="sub" style="display:flex;gap:6px;align-items:center;margin-top:6px"><input type="checkbox" id="mmo" ${!x || x.moldura !== false ? "checked" : ""} style="width:auto"> manter a moldura do portal por cima da arte (desmarque se a arte já tem moldura)</label>
    <div id="me" style="color:var(--verm);font-size:13px;min-height:18px"></div>
    <div style="display:flex;gap:8px;justify-content:flex-end"><button class="sec" data-fecha>Cancelar</button><button id="mok">Salvar</button></div>`);
  m.querySelector("#mok").onclick = async () => { const d = { nome: m.querySelector("#mn").value.trim(), tipo: m.querySelector("#mt").value, titulo: m.querySelector("#mti").value.trim() || "Certificado", texto: m.querySelector("#mx").value.trim(), verso: m.querySelector("#mv").checked, moldura: m.querySelector("#mmo").checked, atualizado_em: new Date().toISOString(), atualizado_por: EU.email };
    try { for (const [id, k] of [["mff", "fundo_frente"], ["mfv", "fundo_verso"]]) { const fx = m.querySelector("#" + id + "-x"); if (fx && fx.checked) d[k] = null; const fi = m.querySelector("#" + id).files[0]; if (fi) { m.querySelector("#mok").textContent = "Enviando a imagem…"; d[k] = await sobeImagemCert(fi, "modelos"); } } }
    catch (e) { m.querySelector("#mok").textContent = "Salvar"; return m.querySelector("#me").textContent = e.message || String(e); }
    if (!d.nome || !d.texto) return m.querySelector("#me").textContent = "Preencha o nome e o texto.";
    if (!/\{nome\}/.test(d.texto)) return m.querySelector("#me").textContent = "O texto precisa ter o campo {nome}.";
    const r = x ? await SB.from("cert_modelos").update(d).eq("id", x.id) : await SB.from("cert_modelos").insert(d);
    if (r.error) { m.querySelector("#mok").textContent = "Salvar"; return m.querySelector("#me").textContent = /fundo_|moldura/.test(r.error.message || "") ? "Para usar arte de fundo, rode antes o certificados-fundos.sql no Supabase." : r.error.message; } fechaJanela(); telaCertConfig(); };
}

// ------------------------------------------------------------ uma atividade: configuração, aprovação, emissão
async function carregaAtiv(ev) {
  const [re, eo, en, cc, mo, si, em] = await Promise.all([
    SB.from("part_resumo_evento").select("*").eq("evento_id", ev).maybeSingle(),
    SB.from("part_eventos").select("id,nome,inicio,fim,tipo,modalidade,programa,freq_minima,local").eq("id", ev).maybeSingle(),
    SB.from("part_encontros").select("id,data,titulo").eq("evento_id", ev).order("data"),
    SB.from("cert_cursos").select("*").eq("evento_id", ev).maybeSingle(),
    SB.from("cert_modelos").select("*").eq("ativo", true).order("nome"),
    SB.from("cert_signatarios").select("*").order("ordem"),
    SB.from("cert_emissoes").select("id,numero,codigo,email,nome,emitido_em,revogado,vias,modulo").eq("evento_id", ev)]);
  for (const r of [re, eo, en, cc, mo, si, em]) if (r.error) throw r.error;
  const prog = await carregaPrograma(ev, cc.data);
  const [FI, DIR] = await Promise.all([fichaDaAtividade(ev).catch(() => ({ ini: null, ficha: {} })), diretoria().catch(() => [])]);
  if (!eo.data) throw new Error("Atividade não encontrada.");
  const envR = await SB.from("cert_envios").select("emissao_id,estado,enviado_em,erro").eq("evento_id", ev);   // fila de e-mail (017); sem a migração, segue sem
  const envM = Object.fromEntries((envR.error ? [] : envR.data || []).map(x => [x.emissao_id, x])); (em.data || []).forEach(x => x.envio = envM[x.id] || null);
  const [ins, pres] = await Promise.all([
    todas(() => SB.from("part_inscricoes").select("email,nome,valida,status,checkin_sympla").eq("evento_id", ev).order("id")),
    todas(() => SB.from("part_presencas").select("email,encontro_id,presente").eq("evento_id", ev).order("encontro_id"))]);
  const E = eo.data, encs = en.data || [], nEnc = Math.max(encs.length, 1);
  const pr = {}; pres.forEach(p => { if (p.presente) { const k = String(p.email).toLowerCase(); pr[k] = (pr[k] || 0) + 1; } });
  const emis = Object.fromEntries((em.data || []).filter(x => !x.modulo).map(x => [String(x.email).toLowerCase(), x]));
  const emisMod = {}; (em.data || []).filter(x => x.modulo).forEach(x => { const k = String(x.email).toLowerCase(); (emisMod[k] = emisMod[k] || []).push(x); });
  const prE = {}; pres.forEach(p => { if (p.presente) { const k = String(p.email).toLowerCase(); (prE[k] = prE[k] || new Set()).add(p.encontro_id); } });
  const vistos = new Set(), pessoas = [];
  ins.filter(i => i.valida).forEach(i => { const e = String(i.email).toLowerCase(); if (vistos.has(e)) return; vistos.add(e);
    const n = Math.min(pr[e] || (i.checkin_sympla ? 1 : 0), nEnc); pessoas.push({ email: e, nome: i.nome || e, presencas: n, freq: n / nEnc * 100, emissao: emis[e] || null, modulos: emisMod[e] || [], encs: prE[e] || new Set() }); });
  pessoas.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  const F = FI.ficha || {}, sigs = si.data || [];
  /* quem assina por padrão: presidência e direção acadêmica, com assinatura cadastrada */
  const sigDe = d => sigs.find(s => s.user_id && s.user_id === d.user_id);
  const padrao = ["presidente", "academico"].map(tp => DIR.find(d => d.tipo === tp && sigDe(d))).filter(Boolean).map(d => sigDe(d).id);
  const cur = cc.data || { evento_id: ev, titulo: F.titulo || E.nome, tipo_atividade: (F.tipo || E.tipo || "").toLowerCase(), modalidade: (F.modalidade || E.modalidade || "").toLowerCase(),
    periodo: F.periodo || periodoTexto(encs.length ? encs.map(x => x.data) : [E.inicio]), programacao: F.programacao || [E.programa || "", encs.length > 1 ? "Encontros:\n" + encs.map(x => `${dt(x.data)}${x.titulo ? " – " + x.titulo : ""}`).join("\n") : ""].filter(Boolean).join("\n\n"),
    carga_horaria: F.carga_horaria ? +String(F.carga_horaria).replace(",", ".") || null : null, freq_minima: null, modelo_id: (mo.data || [])[0] ? mo.data[0].id : null, signatarios: padrao, novo: true };
  prog.encs = en.data || [];
  cur._prog = prog.disciplinas.length ? marcaPrograma(prog) : "";
  return { E, encs, nEnc, cur, modelos: mo.data || [], sigs, pessoas, resumo: re.data, emis: em.data || [], ini: FI.ini, ficha: F, dir: DIR, prog };
}
async function aprovacaoStatus(cur) {
  if (!cur.aprovacao_tarefa) return null;
  const { data } = await SB.from("mutirao_docs").select("data").eq("path", "tasks/" + cur.aprovacao_tarefa).maybeSingle();
  if (!data) return { status: "sumiu" };
  const a = (data.data || {}).approval || {}; return { status: a.status || "pending", by: a.by, at: a.at, quem: data.data.assigneeKey, nome: data.data.name };
}
function docPrevia(A, p) {
  const c = A.cur, mo = A.modelos.find(x => x.id === c.modelo_id) || {};
  return { nome: p ? p.nome : "Nome da Pessoa Participante", numero: null, codigo: null, emitido_em: new Date().toISOString(), revogado: false,
    dados: { curso: c.titulo, tipo_atividade: c.tipo_atividade, carga_horaria: c.carga_horaria, periodo: c.periodo, modalidade: c.modalidade, programacao: c.programacao,
      frequencia: p ? pct(p.freq) : "100%", programa: progDoc(A.prog), verso_tipo: c.verso_tipo || "texto", verso_imagem: c.verso_imagem || null, modelo: { titulo: mo.titulo, texto: mo.texto, verso: mo.verso, fundo_frente: mo.fundo_frente || null, fundo_verso: mo.fundo_verso || null, moldura: mo.moldura !== false },
      assinaturas: (c.signatarios || []).map(id => A.sigs.find(s => s.id === id)).filter(Boolean).map(s => ({ nome: s.nome, cargo: s.cargo, assinatura: s.assinatura })) } };
}
/* situação do e-mail do certificado (fila cert_envios, migração 017; enviado pela ep-micro) */
function envioHTML(x) {
  if (x.revogado) return "";
  const v = x.envio;
  if (v && v.estado === "enviado") return `<span class="sub" title="e-mail enviado"> · ✉ ${dt(v.enviado_em)}</span>`;
  if (v && v.estado === "pendente") return `<span class="sub"> · ✉ na fila</span>`;
  if (v && v.estado === "erro") return `<span class="sub" style="color:var(--verm)" title="${esc(v.erro || "")}"> · ✉ falhou</span> <button class="link" data-env="${x.id}">reenviar</button>`;
  return ` · <button class="link" data-env="${x.id}">enviar por e-mail</button>`;
}
async function telaCertAtiv(ev) {
  app.innerHTML = `<button class="link" onclick="location.hash='#/certificados'">← certificados</button><div id="ca" style="margin-top:6px"><div class="vazio">Carregando…</div></div>`;
  let A, AP;
  try { A = await carregaAtiv(ev); AP = await aprovacaoStatus(A.cur); } catch (e) { return document.getElementById("ca").innerHTML = `<div class="cartao">${esc(e.message || e)}<div class="sub">Falta rodar o certificados.sql no Supabase?</div></div>`; }
  CERT.A = A;
  const c = A.cur, fmin = c.freq_minima != null ? +c.freq_minima : (A.E.freq_minima != null ? +A.E.freq_minima : 75);
  const mudou = c.aprovacao_versao && c.aprovacao_versao !== certMarca(c);
  const aprovado = AP && AP.status === "approved" && !mudou;
  const aptos = A.pessoas.filter(p => p.freq >= fmin), semEm = aptos.filter(p => !p.emissao);
  const vivos = A.emis.filter(x => !x.revogado), semEnvio = vivos.filter(x => !x.envio || x.envio.estado === "erro" || x.envio.estado === "cancelado");
  const nEnv = vivos.filter(x => x.envio && x.envio.estado === "enviado").length, nFila = vivos.filter(x => x.envio && x.envio.estado === "pendente").length;
  const apTxt = !AP ? `<span class="tag cinza">sem pedido</span> A emissão é liberada depois que a configuração for aprovada no Mutirão.`
    : AP.status === "sumiu" ? `<span class="tag nao">tarefa não encontrada</span> Peça a aprovação de novo.`
    : mudou ? `<span class="tag and">configuração mudou</span> Depois do pedido de aprovação a configuração foi alterada. Peça de novo.`
    : AP.status === "approved" ? `<span class="tag ok">aprovada</span> ${AP.at ? "em " + dt(AP.at) : ""}`
    : AP.status === "changes" ? `<span class="tag nao">alterações pedidas</span> Veja os comentários na tarefa do Mutirão, ajuste e peça de novo.`
    : AP.status === "rejected" ? `<span class="tag nao">rejeitada</span>` : `<span class="tag and">aguardando aprovação</span> “${esc(AP.nome || "")}”`;
  const campo = (id, rot, val, tipo = "text", extra = "") => `<label class="sub" style="display:block;margin-top:8px">${rot}</label><input id="${id}" type="${tipo}" value="${esc(val == null ? "" : val)}" style="width:100%" ${extra}>`;
  document.getElementById("ca").innerHTML = `<h1>${esc(A.E.nome)}</h1><div class="sub">${dt(A.E.inicio)} · ${esc(A.E.tipo || "")} · ${A.nEnc} encontro(s) · ${mil(A.pessoas.length)} inscrições válidas · frequência mínima ${pct(fmin)}</div>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,420px),1fr));gap:14px;margin-top:12px">
    <div class="cartao"><h2 style="margin-top:0">1. Dados do certificado</h2>
      ${A.ini ? `<div class="sub" style="margin-bottom:6px">Ligado à ficha da iniciativa <b>${esc(A.ini.name || "")}</b> no Mutirão: ao salvar, carga horária, período, modalidade, tipo e programação voltam para a ficha. ${Object.keys(A.ficha).length ? `<button class="link" id="cficha">puxar de novo da ficha</button>` : "(a ficha ainda está vazia)"}</div>` : `<div class="sub" style="margin-bottom:6px">Nenhuma iniciativa do Mutirão está ligada a esta atividade do Sympla: os dados ficam só aqui.</div>`}
      ${campo("ct", "Nome da atividade no certificado", c.titulo)}
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">${campo("cy", "Tipo (curso, seminário…)", c.tipo_atividade)}${campo("ch", "Carga horária (horas)", c.carga_horaria, "number", 'step="0.5" min="0"')}</div>
      <div style="display:grid;grid-template-columns:2fr 1fr;gap:8px">${campo("cp", "Período, como sai no texto", c.periodo)}${campo("cm", "Modalidade", c.modalidade)}</div>
      <div style="display:flex;gap:8px;align-items:flex-end;margin-top:8px;flex-wrap:wrap"><label class="sub" style="flex:1;min-width:160px">Verso<br><select id="cvt" style="width:100%"><option value="texto" ${(c.verso_tipo || "texto") === "texto" ? "selected" : ""}>Texto da programação</option><option value="tabela" ${c.verso_tipo === "tabela" ? "selected" : ""}>Tabela (cole do Excel)</option><option value="imagem" ${c.verso_tipo === "imagem" ? "selected" : ""}>Imagem</option><option value="programa" ${c.verso_tipo === "programa" ? "selected" : ""}>Programa do curso (disciplinas)</option></select></label>
        <div id="cvi-w" style="flex:1.4;min-width:200px" ${c.verso_tipo === "imagem" ? "" : "hidden"}>${imgCampo("cvi", "Imagem do verso", c.verso_imagem)}</div></div>
      <div id="cpg-w" style="margin-top:6px" ${c.verso_tipo === "programa" ? "" : "hidden"}>${resumoPrograma(A)}</div>
      <div class="sub" id="cvt-h" style="margin-top:4px">${c.verso_tipo === "tabela" ? "Copie a tabela do Excel ou do Word e cole abaixo: a primeira linha vira o cabeçalho." : c.verso_tipo === "imagem" ? "A imagem ocupa o verso; o registro com número, código e QR code continua embaixo." : ""}</div>
      <label class="sub" style="display:block;margin-top:8px">Programação (verso): conteúdo, docentes, encontros</label><textarea id="cg" rows="7" style="width:100%;font:inherit;padding:9px 11px;border:1px solid var(--linha);border-radius:9px">${esc(c.programacao || "")}</textarea>
      <div style="display:grid;grid-template-columns:2fr 1fr;gap:8px"><label class="sub" style="display:block;margin-top:8px">Modelo<br><select id="cmo" style="width:100%">${A.modelos.map(m => `<option value="${m.id}" ${m.id === c.modelo_id ? "selected" : ""}>${esc(m.nome)}</option>`).join("")}</select></label>${campo("cf", "Frequência mínima (%)", c.freq_minima, "number", `min="0" max="100" placeholder="${A.E.freq_minima != null ? A.E.freq_minima : 75}"`)}</div>
      <label class="sub" style="display:block;margin-top:8px">Quem assina</label>${quemAssinaHTML(A, c)}
      <div id="cerr" style="color:var(--verm);font-size:13px;min-height:18px"></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap"><button id="csalva">Salvar</button><button class="sec" id="cprev">Ver prévia</button></div></div>
    <div class="cartao"><h2 style="margin-top:0">2. Aprovação</h2><div class="sub" style="margin-bottom:8px">${apTxt}</div>
      ${c.novo ? `<div class="sub">Salve a configuração primeiro.</div>` : aprovado ? "" : `<button class="sec" id="cpede">${AP && !mudou && AP.status === "pending" ? "Pedir de novo" : "Pedir aprovação no Mutirão"}</button>`}
      <h2>3. Emissão</h2><div class="sub">${aptos.length} pessoa(s) com frequência de ${pct(fmin)} ou mais · ${A.emis.filter(x => !x.revogado).length} certificado(s) emitido(s).</div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px"><button id="cemite" ${aprovado && semEm.length ? "" : "disabled"}>Emitir para ${semEm.length} apto(s) sem certificado</button><button class="sec" id="cenv" ${semEnvio.length ? "" : "disabled"}>Enviar por e-mail (${semEnvio.length})</button><button class="sec" id="ccsv" ${A.emis.length ? "" : "disabled"}>Baixar lista para envio (CSV)</button>${modulosDe(A.prog).length ? `<button class="sec" id="cemod" ${aprovado ? "" : "disabled"}>Emitir certificado de módulo</button>` : ""}</div>
      ${aprovado ? "" : `<div class="sub" style="margin-top:6px">A emissão abre quando a aprovação estiver em dia.</div>`}
      <div class="sub" style="margin-top:8px">E-mail: cada certificado emitido entra sozinho na fila e sai em até 15 min, até 290 por dia (o resto nos dias seguintes). ${nEnv} enviado(s) · ${nFila} na fila.</div>
      <div class="sub" style="margin-top:10px">Cada certificado tem um link próprio. A pessoa abre, baixa em PDF e qualquer um confere a autenticidade pelo código. Cada abertura fica registrada.</div></div></div>
    <h2>Participantes</h2><div class="seg" id="cfil">${[["aptos", "Aptos"], ["abaixo", "Abaixo da frequência"], ["emitidos", "Com certificado"], ["todos", "Todos"]].map(([k, n]) => `<button data-f="${k}" class="${CERT.filtro === k ? "on" : ""}">${n}</button>`).join("")}</div>
    <div class="cartao" style="padding:0;margin-top:8px" id="cpes"></div>`;
  const pes = () => { const f = CERT.filtro, L = A.pessoas.filter(p => f === "todos" ? true : f === "emitidos" ? p.emissao || p.modulos.length : f === "abaixo" ? p.freq < fmin && !p.emissao : p.freq >= fmin);
    document.getElementById("cpes").innerHTML = !L.length ? `<div class="vazio">Ninguém aqui.</div>` : `<table><tbody>${L.map(p => { const e = p.emissao;
      return `<tr><td><b>${esc(e ? e.nome : p.nome)}</b><div class="sub">${esc(mascara(p.email))} · ${p.presencas} de ${A.nEnc} · ${pct(p.freq)}</div></td>
      <td style="text-align:right;white-space:nowrap">${p.modulos.map(x => `<span class="tag ${x.revogado ? "nao" : "ok"}" title="${esc(x.modulo)}">${esc(x.modulo)} · ${esc(x.numero)}</span> <button class="link" data-abre="${esc(x.codigo)}">abrir</button>${envioHTML(x)}${x.revogado ? "" : ` · <button class="link" data-rev="${x.id}">revogar</button>`}<br>`).join("")}${e ? `${e.revogado ? `<span class="tag nao">revogado</span>` : `<span class="tag ok">${esc(e.numero)}</span>`}<span class="sub"> ${e.vias || 0} acesso(s)</span>${envioHTML(e)}<br><button class="link" data-abre="${esc(e.codigo)}">abrir</button> · <button class="link" data-copia="${esc(e.codigo)}">copiar link</button>${e.revogado ? "" : ` · <button class="link" data-rev="${e.id}">revogar</button>`}`
        : `${p.freq >= fmin ? `<span class="tag and">apto</span>` : `<span class="tag cinza">abaixo</span>`}<br><button class="link" data-uma="${esc(p.email)}" ${aprovado ? "" : "disabled"}>emitir</button>`}</td></tr>`; }).join("")}</tbody></table>`; };
  pes();
  document.getElementById("cfil").onclick = e => { const b = e.target.closest("[data-f]"); if (!b) return; CERT.filtro = b.dataset.f; document.querySelectorAll("#cfil button").forEach(x => x.classList.toggle("on", x === b)); pes(); };
  const leForm = () => ({ evento_id: ev, titulo: document.getElementById("ct").value.trim(), tipo_atividade: document.getElementById("cy").value.trim(), carga_horaria: document.getElementById("ch").value === "" ? null : +document.getElementById("ch").value,
    periodo: document.getElementById("cp").value.trim(), modalidade: document.getElementById("cm").value.trim(), programacao: document.getElementById("cg").value.trim(), modelo_id: document.getElementById("cmo").value || null,
    freq_minima: document.getElementById("cf").value === "" ? null : +document.getElementById("cf").value, signatarios: Array.from(document.querySelectorAll("[data-csig]:checked")).map(x => x.dataset.csig).slice(0, 3),
    substituicao: (document.getElementById("csub") || {}).checked || false, verso_tipo: document.getElementById("cvt").value, verso_imagem: (document.getElementById("cvi-x") || {}).checked ? null : (A.cur.verso_imagem || null) });
  document.getElementById("cvt").onchange = e => { const v = e.target.value; document.getElementById("cvi-w").hidden = v !== "imagem"; document.getElementById("cpg-w").hidden = v !== "programa"; document.getElementById("cvt-h").textContent = v === "tabela" ? "Copie a tabela do Excel ou do Word e cole abaixo: a primeira linha vira o cabeçalho." : v === "imagem" ? "A imagem ocupa o verso; o registro com número, código e QR code continua embaixo." : ""; };
  document.getElementById("cvi").onchange = async e => { const fi = e.target.files[0]; if (!fi) return; const er = document.getElementById("cerr"); er.textContent = "Enviando a imagem do verso…";
    try { A.cur.verso_imagem = await sobeImagemCert(fi, "versos/" + String(ev).replace(/[^\w-]/g, "")); document.getElementById("cvi-pv").innerHTML = `<img src="${esc(A.cur.verso_imagem)}" style="max-height:82px;max-width:100%">`; er.textContent = "Imagem enviada. Salve para guardar."; } catch (x) { er.textContent = x.message || String(x); } };
  document.getElementById("cprev").onclick = () => { Object.assign(A.cur, leForm()); cssCert(); const p = A.pessoas.find(x => x.freq >= fmin);
    const m = janela(`<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px"><b>Prévia${p ? " com " + esc(p.nome) : ""}</b><button class="sec peq" data-fecha>Fechar</button></div><div style="overflow:auto;background:#EDEAE1;padding:10px;border-radius:8px"><div style="zoom:.55">${window.CertRender.html(docPrevia(A, p), { base: location.origin })}</div></div>`, true); };
  document.getElementById("csalva").onclick = async () => { const d = leForm(), er = document.getElementById("cerr");
    if (!d.titulo || !d.carga_horaria || !d.periodo) return er.textContent = "Preencha nome, carga horária e período.";
    if (!d.modelo_id) return er.textContent = "Escolha o modelo (crie em “Assinaturas e modelos”).";
    if (!d.signatarios.length) return er.textContent = "Marque quem assina.";
    const regra = regraExecutivo(A, d.signatarios, d.substituicao); if (regra) return er.textContent = regra;
    delete d.substituicao;
    const reg = { ...d, aprovacao_tarefa: A.cur.aprovacao_tarefa || null, aprovacao_versao: A.cur.aprovacao_versao || null, atualizado_em: new Date().toISOString(), atualizado_por: EU.email };
    let r = await SB.from("cert_cursos").upsert(reg);
    if (r.error && /verso_(tipo|imagem)/.test(r.error.message || "")) { delete reg.verso_tipo; delete reg.verso_imagem; r = await SB.from("cert_cursos").upsert(reg); if (!r.error) er.textContent = "Salvo, mas o verso em tabela ou imagem só funciona depois de rodar o certificados-fundos.sql no Supabase."; }
    if (r.error) return er.textContent = r.error.message;
    if (A.ini) { const nf = { ...(A.ficha || {}), tipo: d.tipo_atividade || A.ficha.tipo, carga_horaria: d.carga_horaria != null ? String(d.carga_horaria) : A.ficha.carga_horaria, periodo: d.periodo, modalidade: d.modalidade || A.ficha.modalidade,
      programacao: d.programacao, atualizadaEm: new Date().toISOString() }; if (!nf.titulo && d.titulo !== A.E.nome) nf.titulo = d.titulo;
      await SB.rpc("mutirao_merge_doc", { p_path: "tasks/" + A.ini.id, p_patch: { ficha: nf } }); }
    telaCertAtiv(ev); };
  const bf = document.getElementById("cficha"); if (bf) bf.onclick = () => { const F = A.ficha; const put = (id, v) => { if (v != null && v !== "") document.getElementById(id).value = v; };
    put("ct", F.titulo); put("cy", (F.tipo || "").toLowerCase()); put("ch", F.carga_horaria ? String(F.carga_horaria).replace(",", ".") : ""); put("cp", F.periodo); put("cm", (F.modalidade || "").toLowerCase()); put("cg", F.programacao);
    document.getElementById("cerr").textContent = "Campos atualizados com a ficha. Salve para guardar."; };
  const bpg = document.getElementById("cpg"); if (bpg) bpg.onclick = () => { if (A.cur.novo) return document.getElementById("cerr").textContent = "Salve os dados do certificado antes de montar o programa."; editaPrograma(A, ev); };
  const bmo = document.getElementById("cemod"); if (bmo) bmo.onclick = () => { const regra = regraExecutivo(A, c.signatarios || [], true, true); if (regra) return alert(regra); emiteModulo(A, ev, fmin); };
  const bp = document.getElementById("cpede"); if (bp) bp.onclick = () => pedeAprovacao(A, ev);
  const be = document.getElementById("cemite"); be.onclick = () => { const regra = regraExecutivo(A, c.signatarios || [], true, true); if (regra) return alert(regra); emite(A, ev, semEm); };
  document.getElementById("ccsv").onclick = () => baixaCsv(A);
  document.getElementById("cenv").onclick = () => enviaEmail(ev, semEnvio.map(x => x.id));
  document.getElementById("cpes").onclick = async e => { const t = e.target;
    if (t.dataset.abre) window.open("/certificado/?c=" + encodeURIComponent(t.dataset.abre), "_blank", "noopener");
    else if (t.dataset.copia) { try { await navigator.clipboard.writeText(location.origin + "/certificado/?c=" + t.dataset.copia); t.textContent = "copiado"; } catch { prompt("Link do certificado:", location.origin + "/certificado/?c=" + t.dataset.copia); } }
    else if (t.dataset.env) enviaEmail(ev, [t.dataset.env]);
    else if (t.dataset.uma) { const p = A.pessoas.find(x => x.email === t.dataset.uma); if (p.freq < fmin && !confirm(`${p.nome} tem frequência de ${pct(p.freq)}, abaixo de ${pct(fmin)}. Emitir mesmo assim?`)) return; emite(A, ev, [p]); }
    else if (t.dataset.rev) { const mot = prompt("Motivo da revogação (fica registrado e aparece na validação):"); if (!mot) return;
      const r = await SB.from("cert_emissoes").update({ revogado: true, revogado_motivo: mot, revogado_em: new Date().toISOString() }).eq("id", t.dataset.rev); if (r.error) return alert(r.error.message); telaCertAtiv(ev); } };
}
async function emite(A, ev, lista) {
  if (!lista.length) return;
  const nomes = lista.map(p => ({ ...p })), m = janela(`<h2 style="margin-top:0">Emitir ${lista.length} certificado(s)</h2><div class="sub">Confira os nomes: é assim que saem impressos. Corrija acentos e maiúsculas se precisar. Depois da emissão o nome não muda (para corrigir, revogue e emita de novo).</div>
    <div style="max-height:46vh;overflow:auto;margin-top:8px">${nomes.map((p, i) => `<div style="display:flex;gap:6px;align-items:center;margin:4px 0"><input data-ni="${i}" value="${esc(p.nome)}" style="flex:1"><span class="sub">${pct(p.freq)}</span></div>`).join("")}</div>
    <div id="eer" style="color:var(--verm);font-size:13px;min-height:18px"></div><div style="display:flex;gap:8px;justify-content:flex-end"><button class="sec" data-fecha>Cancelar</button><button id="eok">Emitir</button></div>`);
  m.querySelector("#eok").onclick = async () => { const b = m.querySelector("#eok"); b.disabled = true; b.textContent = "Emitindo…";
    m.querySelectorAll("[data-ni]").forEach(i => nomes[+i.dataset.ni].nome = i.value.trim() || nomes[+i.dataset.ni].nome);
    const pessoas = nomes.map(p => ({ email: p.email, nome: p.nome, frequencia: pct(p.freq), presencas: p.presencas, encontros: A.nEnc }));
    let feitos = 0;
    for (let i = 0; i < pessoas.length; i += 200) { const r = await SB.rpc("cert_emitir", { p_evento: ev, p_pessoas: pessoas.slice(i, i + 200) });
      if (r.error) { b.disabled = false; b.textContent = "Emitir"; return m.querySelector("#eer").textContent = r.error.message; } feitos += (r.data || []).length; }
    await registraNoMutirao(ev, `${feitos} certificado(s) emitido(s) pelo portal de participantes para “${A.cur.titulo}”.`);
    fechaJanela(); telaCertAtiv(ev); };
}
async function enviaEmail(ev, ids) {
  if (!ids.length || !confirm(`Pôr ${ids.length} certificado(s) na fila de e-mail? Cada pessoa recebe o link do próprio certificado.`)) return;
  const r = await SB.rpc("cert_envio_reenviar", { p_ids: ids });
  if (r.error) return alert(/cert_envio/.test(r.error.message || "") ? "Falta rodar a migração 017 (envio por e-mail) no banco." : r.error.message);
  telaCertAtiv(ev);
}
function baixaCsv(A) {
  const L = A.emis.filter(e => !e.revogado), q = s => `"${String(s == null ? "" : s).replace(/"/g, '""')}"`;
  const csv = "﻿" + ["nome;email;modulo;numero;codigo;link"].concat(L.map(e => [e.nome, e.email, e.modulo || "", e.numero, e.codigo, location.origin + "/certificado/?c=" + e.codigo].map(q).join(";"))).join("\r\n");
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" })); a.download = "certificados-" + (A.cur.titulo || "atividade").replace(/[^\wÀ-ú]+/g, "-").slice(0, 60) + ".csv"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 3000);
}

// ------------------------------------------------------------ programa do curso (verso com disciplinas, 016_cert_programa.sql)
// Curso longo = um evento do Sympla com vários encontros. Disciplinas com módulo, docentes (cadastro único), carga horária,
// período, ementa e os encontros de cada uma. Campos extras livres para o que conselhos de educação pedirem.
// Módulo parcial (raro): certificado próprio do módulo, com só as disciplinas dele.
async function carregaPrograma(ev, curso) {
  const base = { disciplinas: [], extras: (curso && curso.extras) || [], ementa: !!(curso && curso.verso_ementa), docentes: [] };
  if (!curso) return base;
  const d = await SB.from("cert_disciplinas").select("*").eq("evento_id", ev).order("ordem");
  if (d.error) return { ...base, falta: true };
  const ids = (d.data || []).map(x => x.id);
  const [l, o] = await Promise.all([ids.length ? SB.from("cert_disciplina_docentes").select("*").in("disciplina_id", ids).order("ordem") : { data: [] }, SB.from("cert_docentes").select("*").order("nome").limit(5000)]);
  const O = Object.fromEntries((o.data || []).map(x => [x.id, x]));
  return { ...base, docentes: o.data || [], disciplinas: (d.data || []).map(x => ({ ...x, encontros: x.encontros || [], docentes: (l.data || []).filter(k => k.disciplina_id === x.id).map(k => O[k.docente_id]).filter(Boolean) })) };
}
/* o programa como vai para o certificado (mesmo formato da função cert_programa do banco) */
/* datas dos encontros marcados, como sai no verso quando a disciplina não tem data digitada: 06/04, 13/04/2027 */
const datasEnc = (ids, encs) => { const L = (encs || []).filter(e => (ids || []).includes(e.id)).map(e => String(e.data).slice(0, 10)).sort(); if (!L.length) return null;
  return L.map(d => d.slice(8, 10) + "/" + d.slice(5, 7)).join(", ") + "/" + L.at(-1).slice(0, 4); };
function progDoc(pg, modulo) {
  const D = (pg.disciplinas || []).filter(x => !modulo || (x.modulo || "") === modulo).map(x => ({ modulo: x.modulo || null, nome: x.nome, ementa: x.ementa || null, carga_horaria: x.carga_horaria, periodo: x.periodo || datasEnc(x.encontros, pg.encs),
    docentes: (x.docentes || []).map(o => ({ nome: o.nome, titulacao: o.titulacao || null, instituicao: o.instituicao || null })) }));
  return { disciplinas: D, extras: pg.extras || [], ementa: !!pg.ementa, carga_total: D.reduce((a, x) => a + (+x.carga_horaria || 0), 0) };
}
const marcaPrograma = pg => JSON.stringify(progDoc(pg));
const modulosDe = pg => [...new Set((pg.disciplinas || []).map(x => x.modulo).filter(Boolean))];
function resumoPrograma(A) {
  const pg = A.prog, n = pg.disciplinas.length, soma = progDoc(pg).carga_total, mods = modulosDe(pg).length, ch = +A.cur.carga_horaria || 0;
  if (pg.falta) return `<div class="sub" style="color:var(--verm)">Falta rodar a migração 016_cert_programa.sql no Supabase.</div>`;
  return `<div class="sub">${n ? `${n} disciplina(s)${mods ? ` em ${mods} módulo(s)` : ""} · soma ${String(soma).replace(".", ",")} h${ch && soma !== ch ? ` <b style="color:var(--verm)">· diferente da carga horária do certificado (${String(ch).replace(".", ",")} h)</b>` : ""}${(pg.extras || []).length ? ` · ${pg.extras.length} informação(ões) complementar(es)` : ""}` : "Nenhuma disciplina ainda."}</div>
    <button class="sec peq" id="cpg" style="margin-top:4px">${n ? "Editar programa" : "Montar programa"}</button>`;
}
function editaPrograma(A, ev) {
  const pg = A.prog, ENC = A.encs || [];
  let R = pg.disciplinas.map(x => ({ modulo: x.modulo || "", nome: x.nome, carga_horaria: x.carga_horaria == null ? "" : String(x.carga_horaria).replace(".", ","), periodo: x.periodo || "", ementa: x.ementa || "",
    encontros: [...(x.encontros || [])], docentes: (x.docentes || []).map(o => o.nome).join("; ") }));
  const CAD = Object.fromEntries((pg.docentes || []).map(o => [o.nome.toLowerCase(), { ...o }]));
  const extrasTxt = (pg.extras || []).map(e => `${e.rotulo || ""}: ${e.valor || ""}`).join("\n");
  const inp = "width:100%;font:inherit;padding:6px 8px;border:1px solid var(--linha);border-radius:7px";
  const m = janela(`<div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><h2 style="margin:0">Programa do curso</h2><button class="sec peq" data-fecha>Fechar</button></div>
    <div class="sub" style="margin:4px 0 10px">Sai no verso do certificado, agrupado por módulo, com a carga horária de cada disciplina e o total. Os certificados já emitidos não mudam. Mudar o programa pede nova aprovação.</div>
    <details style="margin-bottom:10px"><summary class="sub" style="cursor:pointer">Colar de uma planilha</summary><div class="sub" style="margin:6px 0">Copie do Excel as colunas, nesta ordem: <b>Módulo · Disciplina · Docentes · CH · Data(s) · Ementa</b> (docentes separados por ponto e vírgula). Substitui a lista abaixo.</div>
      <textarea id="pgcola" rows="4" style="${inp}"></textarea><button class="sec peq" id="pgimp" style="margin-top:4px">Usar a planilha colada</button></details>
    <div id="pgl"></div><button class="sec peq" id="pgadd" style="margin-top:6px">+ Disciplina</button>
    <datalist id="pgmods"></datalist><datalist id="pgdocs">${(pg.docentes || []).map(o => `<option value="${esc(o.nome)}">`).join("")}</datalist>
    <h2>Docentes deste curso</h2><div class="sub">Como saem no verso. A titulação fica no cadastro único e vale para os próximos cursos.</div><div id="pgd" style="margin-top:6px"></div>
    <h2>Informações complementares</h2><div class="sub">O que o conselho de educação pedir. Uma por linha, no formato <b>Rótulo: valor</b>. Ex.: Ato de autorização: Parecer CME nº 12/2026</div>
    <textarea id="pgx" rows="4" style="${inp};margin-top:6px">${esc(extrasTxt)}</textarea>
    <label class="sub" style="display:flex;gap:6px;align-items:center;margin-top:8px"><input type="checkbox" id="pge" ${pg.ementa ? "checked" : ""} style="width:auto"> imprimir a ementa de cada disciplina no verso</label>
    <div id="pgerr" style="color:var(--verm);font-size:13px;min-height:18px"></div>
    <div style="display:flex;gap:8px;justify-content:flex-end"><button class="sec" data-fecha>Cancelar</button><button id="pgok">Salvar programa</button></div>`, true);
  const nomesDoc = () => [...new Set(R.flatMap(x => String(x.docentes).split(";").map(t => t.trim()).filter(Boolean)).map(t => t.toLowerCase()))].map(k => R.flatMap(x => String(x.docentes).split(";").map(t => t.trim())).find(t => t.toLowerCase() === k));
  const le = () => { m.querySelectorAll("[data-r]").forEach(el => { const [i, k] = el.dataset.r.split(":"); if (k === "enc") return; R[+i][k] = el.value; });
    m.querySelectorAll("[data-enc]").forEach(el => { const [i, id] = [+el.dataset.enc, el.value]; const L = R[i].encontros.filter(x => x !== id); if (el.checked) L.push(id); R[i].encontros = L; });
    m.querySelectorAll("[data-dt]").forEach(el => { const [k, c] = [el.dataset.dt.split("|")[0], el.dataset.dt.split("|")[1]]; CAD[k] = CAD[k] || { nome: el.dataset.nome }; CAD[k][c] = el.value; }); };
  const docs = () => { const L = nomesDoc(); m.querySelector("#pgd").innerHTML = !L.length ? `<div class="sub">Nenhum docente nas disciplinas.</div>` : `<table><tbody>${L.map(n => { const k = n.toLowerCase(), o = CAD[k] || {};
    return `<tr><td style="width:30%"><b>${esc(n)}</b>${o.id ? "" : ` <span class="tag and">novo</span>`}</td><td><input data-dt="${esc(k)}|titulacao" data-nome="${esc(n)}" value="${esc(o.titulacao || "")}" placeholder="Titulação (ex.: Doutora em Direito)" style="${inp}"></td><td><input data-dt="${esc(k)}|instituicao" data-nome="${esc(n)}" value="${esc(o.instituicao || "")}" placeholder="Instituição (opcional)" style="${inp}"></td></tr>`; }).join("")}</tbody></table>`; };
  const desenha = () => {
    m.querySelector("#pgmods").innerHTML = [...new Set(R.map(x => x.modulo).filter(Boolean))].map(x => `<option value="${esc(x)}">`).join("");
    const soma = R.reduce((a, x) => a + (+String(x.carga_horaria).replace(",", ".") || 0), 0);
    m.querySelector("#pgl").innerHTML = !R.length ? `<div class="sub">Nenhuma disciplina. Use “+ Disciplina” ou cole de uma planilha.</div>` : R.map((x, i) => `<div class="cartao" style="padding:8px 10px;margin:6px 0">
      <div style="display:grid;grid-template-columns:1.1fr 2fr .5fr 1fr auto;gap:6px;align-items:end">
        <label class="sub">Módulo<input data-r="${i}:modulo" list="pgmods" value="${esc(x.modulo)}" style="${inp}"></label>
        <label class="sub">Disciplina<input data-r="${i}:nome" value="${esc(x.nome)}" style="${inp}"></label>
        <label class="sub">CH (h)<input data-r="${i}:carga_horaria" value="${esc(x.carga_horaria)}" inputmode="decimal" style="${inp}"></label>
        <label class="sub">Data(s)<input data-r="${i}:periodo" value="${esc(x.periodo)}" placeholder="${esc(datasEnc(x.encontros, ENC) || "dos encontros marcados")}" style="${inp}"></label>
        <div style="white-space:nowrap"><button class="link" data-up="${i}" title="subir">↑</button> <button class="link" data-dn="${i}" title="descer">↓</button> <button class="link" data-rm="${i}" title="tirar">✕</button></div></div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-top:4px">
        <label class="sub">Docentes (separe com ;)<input data-r="${i}:docentes" list="pgdocs" value="${esc(x.docentes)}" style="${inp}"></label>
        <label class="sub">Ementa<input data-r="${i}:ementa" value="${esc(x.ementa)}" placeholder="opcional" style="${inp}"></label></div>
      ${ENC.length ? `<details style="margin-top:4px" ${ENC.length > 1 && !x.encontros.length && !x.periodo ? "open" : ""}><summary class="sub" style="cursor:pointer">Encontros desta disciplina (${x.encontros.length}) · dão as datas no verso e a frequência do certificado de módulo</summary><div style="display:flex;flex-wrap:wrap;gap:4px 12px;margin-top:4px">${ENC.map(e => `<label class="sub" style="display:flex;gap:4px;align-items:center"><input type="checkbox" data-enc="${i}" value="${esc(e.id)}" ${x.encontros.includes(e.id) ? "checked" : ""} style="width:auto">${dt(e.data)}${e.titulo ? " · " + esc(e.titulo) : ""}</label>`).join("")}</div></details>` : ""}</div>`).join("") +
      `<div class="sub" style="text-align:right">Total: <b>${String(soma).replace(".", ",")} h</b>${+A.cur.carga_horaria && soma !== +A.cur.carga_horaria ? ` <span style="color:var(--verm)">(o certificado diz ${String(A.cur.carga_horaria).replace(".", ",")} h)</span>` : ""}</div>`;
    docs(); };
  desenha();
  m.querySelector("#pgl").addEventListener("change", e => { if (e.target.matches("[data-r$=':docentes'],[data-r$=':carga_horaria']")) { le(); desenha(); } });
  m.querySelector("#pgl").addEventListener("click", e => { const b = e.target.closest("[data-up],[data-dn],[data-rm]"); if (!b) return; le();
    const i = +(b.dataset.up || b.dataset.dn || b.dataset.rm); if (b.dataset.rm != null) R.splice(i, 1); else { const j = b.dataset.up != null ? i - 1 : i + 1; if (j < 0 || j >= R.length) return; [R[i], R[j]] = [R[j], R[i]]; } desenha(); });
  m.querySelector("#pgadd").onclick = () => { le(); const ult = R[R.length - 1]; R.push({ modulo: ult ? ult.modulo : "", nome: "", carga_horaria: "", periodo: "", ementa: "", encontros: [], docentes: "" }); desenha(); };
  m.querySelector("#pgimp").onclick = () => { const L = m.querySelector("#pgcola").value.split(/\r?\n/).filter(l => l.trim()).map(l => l.split("\t").map(c => c.trim()));
    if (!L.length) return; if (L[0].length < 2) return m.querySelector("#pgerr").textContent = "Não achei colunas: copie direto do Excel (as colunas vêm separadas por tabulação).";
    const cab = /disciplina/i.test(L[0][1] || "") ? L.shift() : null; void cab;
    R = L.map(c => ({ modulo: c[0] || "", nome: c[1] || "", docentes: (c[2] || "").replace(/\s*[,/]\s*(?=[A-ZÀ-Ú])/g, "; "), carga_horaria: c[3] || "", periodo: c[4] || "", ementa: c[5] || "", encontros: [] }));
    m.querySelector("#pgerr").textContent = `${R.length} disciplina(s) lidas da planilha. Confira e salve.`; desenha(); };
  m.querySelector("#pgok").onclick = async () => { le(); const er = m.querySelector("#pgerr"), b = m.querySelector("#pgok");
    if (R.some(x => !String(x.nome).trim())) return er.textContent = "Toda disciplina precisa de nome (ou tire a linha vazia).";
    if (R.some(x => x.carga_horaria !== "" && !(+String(x.carga_horaria).replace(",", ".") >= 0))) return er.textContent = "Carga horária precisa ser um número (ex.: 4 ou 2,5).";
    const extras = m.querySelector("#pgx").value.split(/\r?\n/).map(l => l.trim()).filter(Boolean).map(l => { const i = l.indexOf(":"); return i > 0 ? { rotulo: l.slice(0, i).trim(), valor: l.slice(i + 1).trim() } : { rotulo: "", valor: l }; });
    const disc = R.map(x => ({ modulo: x.modulo.trim(), nome: x.nome.trim(), carga_horaria: String(x.carga_horaria).replace(",", ".").trim(), periodo: x.periodo.trim(), ementa: x.ementa.trim(), encontros: x.encontros,
      docentes: String(x.docentes).split(";").map(t => t.trim()).filter(Boolean).map(n => { const o = CAD[n.toLowerCase()] || {}; return { nome: o.id ? o.nome : n, titulacao: o.titulacao || "", instituicao: o.instituicao || "" }; }) }));
    b.disabled = true; b.textContent = "Salvando…";
    const r = await SB.rpc("cert_programa_salvar", { p_evento: ev, p_disciplinas: disc, p_extras: extras, p_ementa: m.querySelector("#pge").checked });
    if (r.error) { b.disabled = false; b.textContent = "Salvar programa"; return er.textContent = /cert_programa_salvar/.test(r.error.message || "") ? "Falta rodar a migração 016_cert_programa.sql no Supabase." : r.error.message; }
    fechaJanela(); telaCertAtiv(ev); };
}
/* certificado de um módulo só: escolhe o módulo, confere período e quem recebe (frequência pelos encontros do módulo, se marcados) */
function emiteModulo(A, ev, fmin) {
  const mods = modulosDe(A.prog); if (!mods.length) return;
  const m = janela(`<h2 style="margin-top:0">Certificado de módulo</h2><div class="sub">Para quem fez só parte do curso. Sai com o nome “${esc(A.cur.titulo)} – módulo”, só as disciplinas do módulo e a carga horária delas.</div>
    <label class="sub" style="display:block;margin-top:8px">Módulo<select id="emm" style="width:100%">${mods.map(x => `<option>${esc(x)}</option>`).join("")}</select></label>
    <label class="sub" style="display:block;margin-top:8px">Período do módulo, como sai no texto<input id="emp" style="width:100%"></label>
    <div class="sub" style="margin-top:8px" id="emi"></div><div id="eml" style="max-height:40vh;overflow:auto;margin-top:4px"></div>
    <div id="emer" style="color:var(--verm);font-size:13px;min-height:18px"></div><div style="display:flex;gap:8px;justify-content:flex-end"><button class="sec" data-fecha>Cancelar</button><button id="emok">Emitir</button></div>`);
  let L = [];
  const monta = () => { const md = m.querySelector("#emm").value, D = A.prog.disciplinas.filter(x => (x.modulo || "") === md), encM = [...new Set(D.flatMap(x => x.encontros || []))];
    const datas = A.encs.filter(e => encM.includes(e.id)).map(e => e.data); m.querySelector("#emp").value = datas.length ? periodoTexto(datas) : A.cur.periodo || "";
    m.querySelector("#emi").textContent = `${D.length} disciplina(s), ${String(D.reduce((a, x) => a + (+x.carga_horaria || 0), 0)).replace(".", ",")} h. ` + (encM.length ? `Frequência contada nos ${encM.length} encontro(s) do módulo.` : `Nenhum encontro marcado nas disciplinas: a frequência mostrada é a do curso todo.`);
    L = A.pessoas.filter(p => !p.modulos.some(x => x.modulo === md && !x.revogado)).map(p => { const n = encM.length ? encM.filter(id => p.encs.has(id)).length : p.presencas, tot = encM.length || A.nEnc;
      return { ...p, presencas: n, nEnc: tot, freq: n / tot * 100 }; }).sort((a, b) => b.freq - a.freq || a.nome.localeCompare(b.nome, "pt-BR"));
    m.querySelector("#eml").innerHTML = L.map((p, i) => `<div style="display:flex;gap:6px;align-items:center;margin:3px 0"><input type="checkbox" data-mi="${i}" ${p.freq >= fmin && !p.emissao ? "checked" : ""} style="width:auto"><input data-mn="${i}" value="${esc(p.nome)}" style="flex:1"><span class="sub">${pct(p.freq)}${p.emissao ? " · já tem o do curso" : ""}</span></div>`).join("") || `<div class="sub">Ninguém sem este certificado.</div>`; };
  m.querySelector("#emm").onchange = monta; monta();
  m.querySelector("#emok").onclick = async () => { const b = m.querySelector("#emok"), md = m.querySelector("#emm").value;
    const sel = [...m.querySelectorAll("[data-mi]:checked")].map(x => { const p = L[+x.dataset.mi]; return { email: p.email, nome: (m.querySelector(`[data-mn="${x.dataset.mi}"]`).value || p.nome).trim(), frequencia: pct(p.freq), presencas: p.presencas, encontros: p.nEnc }; });
    if (!sel.length) return m.querySelector("#emer").textContent = "Marque quem recebe.";
    b.disabled = true; b.textContent = "Emitindo…"; let feitos = 0;
    for (let i = 0; i < sel.length; i += 200) { const r = await SB.rpc("cert_emitir", { p_evento: ev, p_pessoas: sel.slice(i, i + 200), p_modulo: md, p_periodo: m.querySelector("#emp").value.trim() || null });
      if (r.error) { b.disabled = false; b.textContent = "Emitir"; return m.querySelector("#emer").textContent = r.error.message; } feitos += (r.data || []).length; }
    await registraNoMutirao(ev, `${feitos} certificado(s) do módulo “${md}” emitido(s) para “${A.cur.titulo}”.`);
    fechaJanela(); telaCertAtiv(ev); };
}

// ------------------------------------------------------------ ligação com o Mutirão
const cRid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-5);

/* ---------- integração com o Mutirão (20/11/2026) ----------
   Diretoria: o cargo de cada pessoa vem da tela Equipe do Mutirão (meta/ep → equipe[].cargo). Assinam a Diretora/o Diretor-Presidente
   e a Diretora/o Diretor Acadêmico. A Diretora/o Diretor Executivo só assina se, na data da emissão, quem preside estiver de férias
   (registro de férias do Mutirão) e ninguém estiver respondendo pelo cargo. A assinatura de cada pessoa fica no banco, ligada ao
   usuário (cert_signatarios.user_id): o nome e o cargo vêm do Mutirão, nunca digitados.
   Dados do certificado: vêm da ficha da iniciativa no Mutirão e, ao salvar aqui, voltam para ela. */
const cargoTipo = c => /presid/i.test(c || "") ? "presidente" : /acad/i.test(c || "") ? "academico" : /execut/i.test(c || "") ? "executivo" : "";
async function diretoria() {
  const [me, pe, fe, pr] = await Promise.all([SB.from("mutirao_docs").select("data").eq("path", "meta/ep").maybeSingle(),
    SB.from("mutirao_docs").select("id,data->>linkedUser").eq("col", "people"),
    SB.from("mutirao_docs").select("data").eq("col", "ferias"),
    SB.from("mutirao_profiles").select("id,name")]);
  const P = {}; (pe.data || []).forEach(x => { if (x.linkedUser) P["x:" + x.id] = x.linkedUser; });
  const N = {}; (pr.data || []).forEach(x => N[x.id] = x.name);
  const uid = k => String(k || "").startsWith("u:") ? String(k).slice(2) : P[k] || null;
  const eq = ((me.data && me.data.data && me.data.data.equipe) || []).filter(p => !p.inativo && cargoTipo(p.cargo));
  const ferias = (fe.data || []).map(x => x.data || {});
  return eq.map(p => { const u = uid(p.key); const chaves = [p.key, u ? "u:" + u : null].filter(Boolean);
    return { key: p.key, user_id: u, nome: (u && N[u]) || p.nome, cargo: p.cargo, tipo: cargoTipo(p.cargo),
      deFerias: d => ferias.some(f => chaves.includes(f.key) && f.ini <= d && f.fim >= d) }; });
}
async function fichaDaAtividade(ev) { const ini = await iniciativaDe(ev); return ini ? { ini, ficha: ini.ficha || {} } : { ini: null, ficha: {} }; }


function quemAssinaHTML(A, c) {
  const hojeD = hoje(), sel = c.signatarios || [], sigDe = d => A.sigs.find(s => s.user_id && s.user_id === d.user_id);
  const pres = A.dir.find(d => d.tipo === "presidente"), presFerias = pres ? pres.deFerias(hojeD) : false;
  if (!A.dir.length) return `<div class="sub">Ninguém com cargo de direção no Mutirão. Na tela Equipe (férias) do Mutirão, preencha a coluna “Cargo na direção”.</div>`;
  const linhas = A.dir.slice().sort((a, b) => ["presidente", "academico", "executivo"].indexOf(a.tipo) - ["presidente", "academico", "executivo"].indexOf(b.tipo)).map(d => { const s = sigDe(d);
    const exec = d.tipo === "executivo", bloqueado = !s || (exec && !presFerias && !sel.includes(s && s.id));
    const nota = !s ? " · ainda sem assinatura cadastrada (a própria pessoa cadastra em “Assinaturas e modelos”)" : exec ? (presFerias ? " · pode assinar: a presidência está de férias hoje" : " · só assina quando a presidência estiver de férias e ninguém responder pelo cargo") : "";
    return `<label style="display:flex;gap:6px;align-items:flex-start;font-size:14px;margin:3px 0;${bloqueado ? "opacity:.6" : ""}"><input type="checkbox" ${s ? `data-csig="${s.id}"` : ""} data-tipo="${d.tipo}" ${s && sel.includes(s.id) ? "checked" : ""} ${bloqueado ? "disabled" : ""} style="width:auto;margin-top:3px"> <span>${esc(d.nome)} <span class="sub">· ${esc(d.cargo)}${nota}</span></span></label>`; }).join("");
  const antigas = A.sigs.filter(s => !s.user_id && sel.includes(s.id));
  return linhas + (antigas.length ? `<div class="sub" style="margin-top:4px">Assinatura antiga, sem usuário ligado: ${antigas.map(s => esc(s.nome)).join(", ")}. Troque pela da diretoria.</div>${antigas.map(s => `<input type="checkbox" data-csig="${s.id}" checked hidden>`).join("")}` : "") +
    (presFerias ? `<label style="display:flex;gap:6px;align-items:flex-start;font-size:13.5px;margin-top:6px"><input type="checkbox" id="csub" style="width:auto;margin-top:3px" ${sel.some(id => (A.sigs.find(s => s.id === id) || {}).cargo && cargoTipo((A.sigs.find(s => s.id === id) || {}).cargo) === "executivo") ? "checked" : ""}> <span>Confirmo que a presidência está de férias e que ninguém está respondendo pelo cargo nesta data (condição para a direção executiva assinar).</span></label>` : "");
}
/* regra: a direção executiva só assina com a presidência de férias na data da emissão e sem substituto respondendo */
function regraExecutivo(A, ids, confirmou, naEmissao) {
  const exec = ids.map(id => A.sigs.find(s => s.id === id)).filter(s => s && cargoTipo(s.cargo) === "executivo");
  if (!exec.length) return "";
  const pres = A.dir.find(d => d.tipo === "presidente");
  if (pres && !pres.deFerias(hoje())) return naEmissao ? "A direção executiva está entre quem assina, mas a presidência não está de férias hoje. Troque quem assina (e peça a aprovação de novo) antes de emitir." : "A direção executiva só pode assinar quando a presidência estiver de férias na data da emissão.";
  if (!confirmou) return "Confirme que ninguém está respondendo pela presidência nesta data.";
  if (ids.some(id => { const s = A.sigs.find(x => x.id === id); return s && cargoTipo(s.cargo) === "presidente"; })) return "Com a presidência de férias, desmarque a assinatura da presidência.";
  return "";
}

async function iniciativaDe(ev) {   // a iniciativa do Mutirão que tem esta atividade do Sympla vinculada (cf.sympla)
  const { data } = await SB.from("mutirao_docs").select("id,data").eq("col", "tasks").filter("data->cf->sympla", "cs", JSON.stringify([ev])).limit(1);
  return data && data[0] ? { id: data[0].id, ...data[0].data } : null;
}
async function registraNoMutirao(ev, texto) {
  try { const ini = await iniciativaDe(ev); if (!ini) return; const { data: { user } } = await SB.auth.getUser(); const id = cRid(), t = new Date().toISOString();
    await SB.from("mutirao_docs").insert({ path: "activity/" + id, col: "activity", id, data: { taskId: ini.id, by: "u:" + user.id, at: t, text: texto }, updated_at: t, updated_by: user.id }); } catch {}
}
async function pedeAprovacao(A, ev) {
  const { data: me } = await SB.from("mutirao_docs").select("data").eq("path", "meta/ep").maybeSingle();
  const eq = ((me && me.data && me.data.equipe) || []).filter(p => !p.inativo && ["diretoria", "coordenacao"].includes(p.vinculo)).sort((a, b) => String(a.nome).localeCompare(b.nome, "pt-BR"));
  const ini = await iniciativaDe(ev);
  const m = janela(`<h2 style="margin-top:0">Pedir aprovação no Mutirão</h2><div class="sub">Vira uma tarefa de aprovação${ini ? ` dentro da iniciativa “${esc(ini.name)}”` : ""}, com o resumo do certificado e o link para a prévia. Quando aprovada lá, a emissão abre aqui.</div>
    <label class="sub" style="display:block;margin-top:10px">Quem aprova</label><select id="aq" style="width:100%">${eq.map(p => `<option value="${esc(p.key)}">${esc(p.nome)} (${esc(p.vinculo)})</option>`).join("")}</select>
    ${ini ? "" : `<div class="sub" style="margin-top:6px">Nenhuma iniciativa do Mutirão está ligada a esta atividade do Sympla; a tarefa fica avulsa, com quem aprova.</div>`}
    <div id="aer" style="color:var(--verm);font-size:13px;min-height:18px"></div><div style="display:flex;gap:8px;justify-content:flex-end"><button class="sec" data-fecha>Cancelar</button><button id="aok">Pedir aprovação</button></div>`);
  m.querySelector("#aok").onclick = async () => { const b = m.querySelector("#aok"); b.disabled = true;
    try { const { data: { user } } = await SB.auth.getUser(); const meK = "u:" + user.id, quem = m.querySelector("#aq").value, c = A.cur, id = cRid(), t = new Date().toISOString();
      const sigs = (c.signatarios || []).map(s => A.sigs.find(x => x.id === s)).filter(Boolean).map(s => `${s.nome} (${s.cargo})${s.assinatura ? "" : " – sem imagem de assinatura"}`);
      const link = location.origin + "/participantes/#/certificados/" + encodeURIComponent(ev);
      const notes = `Certificado da atividade “${c.titulo}”.\nTipo: ${c.tipo_atividade || "—"} · Carga horária: ${c.carga_horaria} h · ${c.periodo} · ${c.modalidade || ""}\nAssinam: ${sigs.join("; ") || "—"}\nAptos hoje: ${A.pessoas.filter(p => p.freq >= (c.freq_minima != null ? +c.freq_minima : (A.E.freq_minima != null ? +A.E.freq_minima : 75))).length}\n\nPrévia e emissão: ${link}`;
      const d = { name: "Aprovar certificado: " + c.titulo, notes, notesHtml: esc(notes).replace(/\n/g, "<br>").replace(esc(link), `<a href="${esc(link)}">${esc(link)}</a>`), projectId: ini ? ini.projectId : null, sectionId: ini ? ini.sectionId || null : null, parentId: ini ? ini.id : null,
        assigneeKey: quem, due: new Date(Date.now() + 3 * 864e5).toISOString().slice(0, 10), start: null, completed: false, completedAt: null, followers: [meK, quem], createdAt: t, createdBy: meK, order: Date.now(), attachments: [], kind: "approval",
        approval: { status: "pending", by: null, at: null }, cert: { evento: ev } };
      let r = await SB.from("mutirao_docs").insert({ path: "tasks/" + id, col: "tasks", id, data: d, updated_at: t, updated_by: user.id }); if (r.error) throw r.error;
      if (ini) await SB.rpc("mutirao_merge_doc", { p_path: "tasks/" + ini.id, p_patch: { nsub: (+ini.nsub || 0) + 1 } });
      if (quem !== meK && quem.startsWith("u:")) { const nid = cRid(); await SB.from("mutirao_docs").insert({ path: "inbox/" + nid, col: "inbox", id: nid, data: { to: quem, kind: "approval_request", taskId: id, taskName: d.name, projectId: d.projectId, by: meK, at: t, read: false, archived: false }, updated_at: t, updated_by: user.id }); }
      r = await SB.from("cert_cursos").update({ aprovacao_tarefa: id, aprovacao_versao: certMarca(c) }).eq("evento_id", ev); if (r.error) throw r.error;
      fechaJanela(); telaCertAtiv(ev);
    } catch (e) { b.disabled = false; m.querySelector("#aer").textContent = e.message || String(e); } };
}
