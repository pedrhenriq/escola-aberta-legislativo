/* Ponte do sistema de credenciamento com o Mutirão (20/11/2026).
   - Edital ↔ iniciativa do Mutirão: liga a uma iniciativa existente ou cria uma a partir do modelo "edital" do Mutirão.
   - Cronograma do edital → datas das etapas da iniciativa (as etapas sem par no modelo viram marcos).
   - Cada memorando gerado em Publicações vira um marco: histórico da iniciativa, nota na etapa e lista de publicações.
   - Números da avaliação (inscritas, habilitadas, credenciadas) vão para a iniciativa.
   - E-mail do memorando: arquivo .eml com o .docx anexado (rascunho para o Outlook) ou e-mail sem anexo.
   Carregado depois do script principal; usa ed(), lista(), hab(), merito(), peca(), bloqueio(), corpoDocx(),
   nomeArquivo(), configDe(), DB, EDITAIS, dados, ui, esc, toast, porExtenso, souCoord, DEMO, CFG. */
(function () {
  "use strict";
  if (!window.supabase || !CFG.url || !CFG.key) return;
  const MSB = window.supabase.createClient(CFG.url, CFG.key);
  const MT = { membro: null, user: null, ini: {}, carregando: false };
  const rid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-5);
  const agora = () => new Date().toISOString();
  const addDias = (iso, n) => { const d = new Date(iso + "T12:00:00"); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
  const fdata = iso => { const m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? m[3] + "/" + m[2] + "/" + m[1] : ""; };
  const sem = s => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

  async function quem() {
    if (MT.user) return MT.user;
    const { data } = await MSB.auth.getSession(); const u = data && data.session && data.session.user; if (!u) return null;
    MT.user = { id: u.id, key: "u:" + u.id }; return MT.user;
  }
  async function membro() {
    if (MT.membro !== null) return MT.membro;
    try { if (!(await quem())) return (MT.membro = false); const r = await MSB.rpc("mutirao_is_member"); MT.membro = !r.error && r.data === true; }
    catch (e) { MT.membro = false; }
    return MT.membro;
  }
  async function doc(path) { const r = await MSB.from("mutirao_docs").select("id,data").eq("path", path).maybeSingle(); if (r.error) throw r.error; return r.data ? { id: r.data.id, ...r.data.data } : null; }
  async function grava(col, id, data) { const u = await quem(); const r = await MSB.from("mutirao_docs").insert({ path: col + "/" + id, col, id, data, updated_at: agora(), updated_by: u.id }); if (r.error) throw r.error; return id; }
  async function junta(path, patch) { const r = await MSB.rpc("mutirao_merge_doc", { p_path: path, p_patch: patch }); if (r.error) throw r.error; }
  async function subtarefas(id) { const r = await MSB.from("mutirao_docs").select("id,data").eq("col", "tasks").eq("data->>parentId", id); if (r.error) throw r.error; return (r.data || []).map(x => ({ id: x.id, ...x.data })); }
  async function historico(taskId, texto) { const u = await quem(); try { await grava("activity", rid(), { taskId, by: u.key, at: agora(), text: texto }); } catch (e) {} }
  async function novaTarefa(campos) {
    const u = await quem(), id = rid();
    const t = { name: "", notes: "", notesHtml: null, projectId: null, sectionId: null, parentId: null, assigneeKey: null, due: null, start: null, completed: false, completedAt: null,
      followers: [u.key], createdAt: agora(), createdBy: u.key, order: Date.now(), attachments: [], kind: "task", ...campos };
    await grava("tasks", id, t); return id;
  }

  /* ---------- números e cronograma ---------- */
  function resumo(e) {
    const L = (dados.cands[e.id] || []), n = f => L.filter(f).length;
    return { edital: e.numero, inscritas: L.length, habilitadas: n(c => ["hab", "pend"].includes(hab(c))), com_pendencia: n(c => hab(c) === "pend"),
      nao_habilitadas: n(c => hab(c) === "nao"), credenciadas: n(c => merito(c) === "cred"), nao_credenciadas: n(c => merito(c) === "naocred"),
      em_analise: n(c => ["analise", "duvida"].includes(hab(c)) || ["analise", "duvida"].includes(merito(c))), atualizado: agora() };
  }
  // "01 a 12/03/2027" → {ini:2027-03-01, fim:2027-03-12}; "até 26/03/2027" → {fim}; sem data → null
  function datas(txt) {
    const s = String(txt || ""), all = [...s.matchAll(/(\d{1,2})\/(\d{1,2})\/(\d{4})/g)].map(m => m[3] + "-" + m[2].padStart(2, "0") + "-" + m[1].padStart(2, "0"));
    if (!all.length) return null; const fim = all[all.length - 1]; let ini = all.length > 1 ? all[0] : null;
    const p = s.match(/^\D*(\d{1,2})\s*(?:a|-|–|até)\s*\d{1,2}\/(\d{1,2})\/(\d{4})/); if (!ini && p) ini = p[3] + "-" + p[2].padStart(2, "0") + "-" + p[1].padStart(2, "0");
    return { ini, fim };
  }
  // qual etapa do modelo recebe a data de cada linha do cronograma
  const PARES = [[/inscri/, /encerramento das inscri|inscri/], [/saneamento|pendenc/, null], [/habilita/, /habilita/], [/preliminar/, /resultado preliminar/],
    [/recurso/, /recurso/], [/definitiv|final|homolog/, /resultado final|resultado definitivo|homolog/], [/sorteio/, /sorteio/], [/publica.*edital|edital.*publica/, /publicacao do edital/]];
  function parDe(etapa, subs) {
    const e = sem(etapa); for (const [a, b] of PARES) if (a.test(e)) return b ? subs.find(s => s.kind !== "group" && b.test(sem(s.name))) || null : null;
    return subs.find(s => s.kind !== "group" && sem(s.name).includes(e)) || null;
  }
  async function aplicaCronograma(e, iniId) {
    const ini = await doc("tasks/" + iniId); if (!ini) throw new Error("A iniciativa não existe mais no Mutirão.");
    let subs = await subtarefas(iniId), feitas = 0, novas = 0, grupo = subs.find(s => s.kind === "group" && /cronograma do edital/i.test(s.name));
    const maxOrd = () => subs.reduce((m, s) => Math.max(m, s.order || 0), 0) + 1000;
    for (const [etapa, quando] of (e.crono || [])) {
      const d = datas(quando); if (!d) continue;
      let alvo = subs.find(s => s.cred && s.cred.etapa === etapa) || parDe(etapa, subs.filter(s => !s.cred || s.cred.etapa === etapa));
      if (alvo) { const patch = { due: d.fim, cred: { edital: e.id, etapa } }; if (d.ini) patch.start = d.ini; await junta("tasks/" + alvo.id, patch); Object.assign(alvo, patch); feitas++; continue; }
      if (!grupo) { const gid = await novaTarefa({ name: "Cronograma do edital", kind: "group", parentId: iniId, projectId: ini.projectId, sectionId: ini.sectionId, order: maxOrd(), followers: [] });
        grupo = { id: gid, kind: "group", name: "Cronograma do edital", order: maxOrd() }; subs.push(grupo); }
      const id = await novaTarefa({ name: etapa, kind: "milestone", parentId: iniId, projectId: ini.projectId, sectionId: ini.sectionId, due: d.fim, start: d.ini || null, order: maxOrd(), cred: { edital: e.id, etapa } });
      subs.push({ id, name: etapa, kind: "milestone", cred: { edital: e.id, etapa }, order: maxOrd() }); novas++;
    }
    await junta("tasks/" + iniId, { nsub: subs.filter(s => s.kind !== "group").length });
    return { feitas, novas };
  }
  async function guardaLigacao(e, ligacao) {
    e.mutirao = ligacao; const er = await DB.salvarEdital({ id: e.id, numero: e.numero, titulo: e.titulo, config: configDe(e) });
    if (er) throw new Error(er);
  }
  async function enviaNumeros(e, extra) {
    const id = e.mutirao && e.mutirao.taskId; if (!id || !(await membro())) return false;
    const t = await doc("tasks/" + id); if (!t) return false;
    await junta("tasks/" + id, { cred: { ...(t.cred || {}), ...resumo(e), ...(extra || {}) } }); return true;
  }

  /* ---------- janelas ---------- */
  function janela(html) {
    fecha(); const m = document.createElement("div"); m.id = "mtj";
    m.style.cssText = "position:fixed;inset:0;background:rgba(16,21,31,.5);z-index:60;display:flex;align-items:flex-start;justify-content:center;padding:5vh 12px;overflow:auto";
    m.innerHTML = '<div class="box" role="dialog" aria-modal="true" style="background:var(--surface);max-width:620px;width:100%;display:block;padding:18px 20px">' + html + "</div>";
    m.addEventListener("click", ev => { if (ev.target === m || ev.target.closest("[data-mt-fecha]")) fecha(); });
    document.body.appendChild(m); const f = m.querySelector("input,select"); if (f) f.focus(); return m;
  }
  function fecha() { const m = document.getElementById("mtj"); if (m) m.remove(); }
  const erroEm = (m, msg) => { const x = m.querySelector(".mt-erro"); if (x) x.textContent = msg; };

  async function ligarExistente(e) {
    const termo = (e.numero.match(/\d+\/\d{4}/) || [""])[0] || e.titulo.split(/\s+/).filter(w => w.length > 4)[0] || "";
    const m = janela('<h2 style="margin-top:0">Ligar a uma iniciativa do Mutirão</h2><p class="note">Procure pelo nome da iniciativa. As de tipo “edital” aparecem primeiro.</p>' +
      '<label class="ctl">Nome<input type="search" id="mtq" value="' + esc(termo) + '"></label><div id="mtr" style="margin-top:8px;max-height:50vh;overflow:auto"></div><p class="mt-erro" style="color:var(--bad)"></p>' +
      '<div class="row" style="justify-content:flex-end"><button class="btn" data-mt-fecha>Cancelar</button></div>');
    const busca = async () => {
      const q = m.querySelector("#mtq").value.trim(), box = m.querySelector("#mtr"); box.innerHTML = '<p class="note">Procurando…</p>';
      let sel = MSB.from("mutirao_docs").select("id,data").eq("col", "tasks").is("data->>parentId", null).limit(40);
      q.split(/\s+/).filter(Boolean).forEach(w => { sel = sel.ilike("data->>name", "%" + w + "%"); });
      const r = await sel; if (r.error) { box.innerHTML = '<p class="note">' + esc(r.error.message) + "</p>"; return; }
      const L = (r.data || []).map(x => ({ id: x.id, ...x.data })).filter(t => !t.completed).sort((a, b) => ([].concat((b.cf || {}).tipo || []).includes("edital") - [].concat((a.cf || {}).tipo || []).includes("edital")));
      box.innerHTML = L.length ? L.map(t => '<button class="btn" style="display:block;width:100%;text-align:left;margin:4px 0" data-mt-esc="' + esc(t.id) + '"><strong>' + esc(t.name) + "</strong>" +
        ([].concat((t.cf || {}).tipo || []).includes("edital") ? ' <span class="note">· edital</span>' : "") + (t.due ? ' <span class="note">· ' + fdata(t.due) + "</span>" : "") + "</button>").join("") : '<p class="note">Nenhuma iniciativa em aberto com esse nome.</p>';
    };
    let tm; m.querySelector("#mtq").addEventListener("input", () => { clearTimeout(tm); tm = setTimeout(busca, 300); }); busca();
    m.addEventListener("click", async ev => { const b = ev.target.closest("[data-mt-esc]"); if (!b) return; b.disabled = true;
      try { const id = b.dataset.mtEsc, t = await doc("tasks/" + id);
        await junta("tasks/" + id, { cf: { ...(t.cf || {}), credenciamento: e.id }, cred: { ...(t.cred || {}), ...resumo(e) } });
        await guardaLigacao(e, { taskId: id, nome: t.name, em: agora() });
        await historico(id, "Iniciativa ligada ao Edital " + e.numero + " no sistema de credenciamento.");
        const r = (e.crono || []).length ? await aplicaCronograma(e, id) : null;
        fecha(); toast("Ligado a “" + t.name + "”" + (r ? ": " + r.feitas + " etapa(s) com data do edital" + (r.novas ? ", " + r.novas + " marco(s) novo(s)" : "") : "")); render();
      } catch (er) { b.disabled = false; erroEm(m, er.message || String(er)); } });
  }

  async function criarIniciativa(e) {
    const [pr, tp, ex] = await Promise.all([MSB.from("mutirao_docs").select("id,data").eq("col", "projects"), doc("templates/edital").catch(() => null),
      MSB.from("mutirao_docs").select("data").eq("col", "tasks").is("data->>parentId", null).not("data->cf->tipo", "is", null).limit(400)]);
    const projs = (pr.data || []).map(x => ({ id: x.id, ...x.data })).filter(p => !p.archived).sort((a, b) => String(a.name).localeCompare(b.name, "pt"));
    // projeto e seção padrão: onde estão as iniciativas em execução
    const cont = {}; (ex.data || []).forEach(x => { const t = x.data; if ((t.cf || {}).etapa === "exec") { const k = t.projectId + "|" + t.sectionId; cont[k] = (cont[k] || 0) + 1; } });
    const [pPad, sPad] = (Object.entries(cont).sort((a, b) => b[1] - a[1])[0] || [""])[0].split("|");
    const pre = (e.crono || []).map(r => [r[0], datas(r[1])]).find(r => r[1] && /preliminar/.test(sem(r[0])));
    const ancora = pre ? addDias(pre[1].fim, -5) : addDias(new Date().toISOString().slice(0, 10), 40);
    const fim = (e.crono || []).map(r => datas(r[1])).filter(Boolean).map(d => d.fim).sort().pop() || null;
    const passos = tp ? (tp.subs || []).filter(s => s.kind !== "group").length : 0;
    const secOpts = pid => ((projs.find(p => p.id === pid) || {}).sections || []).map(s => '<option value="' + esc(s.id) + '"' + (s.id === sPad ? " selected" : "") + ">" + esc(s.name) + "</option>").join("");
    const m = janela('<h2 style="margin-top:0">Criar a iniciativa no Mutirão</h2><p class="note">A iniciativa nasce com o tipo “edital”' + (passos ? ", com os " + passos + " passos do modelo de edital do Mutirão" : "") +
      ". As datas do cronograma do edital entram nas etapas correspondentes; as que não têm par viram marcos.</p>" +
      '<label class="ctl">Nome da iniciativa<input type="text" id="mtn" value="' + esc("Edital " + e.numero + " – " + e.titulo) + '"></label>' +
      '<div class="grid2"><label class="ctl">Projeto<select id="mtp">' + projs.map(p => '<option value="' + esc(p.id) + '"' + (p.id === pPad ? " selected" : "") + ">" + esc(p.name) + "</option>").join("") + "</select></label>" +
      '<label class="ctl">Seção<select id="mts">' + secOpts(pPad || (projs[0] || {}).id) + "</select></label></div>" +
      (passos ? '<label class="ctl">Dia de referência do modelo (dia 0 = avaliação pela CAC)<input type="date" id="mta" value="' + ancora + '"><span class="dica">Os passos do modelo são contados a partir deste dia; depois as datas do cronograma do edital substituem as do modelo.</span></label>' +
        '<label class="row" style="gap:6px;align-items:center"><input type="checkbox" id="mtm" checked style="width:auto"> usar os passos do modelo de edital</label>' : '<p class="note">O Mutirão ainda não tem o modelo de edital; a iniciativa nasce só com as etapas do cronograma.</p>') +
      '<p class="mt-erro" style="color:var(--bad)"></p><div class="row" style="justify-content:flex-end"><button class="btn" data-mt-fecha>Cancelar</button><button class="btn pri" id="mtok">Criar</button></div>');
    m.querySelector("#mtp").addEventListener("change", ev => { m.querySelector("#mts").innerHTML = secOpts(ev.target.value); });
    m.querySelector("#mtok").addEventListener("click", async () => {
      const b = m.querySelector("#mtok"), nome = m.querySelector("#mtn").value.trim(), pid = m.querySelector("#mtp").value, sid = m.querySelector("#mts").value || null;
      const usa = passos && m.querySelector("#mtm").checked, anc = passos ? m.querySelector("#mta").value : null;
      if (!nome || !pid) return erroEm(m, "Informe o nome e o projeto.");
      b.disabled = true; b.textContent = "Criando…";
      try {
        const u = await quem();
        const id = await novaTarefa({ name: nome, projectId: pid, sectionId: sid, assigneeKey: u.key, due: fim, notesHtml: usa ? tp.notesHtml || null : null, tags: usa ? tp.tags || [] : [],
          fromTpl: usa ? "edital" : null, cf: { tipo: "edital", etapa: "exec", credenciamento: e.id }, cred: resumo(e) });
        let ord = 0, n = 0;
        if (usa) for (const s of tp.subs || []) { ord += 1000;
          const base = { name: s.name, kind: s.kind || "task", parentId: id, projectId: pid, sectionId: sid, order: ord };
          if (s.kind === "group") { await novaTarefa({ ...base, followers: [] }); continue; }
          await novaTarefa({ ...base, due: anc && s.offset != null ? addDias(anc, s.offset) : null, ...(s.cond ? { cond: s.cond } : {}), ...(s.adm ? { adm: s.adm } : {}) }); n++; }
        if (n) await junta("tasks/" + id, { nsub: n });
        await guardaLigacao(e, { taskId: id, nome, em: agora() });
        await historico(id, "Iniciativa criada pelo sistema de credenciamento para o Edital " + e.numero + ".");
        const r = await aplicaCronograma(e, id);
        fecha(); toast("Iniciativa criada no Mutirão" + (n ? " com " + n + " passos" : "") + "; " + r.feitas + " etapa(s) com data do edital" + (r.novas ? ", " + r.novas + " marco(s) novo(s)" : "") + "."); render();
      } catch (er) { b.disabled = false; b.textContent = "Criar"; erroEm(m, er.message || String(er)); }
    });
  }

  /* ---------- quadro na tela do Edital ---------- */
  async function preencheQuadro() {
    const box = document.getElementById("mt-quadro"), e = ed(); if (!box || !e) return;
    if (!(await membro())) { box.innerHTML = '<strong>Mutirão</strong><span class="note">' + (MT.user ? "Sua conta não faz parte da equipe do Mutirão; a ligação com as iniciativas fica com quem faz." : "Entre com a conta do Mutirão para ligar este edital a uma iniciativa.") + "</span>"; return; }
    const L = e.mutirao, coord = souCoord();
    if (!L || !L.taskId) { box.innerHTML = '<strong>Mutirão</strong><span>Este edital ainda não está ligado a uma iniciativa do Mutirão. Com a ligação, o cronograma vira datas das etapas, cada memorando gerado vira um marco e os números da avaliação aparecem na iniciativa.</span>' +
      (coord ? '<div class="row"><button class="btn pri" data-a="mt-criar">Criar a iniciativa no Mutirão</button><button class="btn" data-a="mt-ligar">Ligar a uma iniciativa existente</button></div>' : '<span class="note">A ligação é feita pela Coordenação.</span>'); return; }
    let t = null; try { t = await doc("tasks/" + L.taskId); } catch (er) {}
    if (!t) { box.innerHTML = '<strong>Mutirão</strong><span>A iniciativa ligada (“' + esc(L.nome || L.taskId) + '”) não foi encontrada.</span>' + (coord ? '<div class="row"><button class="btn" data-a="mt-ligar">Ligar a outra</button><button class="btn" data-a="mt-desligar">Desfazer a ligação</button></div>' : ""); return; }
    const subs = await subtarefas(L.taskId).catch(() => []), at = subs.filter(s => s.kind !== "group"), feitos = at.filter(s => s.completed).length;
    const prox = at.filter(s => !s.completed && s.due).sort((a, b) => a.due.localeCompare(b.due))[0], pubs = (t.cred || {}).pubs || [];
    box.innerHTML = '<strong>Mutirão</strong><span>Ligado à iniciativa <a href="/mutirao/#tarefa-' + esc(L.taskId) + '" target="_blank" rel="noopener">' + esc(t.name) + "</a>" + (t.completed ? " (concluída)" : "") + ". " + feitos + " de " + at.length + " etapas concluídas" +
      (prox ? "; próxima: " + esc(prox.name) + " em " + fdata(prox.due) : "") + ".</span>" +
      (pubs.length ? '<span class="note">Memorandos registrados: ' + pubs.map(p => "MEMO EP " + esc(p.memo) + " (" + esc(p.peca) + ", " + fdata(p.data) + ")").join("; ") + ".</span>" : "") +
      '<span class="note">Números na iniciativa: ' + ((t.cred || {}).atualizado ? "atualizados em " + new Date(t.cred.atualizado).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : "ainda não enviados") + ".</span>" +
      '<div class="row"><button class="btn" data-a="mt-numeros">Atualizar números no Mutirão</button>' + (coord ? '<button class="btn" data-a="mt-crono">Levar as datas do cronograma</button><button class="btn" data-a="mt-desligar">Desfazer a ligação</button>' : "") + "</div>";
  }
  const vEditalBase = vEdital;
  vEdital = function () {
    const h = vEditalBase(), e = ed(); if (!e || ui.editando) return h;
    setTimeout(preencheQuadro, 0);
    return h.replace(/<\/div>$/, '<div class="box" id="mt-quadro" style="display:flex;flex-direction:column;gap:6px"><strong>Mutirão</strong><span class="note">Carregando…</span></div></div>');
  };

  /* ---------- Publicações: marco no Mutirão e e-mail ---------- */
  const PECA = { hab: "resultado preliminar de habilitação", pre: "resultado preliminar" };
  async function registraMarco(tipo, o) {
    const e = ed(), id = e && e.mutirao && e.mutirao.taskId; if (!id || o.versao === "int" || !(await membro())) return;
    try {
      const t = await doc("tasks/" + id); if (!t) return;
      const ant = ((t.cred || {}).pubs || []), ja = ant.find(p => p.memo === o.memo && p.tipo === tipo);
      const pubs = ant.filter(p => p !== ja).concat([{ tipo, peca: PECA[tipo], memo: o.memo, data: o.data, doe: o.doe || null, em: agora() }]);
      await junta("tasks/" + id, { cred: { ...(t.cred || {}), ...resumo(e), pubs } });
      if (ja && ja.data === o.data && (ja.doe || null) === (o.doe || null)) return;   // mesmo memorando gerado de novo: não repete o registro
      await historico(id, "MEMO EP " + o.memo + " gerado no credenciamento: " + PECA[tipo] + " do Edital " + e.numero + ". Publicação " + (o.doe ? "prevista no Diário Oficial de " + fdata(o.doe) : "na próxima edição do Diário Oficial") + ".");
      const subs = await subtarefas(id), rx = tipo === "hab" ? /habilita/ : /preliminar/;
      const alvo = subs.find(s => s.kind !== "group" && !s.completed && rx.test(sem(s.name)) && /publica|resultado/.test(sem(s.name))) || subs.find(s => s.kind !== "group" && !s.completed && rx.test(sem(s.name)));
      if (alvo) { const linha = "MEMO EP " + o.memo + " gerado em " + fdata(o.data) + (o.doe ? "; publicação prevista para " + fdata(o.doe) : "") + ".";
        await junta("tasks/" + alvo.id, { notes: (alvo.notes ? alvo.notes + "\n" : "") + linha, notesHtml: alvo.notesHtml ? alvo.notesHtml + "<br>" + esc(linha) : null, ...(o.doe ? { due: o.doe } : {}) }); }
      toast("Marco registrado na iniciativa do Mutirão" + (alvo ? " (etapa “" + alvo.name + "”)" : "") + ".");
    } catch (er) { toast("O memorando foi gerado, mas não consegui registrar no Mutirão: " + (er.message || er)); }
  }
  const baixarDocxBase = baixarDocx;
  baixarDocx = async function () {
    const tipo = ui.pub, o = Object.assign({}, ui.pubOpts), bl = bloqueio(tipo), vale = o.memo && !(bl && o.versao !== "int");
    await baixarDocxBase(); if (vale) registraMarco(tipo, o);
  };

  // mesmo .docx do botão "Baixar .docx", devolvido como arquivo em memória
  async function docxBlob(P, o) {
    const r = await fetch("modelos/memo-publicacao.docx", { cache: "no-cache" }); if (!r.ok) throw new Error("modelo do memorando não encontrado (" + r.status + ")");
    const zip = await JSZip.loadAsync(await r.arrayBuffer()), nome = nomeArquivo(P, o), d = await zip.file("word/document.xml").async("string"), core = await zip.file("docProps/core.xml").async("string");
    zip.file("word/document.xml", d.replace("__CORPO__", corpoDocx(P, o)));
    zip.file("docProps/core.xml", core.replace("__TITULO__", XE(nome.replace(/\.docx$/, ""))).replace(/__DATA__/g, agora().replace(/\.\d+Z$/, "Z")));
    return { nome, blob: await zip.generateAsync({ type: "blob", mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", compression: "DEFLATE" }) };
  }
  const b64 = async blob => { const u = new Uint8Array(await blob.arrayBuffer()); let s = ""; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
  const b64txt = t => btoa(unescape(encodeURIComponent(t)));
  const quebra = s => s.replace(/.{1,76}/g, "$&\r\n");
  const cabUtf = t => "=?UTF-8?B?" + b64txt(t) + "?=";
  function mailOpts() { let o = {}; try { o = JSON.parse(localStorage.getItem("ep-cred-mail") || "{}"); } catch (e) {} return Object.assign({ para: "", cc: "" }, o); }
  function textoEmail(P, o) {
    const e = ed(), nome = nomeArquivo(P, o);
    return { assunto: "MEMO EP nº " + o.memo + " – publicação: " + PECA[ui.pub] + " do Edital " + e.numero,
      corpo: "Prezados,\n\nEncaminhamos o MEMO EP nº " + o.memo + ", com o " + PECA[ui.pub] + " do processo de credenciamento de que trata o Edital " + e.numero + " (" + e.titulo + "), para publicação " +
        (o.doe ? "na edição de " + porExtenso(o.doe) + " do Diário Oficial da Cidade" : "na próxima edição disponível do Diário Oficial da Cidade") + ".\n\nO texto a publicar está a partir da segunda página do arquivo anexo (" + nome + ").\n\nAtenciosamente,\n\n" + (o.assin || "") + "\n" + (o.cargo || "") + "\nEscola do Parlamento" };
  }
  async function geraEml() {
    const P = peca(ui.pub), o = ui.pubOpts, bl = bloqueio(ui.pub), M = mailOpts();
    if (o.versao === "int") return toast("O e-mail sai só com a versão para publicação.");
    if (bl) return toast("Publicação bloqueada: " + bl); if (!o.memo) return toast("Informe o número do memorando");
    const { nome, blob } = await docxBlob(P, o), T = textoEmail(P, o), fr = "ep" + rid();
    const eml = ["X-Unsent: 1", "To: " + M.para, ...(M.cc ? ["Cc: " + M.cc] : []), "Subject: " + cabUtf(T.assunto), "MIME-Version: 1.0", 'Content-Type: multipart/mixed; boundary="' + fr + '"', "",
      "--" + fr, "Content-Type: text/plain; charset=utf-8", "Content-Transfer-Encoding: base64", "", quebra(b64txt(T.corpo)),
      "--" + fr, "Content-Type: application/vnd.openxmlformats-officedocument.wordprocessingml.document; name=\"" + nome + "\"", "Content-Disposition: attachment; filename=\"" + nome + "\"", "Content-Transfer-Encoding: base64", "",
      quebra(await b64(blob)), "--" + fr + "--", ""].join("\r\n");
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([eml], { type: "message/rfc822" })); a.download = nome.replace(/\.docx$/, ".eml");
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    toast("E-mail gerado com o memorando anexo. Abra o arquivo .eml no Outlook."); registraMarco(ui.pub, Object.assign({}, o));
  }
  function abreMailto() {
    const P = peca(ui.pub), o = ui.pubOpts, M = mailOpts(), T = textoEmail(P, o);
    if (!o.memo) return toast("Informe o número do memorando");
    location.href = "mailto:" + encodeURIComponent(M.para).replace(/%40/g, "@").replace(/%2C/g, ",") + "?" + (M.cc ? "cc=" + encodeURIComponent(M.cc) + "&" : "") +
      "subject=" + encodeURIComponent(T.assunto) + "&body=" + encodeURIComponent(T.corpo + "\n\n[anexe o arquivo " + nomeArquivo(P, o) + "]");
  }
  const vPubBase = vPub;
  vPub = function () {
    const h = vPubBase(), e = ed(), M = mailOpts(), lig = e && e.mutirao && e.mutirao.taskId;
    const box = '<div class="box"><strong>Enviar o memorando por e-mail</strong><div class="grid2">' +
      '<label class="ctl" for="mt-para">Para<input type="text" id="mt-para" data-mt-mail="para" value="' + esc(M.para) + '" placeholder="e-mail da SGA.1"></label>' +
      '<label class="ctl" for="mt-cc">Cópia<input type="text" id="mt-cc" data-mt-mail="cc" value="' + esc(M.cc) + '" placeholder="opcional"></label></div>' +
      '<div class="row"><button class="btn pri" data-a="mt-eml">E-mail com o .docx anexo (.eml)</button><button class="btn" data-a="mt-mailto">Abrir e-mail sem anexo</button></div>' +
      '<span class="note">O arquivo .eml traz destinatários, assunto, texto e o memorando anexo. No Outlook do Windows ele abre como rascunho pronto para enviar. No Mac, abra com o Outlook (botão direito › Abrir com); se ele abrir só para leitura, use “Encaminhar”. “Abrir e-mail sem anexo” preenche tudo no Outlook e você anexa o .docx baixado.</span>' +
      '<span class="note">' + (lig ? "Ao gerar o memorando (.docx ou e-mail), o marco é registrado na iniciativa “" + esc(e.mutirao.nome || "") + "” do Mutirão." : "Este edital não está ligado a uma iniciativa do Mutirão (tela Edital).") + "</span></div>";
    return h.replace(/(<div class="tw"><div class="pub" id="pub">)/, box + "$1");
  };

  /* ---------- ações ---------- */
  document.addEventListener("input", ev => { const t = ev.target.closest("[data-mt-mail]"); if (!t) return; const o = mailOpts(); o[t.dataset.mtMail] = t.value.trim(); try { localStorage.setItem("ep-cred-mail", JSON.stringify(o)); } catch (e) {} });
  window.addEventListener("click", async ev => {
    const b = ev.target.closest("[data-a^='mt-']"); if (!b || b.disabled) return; ev.stopImmediatePropagation(); ev.preventDefault();
    const a = b.dataset.a, e = ed();
    try {
      if (a === "mt-ligar") return ligarExistente(e);
      if (a === "mt-criar") return criarIniciativa(e);
      if (a === "mt-eml") { b.disabled = true; try { await geraEml(); } finally { b.disabled = false; } return; }
      if (a === "mt-mailto") return abreMailto();
      if (a === "mt-numeros") { b.disabled = true; const ok = await enviaNumeros(e); toast(ok ? "Números enviados à iniciativa." : "Não foi possível enviar os números."); return preencheQuadro(); }
      if (a === "mt-crono") { b.disabled = true; const r = await aplicaCronograma(e, e.mutirao.taskId); toast(r.feitas + " etapa(s) com data do edital" + (r.novas ? ", " + r.novas + " marco(s) novo(s)" : "") + "."); return preencheQuadro(); }
      if (a === "mt-desligar") { if (!confirm("Desfazer a ligação deste edital com a iniciativa do Mutirão? Nada é apagado no Mutirão.")) return;
        const id = e.mutirao.taskId; const t = await doc("tasks/" + id).catch(() => null);
        if (t) { const cf = { ...(t.cf || {}) }; delete cf.credenciamento; await junta("tasks/" + id, { cf }); }
        await guardaLigacao(e, null); toast("Ligação desfeita."); render(); }
    } catch (er) { b.disabled = false; toast("Mutirão: " + (er.message || er)); }
  }, true);
  if (ui.fase === "app") render();   // a primeira tela foi desenhada antes desta ponte carregar
})();
