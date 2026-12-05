/* Portal de participantes: as telas do computador da Escola (localhost:3100) no portal online — 20/11/2026.
   Painel, Participantes, Categorias, Atividades, ficha de cada pessoa e Sincronização.
   As telas são as mesmas do Mac (ponte/web/app.html), copiadas sem mudar a lógica; o que muda é de onde vêm os dados:
   uma camada (api, abaixo) responde às mesmas rotas do servidor local usando o Supabase:
     • leitura: tabelas part_* (que o Mac publica), funções part_lista/part_grupos e os números do Painel (part_painel);
     • presença: grava direto em part_presencas, como o check-in;
     • as demais mudanças (encontros, frequência, tipo, temas, notas, nova atividade, certificados…) entram na fila
       part_edicoes; o Mac aplica com as mesmas ações do painel local e publica de novo (em geral, menos de um minuto).
   Limpeza dos dados e Importar: desde 22/11/2026 também aqui (o motor roda na máquina da Oracle). */
window.MAC = (function () {
"use strict";
const SBc = () => SB;                       // cliente do Supabase do portal (index.html)
const app = { set innerHTML(h) { pagina().innerHTML = h; }, get innerHTML() { return pagina().innerHTML; },
  querySelectorAll: s => pagina().querySelectorAll(s), querySelector: s => pagina().querySelector(s) };
const pagina = () => document.getElementById("app");
let ROTA_N = 0;
let FILTROS = { tipos: [], anos: [], freq_minima: 75, listas: [] };
const autor = () => (EU && (EU.nome || EU.email)) || "";
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const dt = s => { if (!s) return "—"; const m = String(s).match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[3]}/${m[2]}/${m[1]}` : esc(s); };
const mil = n => n == null ? "—" : Number(n).toLocaleString("pt-BR");
const pct = v => v == null ? "—" : String(v).replace(".", ",") + "%";
function situacaoTag(a) {
  if (!a.valida) return `<span class="tag cinza">${esc(a.status_pedido || "inscrição inválida")}</span>`;
  if (!a.concluida) return a.realizados ? `<span class="tag and">em andamento · ${a.presentes}/${a.realizados}</span>` : `<span class="tag cinza">a realizar</span>`;
  if (a.apta_certificado) return `<span class="tag ok">frequência ${a.frequencia}% · apto(a) a certificado</span>`;
  return a.presentes ? `<span class="tag nao">frequência ${a.frequencia}% · abaixo de ${FILTROS.freq_minima}%</span>` : `<span class="tag nao">sem presença registrada</span>`;
}

// ------------------------------------------------------------ filtros de pessoas (compartilhados entre telas)
const FILTROS_VAZIOS = { q: "", tipo: "", ano: "", min: 1, ordem: "ultima", dir: "", pagina: 1, segmento: "", eixo: "", regiao: "",
  comportamento: "", estagio: "", mailing: "", modalidade: "", programa: "", multiplicador: "", instituicao: "", cargo: "", cidade: "",
  vinculo: "", atuacao: "", formacao: "", escolaridade: "", faixa_etaria: "", uf: "", zona: "", bairro: "", unidade: "", completude: "",
  canal: "", genero: "", completo: "", presenca: "", certificado: "" };
let estadoLista = { ...FILTROS_VAZIOS };
const limpos = o => Object.fromEntries(Object.entries(o).filter(([k, v]) => v !== "" && v != null));
const sel = (id, rotulo, lista, atual) => `<select id="${id}"><option value="">${rotulo}</option>${(lista || []).map(t => `<option ${t === atual ? "selected" : ""}>${esc(t)}</option>`).join("")}</select>`;
const COR_COMP = c => !c ? "cinza" : /Fiel|Frequente|Veio uma vez/.test(c) ? "ok" : /nunca|não veio/.test(c) ? "nao" : /pouco|às vezes/.test(c) ? "and" : "cinza";
const COR_EST = e => e === "Ativo(a)" || e === "Novo(a)" ? "ok" : e === "Esfriando" ? "and" : "cinza";
const EXTRAS = { instituicao: "Instituição", cargo: "Cargo", cidade: "Cidade", vinculo: "Vínculo", atuacao: "Atuação", formacao: "Formação",
  escolaridade: "Escolaridade", faixa_etaria: "Faixa etária", segmento: "Segmento", eixo: "Tema", regiao: "Região", comportamento: "Comportamento",
  estagio: "Estágio", modalidade: "Modalidade", programa: "Programa", multiplicador: "Multiplicador(a)", uf: "UF", zona: "Território",
  bairro: "Bairro", unidade: "Tipo de unidade escolar", completude: "Cadastro", canal: "Como soube", genero: "Gênero", tipo: "Tipo de atividade",
  ano: "Ano", q: "Busca", min: "Mínimo de inscrições" };
const NOME_GRUPO = { instituicao: "Instituição", vinculo: "Tipo de vínculo", unidade: "Tipo de unidade escolar", cargo: "Cargo (rede municipal)",
  segmento: "Segmento", atuacao: "Atuação", formacao: "Área de formação", escolaridade: "Escolaridade", faixa_etaria: "Faixa etária", genero: "Gênero",
  regiao: "Região", zona: "Território (zona da capital, Grande SP…)", bairro: "Bairro (capital)", cidade: "Cidade", uf: "UF",
  comportamento: "Comportamento", estagio: "Estágio", modalidade: "Modalidade mais usada", mailing: "Mailing", completude: "Cadastro completo ou não",
  canal: "Como soube (campo aberto)", multiplicador: "Multiplicador(a)" };

// qualquer categoria clicável leva à lista de participantes filtrada por ela
const cat = (campo, valor, texto) => valor ? `<a class="cat" data-f="${campo}" data-v="${esc(valor)}" title="Ver todas as pessoas com ${esc(EXTRAS[campo] || campo)}: ${esc(valor)}">${esc(texto || valor)}</a>` : "—";
const catTag = (campo, valor, cls = "", texto) => valor ? `<a class="tag ${cls}" data-f="${campo}" data-v="${esc(valor)}" title="Ver todas as pessoas com ${esc(EXTRAS[campo] || campo)}: ${esc(valor)}">${esc(texto || valor)}</a>` : "";
document.addEventListener("click", e => {
  if (!pagina().classList.contains("mac")) return;
  const a = e.target.closest("[data-f]");
  if (!a) return;
  e.preventDefault(); e.stopPropagation();
  estadoLista = { ...FILTROS_VAZIOS, [a.dataset.f]: a.dataset.v, ordem: "nome" };
  if (location.hash === "#/participantes") telaPessoas(); else location.hash = "#/participantes";
});

// ------------------------------------------------------------ gráficos simples (sem biblioteca)
function barras(itens, o = {}) {
  // itens: [{rotulo, n, texto, dica, filtro}] — barras horizontais, rótulo à esquerda e valor à direita
  const max = Math.max(1, ...itens.map(i => i.n || 0));
  return `<div class="bl">${itens.map(i => `<div class="r ${i.clique ? "clicavel" : ""}" ${i.clique ? `data-pf="${esc(i.clique[0])}" data-pv="${esc(i.clique[1])}"` : ""} title="${esc(i.rotulo)}">${esc(i.rotulo)}</div>
    <div title="${esc(i.dica || "")}"><div class="t ${o.taxa ? "taxa" : ""}" style="width:${Math.max(0.5, 100 * (i.n || 0) / (o.max || max))}%"></div></div>
    <div class="v">${i.texto}</div>`).join("")}</div>`;
}
function colunas(itens, o = {}) {
  // itens: [{rotulo, n, texto, dica}] — colunas ao longo do tempo
  const max = o.max || Math.max(1, ...itens.map(i => i.n || 0));
  return `<div class="colunas ${o.taxa ? "taxa" : ""}">${itens.map(i => `<div class="c" title="${esc(i.dica || "")}"><span>${i.texto ?? ""}</span><i style="height:${i.n ? Math.max(1.5, 100 * i.n / max) : 0}%"></i></div>`).join("")}</div>
    <div class="eixo">${itens.map(i => `<span>${esc(i.rotulo)}</span>`).join("")}</div>`;
}
const compacto = n => n >= 10000 ? (n / 1000).toFixed(0) + " mil" : n >= 1000 ? (n / 1000).toFixed(1).replace(".", ",") + " mil" : String(n);

// ------------------------------------------------------------ painel inicial
let estadoPainel = { ano: "", eixo: "", tipo: "", modalidade: "", turno: "", dia: "", publico: "", programa: "", evento: "" };
let OPC_PAINEL = null;
const ROT_PAINEL = { ano: "Ano", eixo: "Tema", tipo: "Tipo", modalidade: "Modalidade", turno: "Turno", dia: "Dia da semana", publico: "Público prioritário", programa: "Programa", evento: "Atividade" };

async function telaPainel() {
  const _r = ROTA_N;   // se a pessoa já foi para outra aba, esta tela não escreve mais nada
  if (!OPC_PAINEL) OPC_PAINEL = await api("/api/painel/opcoes");
  const O = OPC_PAINEL, e = estadoPainel;
  const hojeAno = String(new Date().getFullYear());
  const evs = O.eventos.filter(x => !e.ano || x.ano === e.ano);
  if (_r !== ROTA_N) return; app.innerHTML = `
    <div style="display:flex;gap:16px;align-items:end;flex-wrap:wrap"><div><h1>Painel</h1>
      <div class="sub">Alcance, inscrições, presença e certificação das atividades da Escola. Tudo aqui muda conforme os filtros; clique numa barra para filtrar por ela.</div></div></div>
    <div class="toggles">
      <label>Período<div class="seg" id="pPeriodo"><button data-v="" class="${!e.ano ? "on" : ""}">Geral</button><button data-v="${hojeAno}" class="${e.ano === hojeAno ? "on" : ""}">Este ano</button>${O.anos.filter(a => a !== hojeAno).slice(0, 7).map(a => `<button data-v="${a}" class="${e.ano === a ? "on" : ""}">${a}</button>`).join("")}</div></label>
      <label>Modalidade<div class="seg" data-seg="modalidade"><button data-v="" class="${!e.modalidade ? "on" : ""}">Todas</button>${O.modalidades.filter(m => m !== "Não informada").map(m => `<button data-v="${esc(m)}" class="${e.modalidade === m ? "on" : ""}">${esc(m)}</button>`).join("")}</div></label>
      <label>Turno<div class="seg" data-seg="turno"><button data-v="" class="${!e.turno ? "on" : ""}">Todos</button>${O.turnos.map(m => `<button data-v="${m}" class="${e.turno === m ? "on" : ""}">${m}</button>`).join("")}</div></label>
    </div>
    <div class="filtros" style="margin-top:0">
      ${sel("p_eixo", "Todos os temas", O.eixos, e.eixo)} ${sel("p_tipo", "Todos os tipos de atividade", O.tipos, e.tipo)}
      ${sel("p_dia", "Qualquer dia da semana", O.dias, e.dia)}
      ${O.publicos.length ? sel("p_publico", "Qualquer público prioritário", O.publicos, e.publico) : ""}
      ${O.programas.length ? sel("p_programa", "Qualquer programa", O.programas, e.programa) : ""}
      <select id="p_evento" style="max-width:340px"><option value="">Todas as atividades${e.ano ? " de " + e.ano : ""}</option>${evs.map(x => `<option value="${esc(x.id)}" ${x.id === e.evento ? "selected" : ""}>${dt(x.inicio)} · ${esc((x.nome || "").slice(0, 70))}</option>`).join("")}</select>
      ${Object.values(e).some(v => v) ? `<button class="link" id="pLimpa">limpar filtros</button>` : ""}
    </div>
    <div id="painel"><div class="vazio">Calculando…</div></div>`;
  const refaz = () => telaPainel();
  document.querySelectorAll("#pPeriodo button").forEach(b => b.onclick = () => { e.ano = b.dataset.v; e.evento = ""; refaz(); });
  document.querySelectorAll("[data-seg] button").forEach(b => b.onclick = () => { e[b.parentNode.dataset.seg] = b.dataset.v; refaz(); });
  ["eixo", "tipo", "dia", "publico", "programa", "evento"].forEach(k => { const el = document.getElementById("p_" + k); if (el) el.onchange = () => { e[k] = el.value; refaz(); }; });
  const lp = document.getElementById("pLimpa"); if (lp) lp.onclick = () => { Object.keys(e).forEach(k => e[k] = ""); refaz(); };

  const d = await api("/api/painel?" + new URLSearchParams(limpos(e)));
  const t = d.totais, c = d.comparacao;
  const delta = (campo, ehPct) => {
    if (!c || c[campo] == null || t[campo] == null) return "";
    const dif = ehPct ? t[campo] - c[campo] : (c[campo] ? 100 * (t[campo] - c[campo]) / c[campo] : null);
    if (dif == null) return "";
    const txt = (dif >= 0 ? "▲ +" : "▼ ") + (ehPct ? dif.toFixed(1).replace(".", ",") + " p.p." : Math.round(dif) + "%");
    return `<em class="${dif >= 0 ? "sobe" : "desce"}" title="${esc(c.rotulo)}: ${ehPct ? pct(c[campo]) : mil(c[campo])}">${txt} <span style="display:inline;color:var(--suave)">vs. ${esc(c.rotulo)}</span></em>`;
  };
  const porAtrib = (lista, campo, taxa) => barras(lista.filter(x => taxa ? x.presenca_pct != null : true).map(x => ({
    rotulo: x.valor, n: taxa ? x.presenca_pct : x.inscricoes,
    texto: taxa ? `${pct(x.presenca_pct)}` : `${mil(x.inscricoes)} <small>· ${x.atividades} ativ.</small>`,
    dica: `${x.valor}: ${mil(x.inscricoes)} inscrições em ${x.atividades} atividade(s) · média ${String(x.media).replace(".", ",")} por atividade · presença ${pct(x.presenca_pct)}`,
    clique: campo && !["(sem marcação)", "Não informado", "Não informada"].includes(x.valor) ? [campo, x.valor] : null })), taxa ? { taxa: true, max: 100 } : {});
  const pessoasBarras = (lista, campo) => barras(lista.map(x => ({ rotulo: x.valor, n: x.pessoas, texto: `${mil(x.pessoas)} <small>· ${Math.round(100 * x.pessoas / Math.max(1, t.pessoas))}%</small>`,
    dica: `${x.valor}: ${mil(x.pessoas)} pessoas` })));
  const mx = Math.max(1, ...d.dia_turno.map(x => x.presenca_pct || 0));
  const cel = (dia, tu) => { const x = d.dia_turno.find(y => y.dia === dia && y.turno === tu); if (!x) return `<td style="background:#f1f3f7;color:#b5bbc8">·</td>`;
    const a = x.presenca_pct == null ? 0 : 0.12 + 0.78 * x.presenca_pct / mx;
    return `<td data-dia="${dia}" data-turno="${tu}" style="cursor:pointer;background:rgba(15,118,110,${a.toFixed(2)});color:${a > 0.55 ? "#fff" : "var(--tinta)"}" title="${dia}, ${tu.toLowerCase()}: ${x.atividades} atividade(s), média de ${String(x.media).replace(".", ",")} inscrições, presença ${pct(x.presenca_pct)}. Clique para ver as atividades."><b>${pct(x.presenca_pct)}</b><br><small>${Math.round(x.media)} insc. · ${x.atividades} ativ.</small></td>`; };
  const fmax = Math.max(1, d.funil[0].n);
  const semCert = t.certificados === 0;
  const tabAtiv = (lista, col) => lista.length ? `<table><tbody>${lista.map(a => `<tr class="clic" onclick="location.hash='#/atividade/${encodeURIComponent(a.id)}'"><td><b>${esc(a.nome)}</b><br><small class="sub">${dt(a.inicio)} · ${esc(a.turno || "")} · ${esc(a.modalidade)}</small></td><td class="num">${col(a)}</td></tr>`).join("")}</tbody></table>` : `<div class="sub">Nada neste recorte.</div>`;

  document.getElementById("painel").innerHTML = !t.inscricoes && !d.proximas.length ? `<div class="vazio">Nenhuma atividade com inscrições neste recorte.</div>` : `
    <div class="nums">
      <div><b>${mil(t.atividades)}</b><span>atividades realizadas</span>${delta("atividades")}</div>
      <div><b>${mil(t.inscricoes)}</b><span>inscrições válidas</span>${delta("inscricoes")}</div>
      <div><b>${mil(t.pessoas)}</b><span>pessoas alcançadas</span>${delta("pessoas")}</div>
      <div><b>${pct(t.presenca_pct)}</b><span>compareceram (onde há registro)</span>${delta("presenca_pct", true)}</div>
      ${t.retornaram ? `<div><b>${mil(t.novos)}</b><span>pessoas novas na Escola</span>${delta("novos")}</div>
      <div><b>${mil(t.retornaram)}</b><span>já tinham participado antes</span>${delta("retornaram")}</div>` : `<div><b>${mil(d.frequencia.slice(1).reduce((a, x) => a + x.pessoas, 0))}</b><span>participaram de 2 ou mais atividades</span></div>`}
      <div><b>${mil(t.certificados)}</b><span>certificados registrados</span>${semCert ? `<em style="color:var(--suave)">registre em cada atividade</em>` : delta("certificados")}</div>
      ${d.projecao ? `<div title="Ritmo deste ano aplicado ao que ainda faltava no mesmo ponto do ano passado"><b>≈ ${mil(d.projecao.projecao)}</b><span>inscrições previstas até o fim de ${d.projecao.ano}</span><em style="color:var(--suave)">${mil(d.projecao.ate_hoje)} até hoje · ${mil(d.projecao.ano_anterior_total)} em ${d.projecao.ano - 1}</em></div>` : ""}
    </div>
    ${d.destaques.length ? `<div class="cartao"><h3>O que os números deste recorte dizem</h3><ul class="destaques">${d.destaques.map(x => `<li>${esc(x)}</li>`).join("")}</ul></div>` : ""}
    <div class="graficos">
      <div class="cartao"><h3>Inscrições válidas por ${d.serie_por}</h3>${colunas(d.serie.map(s => ({ rotulo: s.rotulo, n: s.inscricoes, texto: compacto(s.inscricoes), dica: `${s.rotulo}: ${mil(s.inscricoes)} inscrições em ${s.atividades} atividade(s), ${mil(s.pessoas)} pessoas (${mil(s.novos)} novas)` })))}</div>
      <div class="cartao"><h3>Presença por ${d.serie_por} <span class="sub" style="font-weight:400">(% das inscrições, onde há registro)</span></h3>${colunas(d.serie.map(s => ({ rotulo: s.rotulo, n: s.presenca_pct, texto: s.presenca_pct == null ? "" : Math.round(s.presenca_pct) + "%", dica: `${s.rotulo}: presença de ${pct(s.presenca_pct)} (${mil(s.presencas)} de ${mil(s.com_registro)})` })), { taxa: true, max: 100 })}</div>
      <div class="cartao"><h3>Pessoas novas por ${d.serie_por}</h3>${colunas(d.serie.map(s => ({ rotulo: s.rotulo, n: s.novos, texto: compacto(s.novos), dica: `${s.rotulo}: ${mil(s.novos)} pessoas novas, ${mil(s.retornaram)} que já tinham participado` })))}</div>
      <div class="cartao"><h3>Inscrições por tema</h3>${porAtrib(d.por_tema, "eixo")}</div>
      <div class="cartao"><h3>Presença por tema</h3>${porAtrib(d.por_tema, "eixo", true)}</div>
      <div class="cartao"><h3>Por tipo de atividade</h3>${porAtrib(d.por_tipo, "tipo")}<h3 style="margin-top:16px">Presença por tipo</h3>${porAtrib(d.por_tipo, "tipo", true)}</div>
      <div class="cartao"><h3>Modalidade</h3>${porAtrib(d.por_modalidade, "modalidade")}<h3 style="margin-top:14px">Presença por modalidade</h3>${porAtrib(d.por_modalidade, "modalidade", true)}</div>
      <div class="cartao"><h3>Turno</h3>${porAtrib(d.por_turno, "turno")}<h3 style="margin-top:14px">Presença por turno</h3>${porAtrib(d.por_turno, "turno", true)}</div>
      <div class="cartao"><h3>Dia da semana</h3>${porAtrib(d.por_dia, "dia")}<h3 style="margin-top:14px">Presença por dia</h3>${porAtrib(d.por_dia, "dia", true)}</div>
      <div class="cartao largo"><h3>Dia × turno: presença, média de inscrições e nº de atividades</h3>
        <table class="calor"><thead><tr><th></th>${d.dias.map(x => `<th>${x}</th>`).join("")}</tr></thead><tbody>${d.turnos.map(tu => `<tr><th style="text-align:right">${tu}</th>${d.dias.map(dia => cel(dia, tu)).join("")}</tr>`).join("")}</tbody></table>
        <div class="legenda">Quanto mais escuro, maior a presença. Clique numa célula para ver as atividades daquele dia e turno. Combinações com poucas atividades dizem pouco: olhe o número de atividades antes de concluir.</div></div>
      <div class="cartao"><h3>Da inscrição ao certificado</h3><div class="funil">${d.funil.map(x => `<div><div style="display:flex;justify-content:space-between;font-size:13px"><span>${esc(x.etapa)}</span><b>${mil(x.n)}</b></div><div class="f" style="width:${Math.max(0.5, 100 * x.n / fmax)}%"></div></div>`).join("")}</div>
        ${semCert ? `<div class="legenda">Os certificados passam a contar quando forem registrados na página de cada atividade (botão “marcar aptos” ou colando a lista de emissão).</div>` : ""}</div>
      <div class="cartao"><h3>Quantas vezes essas pessoas já participaram (histórico todo)</h3>${pessoasBarras(d.frequencia)}
        <h3 style="margin-top:16px">Momento de cada pessoa hoje</h3>${pessoasBarras(d.estagios)}
        <div class="legenda">Mailing: ${mil(d.mailing.aceita)} aceitaram · ${mil(d.mailing.recusa)} recusaram · ${mil(d.mailing.sem)} sem resposta.</div></div>
      <div class="cartao"><h3>Quem é esse público: segmento</h3>${pessoasBarras(d.publico.segmento)}</div>
      <div class="cartao"><h3>De onde vem</h3>${pessoasBarras(d.publico.regiao)}<h3 style="margin-top:16px">Território (pelo CEP)</h3>${pessoasBarras(d.publico.zona)}</div>
      <div class="cartao"><h3>Faixa etária</h3>${pessoasBarras(d.publico.faixa_etaria)}<h3 style="margin-top:16px">Escolaridade</h3>${pessoasBarras(d.publico.escolaridade)}</div>
      <div class="cartao"><h3>Vínculo institucional</h3>${pessoasBarras(d.publico.vinculo)}</div>
      ${d.proximas.length ? `<div class="cartao largo"><h3>Próximas atividades: inscritos e presença esperada</h3>${tabAtiv(d.proximas, a => `<b>${mil(a.inscricoes)}</b> inscritos${a.previsao ? `<br><small class="sub">espere ≈ ${a.previsao.esperados} pessoas (${a.previsao.pct}%)</small>` : ""}`)}
        <div class="legenda">A presença esperada soma a chance de cada inscrito(a) vir, pelo histórico dele(a) em outras atividades.</div></div>` : ""}
      <div class="cartao"><h3>Atividades mais procuradas</h3>${tabAtiv(d.mais_procuradas, a => `<b>${mil(a.inscricoes)}</b><br><small class="sub">presença ${pct(a.presenca_pct)}</small>`)}</div>
      <div class="cartao"><h3>Maior presença <span class="sub" style="font-weight:400">(30+ inscrições)</span></h3>${tabAtiv(d.maior_presenca, a => `<b>${pct(a.presenca_pct)}</b><br><small class="sub">${mil(a.inscricoes)} inscrições</small>`)}</div>
    </div>`;
  document.querySelectorAll("#painel td[data-dia]").forEach(td => td.onclick = () => {
    estadoAtiv = { ...ATIV_VAZIO, ano: e.ano, eixo: e.eixo, tipo: e.tipo, modalidade: e.modalidade, publico: e.publico, programa: e.programa,
      dia: td.dataset.dia, turno: td.dataset.turno, quando: "realizadas" };
    location.hash = "#/atividades"; });
  document.querySelectorAll("#painel [data-pf]").forEach(el => el.onclick = () => { e[el.dataset.pf] = el.dataset.pv; refaz(); });
}

// ------------------------------------------------------------ participantes (lista)
let listaAtiva = null;
/* Celular (23/11/2026): filtros recolhidos numa gaveta; a lista aparece logo. */
const CEL = () => matchMedia("(max-width:1000px)").matches;
try { matchMedia("(max-width:1000px)").addEventListener("change", () => { if (pagina() && pagina().classList.contains("mac") && location.hash.startsWith("#/participantes")) telaPessoas(); }); } catch (e) {}
const GAVETA = { pessoas: false, ativ: false };
const gaveta = aberta => pagina().classList.toggle("filtros-fechados", !aberta);
const rotFiltros = n => `Filtros${n ? " · " + n : ""} ${"▾"}`;
function chipsFiltros() {
  const f = limpos(estadoLista), fora = ["ordem", "dir", "pagina", "mailing", "completo", "presenca", "certificado", "ano"];
  return Object.entries(f).filter(([k, v]) => !fora.includes(k) && !(k === "min" && Number(v) <= 1))
    .map(([k, v]) => `<span class="chip">${esc(EXTRAS[k] || k)}: <b>${esc(v)}</b><button data-tira="${k}" title="remover filtro">×</button></span>`).join("");
}
async function telaPessoas() {
  const _r = ROTA_N;   // se a pessoa já foi para outra aba, esta tela não escreve mais nada
  const e = estadoLista, F = FILTROS, anoAtual = String(new Date().getFullYear());
  const seg = (campo, opcoes) => `<div class="seg" data-tog="${campo}">${opcoes.map(([v, r]) => `<button data-v="${v}" class="${(e[campo] || "") === v ? "on" : ""}">${r}</button>`).join("")}</div>`;
  const lado = (id, rotulo, lista) => (lista || []).length ? `<select data-fl="${id}"><option value="">${rotulo}</option>${lista.map(t => `<option ${t === e[id] ? "selected" : ""}>${esc(t)}</option>`).join("")}</select>` : "";
  const cel = CEL(), nAtivos = Object.entries(limpos(e)).filter(([k, v]) => !["ordem", "dir", "pagina", "q"].includes(k) && !(k === "min" && Number(v) === 1)).length;
  const cab = () => `
    <div style="display:flex;gap:12px;align-items:end;flex-wrap:wrap"><div style="flex:1;min-width:260px"><h1>Participantes</h1>
      <div class="sub oc-cel">Todas as pessoas que já se inscreveram ou entraram no mailing. Clique em qualquer categoria para ver só quem está nela.</div></div>
      ${F.listas && F.listas.length ? `<select id="listaSalva" class="so-aberto"><option value="">Listas salvas…</option>${F.listas.map(l => `<option value="${l.id}" ${listaAtiva === l.id ? "selected" : ""}>${esc(l.nome)}</option>`).join("")}</select>` : ""}
      <button class="sec so-aberto" id="salvar">Salvar esta lista</button><button class="sec so-aberto" id="csv">Exportar CSV</button></div>
    ${cel ? "" : togs}`;
  const togs = `
    <div class="toggles">
      <label>Período de participação${seg("ano", [["", "Geral"], [anoAtual, "Este ano"], ...(F.anos || []).filter(a => a !== anoAtual).slice(0, 6).map(a => [a, a])])}</label>
      <label>Mailing${seg("mailing", [["", "Todos"], ["aceita", "Aceitaram"], ["recusa", "Recusaram"], ["sem", "Sem resposta"]])}</label>
      <label>Cadastro${seg("completo", [["", "Todos"], ["sim", "Completo"], ["nao", "Incompleto"]])}</label>
      <label>Presença${seg("presenca", [["", "Todos"], ["sim", "Compareceram"], ["nao", "Nunca vieram"]])}</label>
      <label>Certificado${seg("certificado", [["", "Todos"], ["sim", "Receberam"], ["nao", "Não receberam"]])}</label>
    </div>`;
  if (_r !== ROTA_N) return; app.innerHTML = cab() + `
    <div class="comlado">
      <aside class="lado">
        <div class="busca"><input type="search" id="q" placeholder="Nome, e-mail, instituição…" value="${esc(e.q)}"><button class="sec so-cel" id="abreFiltros">${rotFiltros(nAtivos)}</button></div>
        ${cel ? togs : ""}
        <h3>Relação com a Escola</h3>
        ${lado("comportamento", "Qualquer comportamento", F.comportamentos)}${lado("estagio", "Qualquer estágio", F.estagios)}
        ${lado("eixo", "Qualquer tema de interesse", F.eixos)}${lado("tipo", "Qualquer tipo de atividade", F.tipos)}
        ${lado("modalidade", "Qualquer modalidade", F.modalidades)}${lado("programa", "Qualquer programa", F.programas)}
        <select data-fl="min"><option value="1">1 ou mais inscrições</option>${[2, 3, 5, 10].map(n => `<option value="${n}" ${Number(e.min) === n ? "selected" : ""}>${n} ou mais inscrições</option>`).join("")}<option value="0" ${String(e.min) === "0" ? "selected" : ""}>incluir quem só está no mailing</option></select>
        <h3>Quem é</h3>
        ${lado("segmento", "Qualquer segmento", F.segmentos)}${lado("vinculo", "Qualquer vínculo", F.vinculos)}${lado("atuacao", "Qualquer atuação", F.atuacoes)}
        ${lado("unidade", "Qualquer tipo de unidade escolar", F.unidades)}${lado("formacao", "Qualquer formação", F.formacoes)}
        ${lado("escolaridade", "Qualquer escolaridade", F.escolaridades)}${lado("faixa_etaria", "Qualquer faixa etária", F.faixas)}
        <h3>Onde está</h3>
        ${lado("regiao", "Qualquer região", F.regioes)}${lado("zona", "Qualquer território", F.zonas)}${lado("uf", "Qualquer UF", F.ufs)}
        <h3>Ordenar por</h3>
        <select id="ordem">${[["ultima", "Atividade mais recente"], ["nome", "Nome (A–Z)"], ["atividades", "Mais inscrições"], ["presencas", "Mais presenças"], ["taxa", "Maior % de presença"], ["certificados", "Mais certificados"], ["faltas", "Mais faltas seguidas"], ["primeira", "Chegada mais recente"], ["instituicao", "Instituição (A–Z)"], ["cidade", "Cidade (A–Z)"], ["zona", "Território"], ["completude", "Cadastro mais completo"]].map(([v, r]) => `<option value="${v}" ${e.ordem === v ? "selected" : ""}>${r}</option>`).join("")}</select>
        <button class="link" id="limpar">limpar todos os filtros</button>
      </aside>
      <section style="min-width:0">
        <div class="chips" id="chips">${chipsFiltros()}</div>
        <div id="resumo" class="nums" style="margin-top:0"></div>
        <div id="lista" class="cartao" style="padding:0"><div class="vazio">Carregando…</div></div>
        <div class="paginas" id="pag"></div>
      </section>
    </div>`;
  gaveta(GAVETA.pessoas);
  document.getElementById("abreFiltros").onclick = ev => { GAVETA.pessoas = !GAVETA.pessoas; gaveta(GAVETA.pessoas); };
  const filtrosAtuais = () => { const f = limpos(estadoLista); delete f.pagina; return f; };
  const refaz = () => { e.pagina = 1; listaAtiva = null; telaPessoas(); };
  document.querySelectorAll("[data-tog] button").forEach(b => b.onclick = () => { e[b.parentNode.dataset.tog] = b.dataset.v; refaz(); });
  document.querySelectorAll("[data-fl]").forEach(s => s.onchange = () => { e[s.dataset.fl] = s.value; refaz(); });
  document.querySelectorAll("[data-tira]").forEach(b => b.onclick = () => { e[b.dataset.tira] = FILTROS_VAZIOS[b.dataset.tira]; refaz(); });
  document.getElementById("ordem").onchange = ev => { e.ordem = ev.target.value; e.dir = ""; refaz(); };
  document.getElementById("limpar").onclick = () => { estadoLista = { ...FILTROS_VAZIOS }; listaAtiva = null; telaPessoas(); };
  let espera; document.getElementById("q").oninput = ev => { clearTimeout(espera); espera = setTimeout(() => { e.q = ev.target.value; e.pagina = 1; carrega(); document.getElementById("chips").innerHTML = chipsFiltros(); }, 300); };
  document.getElementById("csv").onclick = () => modal(`<h2 style="margin-top:0">Exportar esta lista em CSV</h2>
    <p><label><input type="radio" name="csvq" value="" checked> Para divulgação: deixa de fora quem recusou o mailing</label></p>
    <p><label><input type="radio" name="csvq" value="1"> Todas as pessoas do recorte <span class="sub">(use só para fins que não sejam divulgação, como certificados ou contato sobre a atividade em que a pessoa se inscreveu)</span></label></p>`,
    () => { const todos = document.querySelector("[name=csvq]:checked").value; exportarCSV({ ...filtrosAtuais(), ...(todos ? { todos: 1 } : {}) }); });
  document.getElementById("salvar").onclick = async () => { const n = prompt("Nome da lista (ex.: Educadores da Zona Leste que faltam muito):"); if (!n) return; await api("/api/listas/salvar", { nome: n, filtros: filtrosAtuais() }); await carregaFiltros(); telaPessoas(); };
  const ls = document.getElementById("listaSalva");
  if (ls) ls.onchange = () => { const l = F.listas.find(x => String(x.id) === ls.value); if (!l) return; estadoLista = { ...FILTROS_VAZIOS, ...JSON.parse(l.filtros) }; listaAtiva = l.id; telaPessoas(); };
  if (listaAtiva) { const l = F.listas.find(x => x.id === listaAtiva); if (l) document.getElementById("chips").insertAdjacentHTML("afterbegin", `<span class="sub" style="font-size:12.5px">Lista <b>${esc(l.nome)}</b> <button class="link" id="apagaLista">apagar lista</button></span>`);
    const al = document.getElementById("apagaLista"); if (al) al.onclick = async () => { if (confirm("Apagar a lista salva? (As pessoas continuam na base.)")) { await api("/api/listas/apagar", { id: listaAtiva }); listaAtiva = null; await carregaFiltros(); telaPessoas(); } }; }

  async function carrega() {
    const qs = new URLSearchParams(limpos(estadoLista));
    const [l, r] = await Promise.all([api("/api/pessoas?" + qs), api("/api/pessoas/resumo?" + qs)]);
    const p100 = n => r.pessoas ? Math.round(100 * n / r.pessoas) + "%" : "—";
    document.getElementById("resumo").innerHTML = `
      <div><b>${mil(r.pessoas)}</b><span>pessoas neste recorte</span></div><div><b>${mil(r.inscricoes)}</b><span>inscrições válidas</span></div>
      <div><b>${pct(r.presenca_pct)}</b><span>presença (onde há registro)</span></div><div><b>${mil(r.vieram)}</b><span>compareceram ao menos uma vez (${p100(r.vieram)})</span></div>
      <div><b>${mil(r.com_certificado)}</b><span>com certificado registrado</span></div>
      <div><b>${mil(r.aceita_mailing)}</b><span>aceitaram o mailing (${p100(r.aceita_mailing)}) · ${mil(r.recusa_mailing)} recusaram</span></div>
      <div><b>${p100(r.completos)}</b><span>com cadastro completo</span></div>`;
    const el = document.getElementById("lista");
    const th = (ordem, rotulo, cls = "") => `<th class="ord ${cls}" data-ord="${ordem}" title="ordenar">${rotulo}${e.ordem === ordem ? (e.dir === "asc" || (!e.dir && ["nome", "instituicao", "cidade", "zona"].includes(ordem)) ? " ▲" : " ▼") : ""}</th>`;
    el.innerHTML = !l.itens.length ? `<div class="vazio">Ninguém neste recorte. Tire algum filtro.</div>` : `<table class="pessoas so-desk"><thead><tr>
      ${th("nome", "Pessoa")}${th("segmento", "Perfil")}${th("instituicao", "Instituição", "oc")}${th("zona", "Onde está", "oc")}
      ${th("atividades", "Inscr.", "num")}${th("presencas", "Pres.", "num")}${th("taxa", "% pres.", "num")}${th("certificados", "Certif.", "num")}
      ${th("comportamento", "Relação com a Escola")}${th("ultima", "Última")}</tr></thead><tbody>
      ${l.itens.map(p => `<tr class="clic" data-email="${esc(p.email)}">
        <td><b>${esc(p.nome || "(sem nome)")}</b><small>${esc(p.email)}</small></td>
        <td>${cat("segmento", p.segmento)}<small>${[p.atuacao, p.faixa_etaria].filter(Boolean).map(esc).join(" · ")}</small></td>
        <td class="oc">${p.instituicao ? cat("instituicao", p.instituicao) : `<span class="sub">—</span>`}${p.unidade ? `<small>${cat("unidade", p.unidade)}</small>` : ""}</td>
        <td class="oc">${p.cidade ? cat("cidade", p.cidade) + (p.uf && p.cidade !== "São Paulo" ? " · " + esc(p.uf) : "") : `<span class="sub">—</span>`}<small>${p.bairro ? cat("bairro", p.bairro) + " · " : ""}${p.zona && !/não informada/.test(p.zona) ? cat("zona", p.zona, p.zona.replace("Capital · ", "")) : ""}</small></td>
        <td class="num">${p.n_validas}</td><td class="num">${p.n_com_dado ? p.n_presencas : "—"}</td><td class="num">${pct(p.taxa)}</td><td class="num">${p.n_certificados || "—"}</td>
        <td>${catTag("comportamento", p.comportamento, COR_COMP(p.comportamento), (p.comportamento || "").split(" (")[0])}${catTag("estagio", p.estagio, COR_EST(p.estagio))}${p.mailing === "recusa" ? `<span class="tag nao" title="Não enviar divulgação">recusou mailing</span>` : p.mailing === "aceita" ? `<span class="tag cinza">mailing ok</span>` : ""}${p.completude !== "Completo" ? `<span class="tag cinza" title="Cadastro: ${esc(p.completude)}">${p.completude === "Parcial" ? "cadastro parcial" : "só nome e e-mail"}</span>` : ""}</td>
        <td style="white-space:nowrap">${dt(p.ultima)}</td></tr>`).join("")}</tbody></table>
      <div class="cartoes-cel">${l.itens.map(p => `<div class="pcel clic" data-email="${esc(p.email)}">
        <div class="l1"><b>${esc(p.nome || "(sem nome)")}</b>${p.comportamento ? `<span class="tag ${COR_COMP(p.comportamento)}">${esc(p.comportamento.split(" (")[0])}</span>` : ""}</div>
        <div class="l2">${esc([p.segmento, p.atuacao, p.faixa_etaria].filter(Boolean).join(" · ") || "perfil não informado")}</div>
        <div class="l3"><span>${p.n_validas} inscr. · ${p.n_com_dado ? `${p.n_presencas} pres. · ${pct(p.taxa)}` : "sem presença registrada"}${p.n_certificados ? ` · ${p.n_certificados} certif.` : ""}${p.mailing === "recusa" ? ` · <em>recusou mailing</em>` : ""}</span><span class="dt">${dt(p.ultima)}</span></div>
      </div>`).join("")}</div>`;
    el.querySelectorAll("tr.clic, .pcel").forEach(tr => tr.onclick = () => location.hash = "#/pessoa/" + encodeURIComponent(tr.dataset.email));
    el.querySelectorAll("th.ord").forEach(h => h.onclick = () => { if (e.ordem === h.dataset.ord) e.dir = (e.dir === "asc" || (!e.dir && ["nome", "instituicao", "cidade", "zona", "segmento"].includes(e.ordem))) ? "desc" : "asc"; else { e.ordem = h.dataset.ord; e.dir = ""; } e.pagina = 1; carrega(); document.getElementById("ordem").value = e.ordem; });
    const paginas = Math.max(1, Math.ceil(l.total / l.por_pagina));
    document.getElementById("pag").innerHTML = `${mil(l.total)} pessoas · página ${l.pagina} de ${mil(paginas)} <button class="sec peq" id="ant" ${l.pagina <= 1 ? "disabled" : ""}>← anterior</button><button class="sec peq" id="prox" ${l.pagina >= paginas ? "disabled" : ""}>próxima →</button>
      <button class="sec peq" id="agrupa">ver este recorte por categoria</button>`;
    document.getElementById("ant").onclick = () => { e.pagina--; carrega(); window.scrollTo(0, 0); };
    document.getElementById("prox").onclick = () => { e.pagina++; carrega(); window.scrollTo(0, 0); };
    document.getElementById("agrupa").onclick = () => { estadoGrupo.filtros = filtrosAtuais(); location.hash = "#/categorias"; };
  }
  carrega();
}

// ------------------------------------------------------------ categorias
let estadoGrupo = { por: "instituicao", filtros: {} };
async function telaGrupos() {
  const _r = ROTA_N;   // se a pessoa já foi para outra aba, esta tela não escreve mais nada
  const g = estadoGrupo, f = g.filtros || {};
  const desc = Object.entries(f).filter(([k]) => !["ordem", "dir", "min"].includes(k)).map(([k, v]) => `${EXTRAS[k] || k}: ${v}`).join(" · ");
  if (_r !== ROTA_N) return; app.innerHTML = `
    <h1>Categorias</h1><div class="sub">Totais por categoria. Clique numa linha para ver as pessoas daquele grupo. ${desc ? `<br>Recorte: <b>${esc(desc)}</b> <button class="link" id="semRecorte">usar a base toda</button>` : ""}</div>
    <div class="filtros"><span>Agrupar por</span><select id="por">${Object.entries(NOME_GRUPO).map(([k, r]) => `<option value="${k}" ${k === g.por ? "selected" : ""}>${r}</option>`).join("")}</select></div>
    <div id="lista" class="cartao" style="padding:0;overflow:auto"><div class="vazio">Carregando…</div></div>`;
  document.getElementById("por").onchange = e => { g.por = e.target.value; telaGrupos(); };
  const sr = document.getElementById("semRecorte"); if (sr) sr.onclick = () => { g.filtros = {}; telaGrupos(); };
  const l = await api("/api/grupos?" + new URLSearchParams({ ...f, por: g.por }));
  document.getElementById("lista").innerHTML = l.length ? `<table><thead><tr><th>${NOME_GRUPO[g.por]}</th><th>Pessoas</th><th>Inscrições</th><th>% presença</th><th>Com 2+ inscrições</th><th>Ativas agora</th><th>Última atividade</th></tr></thead><tbody>
    ${l.map(x => `<tr class="clic" data-v="${esc(x.valor)}"><td><b>${esc(x.valor)}</b></td><td>${x.pessoas.toLocaleString("pt-BR")}</td><td>${x.inscricoes.toLocaleString("pt-BR")}</td><td>${pct(x.presenca_pct)}</td><td>${x.recorrentes} <small class="sub">(${Math.round(100 * x.recorrentes / x.pessoas)}%)</small></td><td>${x.ativos}</td><td>${dt(x.ultima)}</td></tr>`).join("")}</tbody></table>` : `<div class="vazio">Nenhum grupo neste recorte.</div>`;
  document.querySelectorAll("tr.clic").forEach(tr => tr.onclick = () => { estadoLista = { ...FILTROS_VAZIOS, ...f, [g.por]: tr.dataset.v, pagina: 1 }; location.hash = "#/participantes"; });
}

// ------------------------------------------------------------ ficha individual

// ------------------------------------------------------------ ficha individual
async function telaPessoa(email) {
  const _r = ROTA_N;   // se a pessoa já foi para outra aba, esta tela não escreve mais nada
  const f = await api("/api/ficha?email=" + encodeURIComponent(email));
  if (f.erro) { if (_r !== ROTA_N) return; app.innerHTML = `<div class="vazio">${esc(f.erro)}</div>`; return; }
  const p = f.pessoa, c = f.comportamento || {}, r = f.resumo, pf = f.perfil || {}, dec = pf.declarados || {};
  const nome = c.nome || p.nome || p.email;
  const iniciais = nome.split(/\s+/).filter(x => x.length > 2 || /^[A-ZÀ-Ý]/.test(x)).map(x => x[0]).filter((x, i, a) => i === 0 || i === a.length - 1).join("").toUpperCase() || "?";
  const tel = (p.telefone || "").replace(/^[-\s]+$/, "");
  const linha = (rot, html) => html && html !== "—" ? `<dt>${rot}</dt><dd>${html}</dd>` : "";
  const porAno = {}, unicas = {};
  f.atividades = f.atividades.filter(a => {     // dois ingressos na mesma atividade viram um cartão só
    const u = unicas[a.evento_id];
    if (!u) { unicas[a.evento_id] = a; return true; }
    if (a.ingresso && !(u.ingresso || "").includes(a.ingresso)) u.ingresso = [u.ingresso, a.ingresso].filter(Boolean).join(" + ");
    if ((a.valida && !u.valida) || (a.presentes > u.presentes)) Object.assign(u, { ...a, ingresso: u.ingresso });
    u.certificado = u.certificado || a.certificado;
    return false; });
  f.atividades.forEach(a => { const ano = (a.inicio || "").slice(0, 4) || "Sem data"; (porAno[ano] = porAno[ano] || []).push(a); });
  const cartao = a => {
    const veio = a.presentes > 0, passou = a.realizados > 0;
    const pres = !a.valida ? `<span class="talvez">inscrição ${esc((a.status_pedido || "inválida").toLowerCase())}</span>`
      : !passou ? `<span class="talvez">ainda não aconteceu</span>`
      : a.total_encontros > 1 ? `<span class="${veio ? "sim" : "nao"}"><b>${a.presentes} de ${a.realizados}</b> encontros (${a.frequencia ?? 0}%)</span>`
      : veio ? `<span class="sim"><b>✓ compareceu</b></span>` : `<span class="nao"><b>✕ não compareceu</b></span>`;
    const cert = a.certificado ? `<span class="sim"><b>✓ recebeu certificado</b>${a.certificado_em ? " em " + dt(a.certificado_em) : ""}</span>`
      : a.apta_certificado ? `<span class="talvez">apto(a) a certificado · emissão não registrada</span>`
      : a.valida && passou ? `<span class="talvez">sem certificado</span>` : "";
    return `<div class="ativ">
      <div class="foto" ${a.imagem && /^http/.test(a.imagem) ? `style="background-image:url('${esc(a.imagem)}')"` : ""}>${a.imagem && /^http/.test(a.imagem) ? "" : esc(a.tipo || "Atividade")}</div>
      <div style="min-width:0"><div class="tit"><a href="#/atividade/${encodeURIComponent(a.evento_id)}">${esc(a.evento)}</a></div>
        <div class="meta"><span>${dt(a.inicio)}${a.turno ? " · " + a.turno.toLowerCase() : ""}</span>${a.modalidade ? `<span>${esc(a.modalidade)}</span>` : ""}${a.ingresso ? `<span title="tipo de ingresso">${esc(a.ingresso)}</span>` : ""}</div>
        <div style="margin-top:5px">${catTag("tipo", a.tipo, "cinza")}${(a.eixos || []).map(x => catTag("eixo", x)).join("")}${a.programa ? catTag("programa", a.programa, "and") : ""}${a.publico ? `<span class="tag cinza" title="público prioritário da atividade">para: ${esc(a.publico)}</span>` : ""}</div>
        <div class="part"><span>Presença: ${pres}</span>${cert ? `<span>Certificado: ${cert}</span>` : ""}<span class="sub">inscrição em ${dt(a.inscrito_em)}</span></div>
        ${a.total_encontros > 1 ? `<div class="enc">${a.encontros.map(x => `<span class="${!x.realizado ? "" : x.presente ? "p" : "f"}" title="${esc(x.titulo || "")}">${dt(x.data).slice(0, 5)}</span>`).join("")}</div>` : ""}
      </div></div>`;
  };
  if (_r !== ROTA_N) return; app.innerHTML = `
    <button class="link" onclick="history.back()">← voltar</button>
    <div class="cartao" style="margin-top:8px"><div class="cab">
      <div class="avatar">${esc(iniciais)}</div>
      <div style="flex:1;min-width:240px"><h1>${esc(nome)}</h1>
        <div class="sub" style="overflow-wrap:anywhere">${esc(p.email)}${tel ? " · " + esc(tel) : ""}${c.mailing === "recusa" ? ` · <b class="nao">recusou o mailing: não enviar divulgação</b>` : c.mailing === "aceita" ? " · aceita receber o mailing" : " · sem resposta sobre mailing"}</div>
        ${(f.outros_emails || []).length ? `<div class="sub" style="font-size:13px;overflow-wrap:anywhere">Também usou: ${f.outros_emails.map(x => `<span title="${esc(x.unido_por || "unido pela equipe")}">${esc(x.email)}</span>`).join(" · ")} <span title="O e-mail principal é o do cadastro mais recente. Para separar, use Limpeza dos dados.">(cadastros unidos)</span></div>` : ""}
        <div style="margin-top:8px">${catTag("segmento", c.segmento)}${catTag("comportamento", c.comportamento, COR_COMP(c.comportamento))}${catTag("estagio", c.estagio, COR_EST(c.estagio))}${catTag("completude", c.completude, "cinza")}${c.multiplicador ? catTag("multiplicador", c.multiplicador, "and") : ""}</div>
      </div></div>
      <div class="nums" style="margin-bottom:0">
        <div><b>${c.n_validas ?? r.validas}</b><span>atividades com inscrição válida</span></div>
        <div><b>${c.n_com_dado ? c.n_presencas : "—"}</b><span>presenças${c.n_com_dado ? ` em ${c.n_com_dado} com registro` : ""}</span></div>
        <div><b>${pct(c.taxa)}</b><span>de presença</span></div>
        <div><b>${r.certificados}</b><span>certificado${r.certificados === 1 ? "" : "s"} registrado${r.certificados === 1 ? "" : "s"}${r.aptas_certificado > r.certificados ? ` · apto(a) em ${r.aptas_certificado}` : ""}</span></div>
        <div><b>${dt(r.primeira)}</b><span>primeira atividade</span></div>
        <div><b>${dt(r.ultima)}</b><span>última atividade${c.faltas_seguidas >= 2 ? ` · ${c.faltas_seguidas} faltas seguidas` : ""}</span></div>
      </div></div>
    ${(f.duplicados || []).length ? `<div class="aviso">Pode ser a mesma pessoa com outro e-mail: ${f.duplicados.map(x => `<b>${esc(x.nome || "")}</b> &lt;${esc(x.email)}&gt; (${esc(x.motivo)}${x.nascimento && c.nascimento ? (x.nascimento === c.nascimento ? ", mesma data de nascimento" : ", data de nascimento diferente") : ""}) <button class="sec peq" data-unir="${esc(x.email)}">unir a esta ficha</button> <a href="#/pessoa/${encodeURIComponent(x.email)}">ver</a>`).join(" · ")}</div>` : ""}
    <div class="grade2" style="margin-top:16px">
      <section style="min-width:0">
        <h2 style="margin-top:0">Participação <span class="sub" style="font-weight:400;font-size:13px">· ${f.atividades.length} atividade${f.atividades.length === 1 ? "" : "s"}</span></h2>
        ${Object.keys(porAno).sort().reverse().map(ano => `<div class="ano">${ano} · ${porAno[ano].length}</div>${porAno[ano].map(cartao).join("")}`).join("") || `<div class="vazio">Sem inscrições: esta pessoa está só no mailing.</div>`}
      </section>
      <aside style="min-width:0">
        <div class="cartao"><h3>Perfil</h3><dl class="linhas">
          ${linha("Instituição", c.instituicao ? cat("instituicao", c.instituicao) : "")}
          ${linha("Vínculo", cat("vinculo", c.vinculo))}${linha("Tipo de unidade", c.unidade ? cat("unidade", c.unidade) : "")}
          ${linha("Cargo", c.cargo ? cat("cargo", c.cargo) : "")}${linha("Atuação", c.atuacao ? cat("atuacao", c.atuacao) : "")}
          ${linha("Formação", c.formacao ? cat("formacao", c.formacao) : "")}${linha("Escolaridade", c.escolaridade ? cat("escolaridade", c.escolaridade) : "")}
          ${linha("Faixa etária", c.faixa_etaria ? cat("faixa_etaria", c.faixa_etaria) : "")}${linha("Gênero", c.genero ? cat("genero", c.genero) : "")}
          ${linha("Cidade", c.cidade ? cat("cidade", c.cidade) + (c.uf ? " · " + cat("uf", c.uf) : "") : "")}
          ${linha("Território", c.zona ? cat("zona", c.zona) + (c.bairro ? " · " + cat("bairro", c.bairro) : "") : (c.regiao ? cat("regiao", c.regiao) : ""))}
          ${linha("Prefere", c.modalidade ? cat("modalidade", c.modalidade) : "")}
          ${linha("Como soube", c.canal ? cat("canal", c.canal) : "")}
        </dl>
        ${Object.keys(pf.eixos || {}).length ? `<h3 style="margin-top:16px">Temas em que se inscreveu</h3>${barras(Object.entries(pf.eixos).slice(0, 6).map(([k, n]) => ({ rotulo: k, n, texto: n, clique: null })))}` : ""}
        ${dec.interesses_declarados ? `<h3 style="margin-top:16px">Interesses que declarou</h3><div class="sub" style="font-size:13px">${esc(dec.interesses_declarados)}</div>` : ""}
        ${dec.disponibilidade_presencial || dec.disponibilidade_remota || dec.dias_preferidos ? `<h3 style="margin-top:16px">Disponibilidade</h3><div class="sub" style="font-size:13px">${[dec.disponibilidade_presencial && "Presencial: " + dec.disponibilidade_presencial, dec.disponibilidade_remota && "On-line: " + dec.disponibilidade_remota, dec.dias_preferidos && "Dias: " + dec.dias_preferidos].filter(Boolean).map(esc).join("<br>")}</div>` : ""}
        </div>
        <div class="cartao" style="margin-top:14px"><h3>Notas da equipe</h3>
          <textarea id="nota" rows="3" style="width:100%" placeholder="Ex.: pediu reemissão de certificado; indicou interesse no curso de orçamento…"></textarea>
          <button id="salvaNota" style="margin-top:6px">Salvar nota</button>
          <div id="notas">${(f.notas_pendentes || []).map(n => `<div class="nota">${esc(n.texto)}<small>${esc(n.autor || "")} · enviando ao computador da Escola…</small></div>`).join("")}${f.notas.map(n => `<div class="nota">${esc(n.texto)}<small>${esc(n.autor || "sem nome")} · ${esc(dt(n.criado_em))} ${esc(String(n.criado_em || "").slice(11, 16))} · <button class="link" data-apaga="${n.id}">apagar</button></small></div>`).join("") || ((f.notas_pendentes || []).length ? "" : `<p class="sub" style="font-size:13px">Nenhuma nota ainda.</p>`)}</div></div>
        <div class="cartao" style="margin-top:14px"><h3>O que a pessoa respondeu nos formulários</h3>
          <div class="sub" style="font-size:13px">As respostas completas dos formulários do Sympla ficam só no computador da Escola (localhost:3100), por proteção de dados. O perfil acima já usa a versão padronizada delas.</div></div>
      </aside>
    </div>`;
  document.getElementById("salvaNota").onclick = async () => { const t = document.getElementById("nota").value.trim(); if (!t) return; await api("/api/notas", { email: p.email, texto: t }); telaPessoa(email); };
  app.querySelectorAll("[data-unir]").forEach(b => b.onclick = async () => { if (!confirm(`Unir ${b.dataset.unir} a esta ficha? As inscrições daquele e-mail passam para ${p.email}. Dá para desfazer depois em "Limpeza dos dados".`)) return; b.disabled = true; b.textContent = "unindo…"; const x = await api("/api/pessoas/unir", { alias: b.dataset.unir, principal: p.email }); if (!x.ok) alert(x.erro); telaPessoa(email); });
  app.querySelectorAll("[data-apaga]").forEach(b => b.onclick = async () => { if (confirm("Apagar esta nota?")) { await api("/api/notas/apagar", { id: b.dataset.apaga }); telaPessoa(email); } });
}

// ------------------------------------------------------------ atividades
const ATIV_VAZIO = { q: "", tipo: "", ano: "", eixo: "", modalidade: "", publico: "", programa: "", dia: "", turno: "", quando: "" };
let estadoAtiv = { ...ATIV_VAZIO, ano: String(new Date().getFullYear()) };   /* por padrão, só o ano corrente; “Todos os anos” na lista */
async function telaAtividades() {
  const _r = ROTA_N;   // se a pessoa já foi para outra aba, esta tela não escreve mais nada
  if (_r !== ROTA_N) return; app.innerHTML = `
    <div style="display:flex;align-items:end;gap:12px"><div><h1>Atividades</h1><div class="sub oc-cel">Eventos do Sympla e atividades registradas aqui. Abra uma atividade para cadastrar encontros e registrar presença.</div></div>
      <button style="margin-left:auto" id="nova">+ Nova atividade<span class="oc-cel"> (fora do Sympla)</span></button></div>
    <div class="filtros">
      <input type="search" id="q" placeholder="Nome da atividade" value="${esc(estadoAtiv.q)}"><button class="sec so-cel" id="abreFiltrosA">${rotFiltros(Object.entries(estadoAtiv).filter(([k, v]) => v && k !== "q" && !(k === "ano" && v === String(new Date().getFullYear()))).length)}</button>
      <select id="tipo"><option value="">Todos os tipos</option>${FILTROS.tipos.map(t => `<option ${t === estadoAtiv.tipo ? "selected" : ""}>${esc(t)}</option>`).join("")}</select>
      <select id="ano"><option value="">Todos os anos</option>${FILTROS.anos.map(t => `<option ${t === estadoAtiv.ano ? "selected" : ""}>${esc(t)}</option>`).join("")}</select>
      <select id="eixo"><option value="">Todos os temas</option>${(FILTROS.eixos||[]).map(t => `<option ${t === estadoAtiv.eixo ? "selected" : ""}>${esc(t)}</option>`).join("")}</select>
      ${sel("modalidade", "Qualquer modalidade", ["Presencial", "Online", "Híbrida"], estadoAtiv.modalidade)}
      ${sel("publico", "Qualquer público prioritário", [...(FILTROS.publicos || []), "(sem marcação)"], estadoAtiv.publico)}
      ${sel("programa", "Qualquer programa", [...(FILTROS.programas || []), "(sem marcação)"], estadoAtiv.programa)}
    </div>
    <div class="toggles so-aberto" style="margin-top:0">
      <label>Dia da semana<div class="seg" data-ativ="dia">${[["", "Todos"], ...["Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado", "Domingo"].map(d => [d, d.slice(0, 3)])].map(([v, r]) => `<button data-v="${v}" title="${v || "todos os dias"}" class="${estadoAtiv.dia === v ? "on" : ""}">${r}</button>`).join("")}</div></label>
      <label>Turno<div class="seg" data-ativ="turno">${[["", "Todos"], ["Manhã", "Manhã"], ["Tarde", "Tarde"], ["Noite", "Noite"]].map(([v, r]) => `<button data-v="${v}" title="${v === "Manhã" ? "início antes das 12h" : v === "Tarde" ? "início entre 12h e 18h" : v === "Noite" ? "início a partir das 18h" : "todos os turnos"}" class="${estadoAtiv.turno === v ? "on" : ""}">${r}</button>`).join("")}</div></label>
      <label>Quando<div class="seg" data-ativ="quando">${[["", "Todas"], ["realizadas", "Realizadas"], ["proximas", "Próximas"]].map(([v, r]) => `<button data-v="${v}" class="${estadoAtiv.quando === v ? "on" : ""}">${r}</button>`).join("")}</div></label>
      ${Object.entries(estadoAtiv).some(([k, v]) => v) ? `<button class="link" id="limpaAtiv" style="align-self:flex-end">limpar filtros</button>` : ""}
    </div>
    <div id="resumoAtiv" class="legenda"></div>
    <div id="lista" class="cartao" style="padding:0;overflow:hidden"></div>`;
  const recarrega = async () => {
    const l = await api("/api/atividades?" + new URLSearchParams(limpos(estadoAtiv)));
    const sv = l.reduce((s, a) => s + (a.validas || 0), 0), cd = l.reduce((s, a) => s + (a.com_registro || 0), 0), pr = l.reduce((s, a) => s + (a.presentes || 0), 0);
    const filtroTxt = [estadoAtiv.dia, estadoAtiv.turno && estadoAtiv.turno.toLowerCase(), estadoAtiv.quando === "realizadas" ? "já realizadas" : estadoAtiv.quando === "proximas" ? "próximas" : "", estadoAtiv.ano, estadoAtiv.modalidade, estadoAtiv.eixo, estadoAtiv.tipo].filter(Boolean).join(" · ");
    document.getElementById("resumoAtiv").innerHTML = `<b>${mil(l.length)}</b> atividade${l.length === 1 ? "" : "s"}${filtroTxt ? " (" + esc(filtroTxt) + ")" : ""} · ${mil(sv)} inscrições válidas · média de ${l.length ? Math.round(sv / l.length) : 0} por atividade · presença ${cd ? pct(Math.round(1000 * pr / cd) / 10) : "—"} onde há registro`;
    document.getElementById("lista").innerHTML = l.length ? `<table class="so-desk"><thead><tr><th>Atividade</th><th>Tipo · temas</th><th>Público · programa</th><th>Data · horário</th><th class="num">Inscrições válidas</th><th class="num">Presença</th><th class="num">Certif.</th><th class="num">Encontros</th></tr></thead><tbody>
      ${l.map(a => `<tr class="clic" data-id="${esc(a.id)}"><td><span class="mini"${a.imagem ? ` style="background-image:url('${esc(a.imagem)}')"` : ""}></span><b>${esc(a.nome)}</b>${a.origem === "manual" ? ` <span class="tag cinza">manual</span>` : a.origem === "sympla-painel" ? ` <span class="tag cinza">planilha do painel</span>` : ""}${a.cancelado ? ` <span class="tag nao">cancelado</span>` : ""}</td>
        <td>${esc(a.tipo)}<br>${(a.eixos || []).map(e => `<span class="tag cinza">${esc(e)}</span>`).join("")}</td><td>${a.publico ? esc(a.publico) : `<small class="sub">—</small>`}${a.programa ? `<br><span class="tag">${esc(a.programa)}</span>` : ""}</td><td style="white-space:nowrap">${dt(a.inicio)} <small class="sub">${esc((a.inicio || "").slice(11, 16))}</small><br><small class="sub">${esc([a.dia, a.turno && a.turno.toLowerCase(), a.modalidade].filter(Boolean).join(" · "))}</small></td><td class="num">${mil(a.validas)}${a.inscritos > a.validas ? `<br><small class="sub">${mil(a.inscritos)} no total</small>` : ""}</td><td class="num">${pct(a.presenca_pct)}</td><td class="num">${a.certificados || "—"}</td><td class="num">${a.encontros}</td></tr>`).join("")}</tbody></table>
      <div class="cartoes-cel">${l.map(a => `<div class="acel clic" data-id="${esc(a.id)}"><span class="mini"${a.imagem ? ` style="background-image:url('${esc(a.imagem)}')"` : ""}></span><div style="min-width:0">
        <div class="t">${esc(a.nome)}</div>${a.cancelado ? `<span class="tag nao">cancelado</span>` : ""}
        <div class="m">${dt(a.inicio)} ${esc((a.inicio || "").slice(11, 16))} · ${esc([a.dia && a.dia.slice(0, 3), a.turno && a.turno.toLowerCase(), a.modalidade].filter(Boolean).join(" · "))}</div>
        <div class="m">${esc(a.tipo || "")}${a.tipo ? " · " : ""}<b>${mil(a.validas)}</b> inscr. · pres. ${pct(a.presenca_pct)}${a.certificados ? ` · ${a.certificados} certif.` : ""}</div>
      </div></div>`).join("")}</div>`
      : `<div class="vazio">Nenhuma atividade encontrada.</div>`;
    document.querySelectorAll("tr.clic, .acel").forEach(tr => tr.onclick = () => location.hash = "#/atividade/" + encodeURIComponent(tr.dataset.id));
  };
  gaveta(GAVETA.ativ);
  document.getElementById("abreFiltrosA").onclick = () => { GAVETA.ativ = !GAVETA.ativ; gaveta(GAVETA.ativ); };
  let t;
  document.getElementById("q").oninput = e => { clearTimeout(t); t = setTimeout(() => { estadoAtiv.q = e.target.value; recarrega(); }, 250); };
  ["tipo", "ano", "eixo", "modalidade", "publico", "programa"].forEach(id => document.getElementById(id).onchange = e => { estadoAtiv[id] = e.target.value; telaAtividades(); });
  document.querySelectorAll("[data-ativ] button").forEach(b => b.onclick = () => { estadoAtiv[b.parentNode.dataset.ativ] = b.dataset.v; telaAtividades(); });
  const la = document.getElementById("limpaAtiv"); if (la) la.onclick = () => { estadoAtiv = { ...ATIV_VAZIO, ano: String(new Date().getFullYear()) }; telaAtividades(); };
  document.getElementById("nova").onclick = () => modal(`
    <h2 style="margin-top:0">Nova atividade</h2>
    <p class="sub" style="font-size:13px">Para atividades que não passaram pelo Sympla (ex.: turmas do Parlamento Jovem, oficinas com lista em papel).</p>
    <p><input id="mNome" placeholder="Nome da atividade" style="width:100%"></p>
    <p style="display:flex;gap:8px"><input id="mTipo" list="tiposL" placeholder="Tipo (ex.: Curso livre)" style="flex:1"><datalist id="tiposL">${FILTROS.tipos.map(t => `<option>${esc(t)}</option>`).join("")}</datalist>
      <input id="mIni" type="date" title="Início"><input id="mFim" type="date" title="Fim"></p>`,
    async () => {
      const nome = document.getElementById("mNome").value.trim(), ini = document.getElementById("mIni").value;
      if (!nome || !ini) { alert("Informe nome e data de início."); return false; }
      const r = await api("/api/atividade/criar", { nome, tipo: document.getElementById("mTipo").value.trim(), inicio: ini, fim: document.getElementById("mFim").value || ini });
      await carregaFiltros(); location.hash = "#/atividade/" + encodeURIComponent(r.id);
    });
  recarrega();
}

async function telaAtividade(id) {
  const _r = ROTA_N;   // se a pessoa já foi para outra aba, esta tela não escreve mais nada
  const a = await api("/api/atividade?id=" + encodeURIComponent(id));
  if (a.erro) { if (_r !== ROTA_N) return; app.innerHTML = `<div class="vazio">${esc(a.erro)}</div>`; return; }
  const ev = a.evento, encs = a.encontros, virt = encs.length === 1 && encs[0].virtual;
  if (_r !== ROTA_N) return; app.innerHTML = `
    <button class="link" onclick="history.back()">← voltar</button>
    <h1 style="margin-top:8px">${esc(ev.nome)}</h1>
    <div class="sub">${dt(ev.inicio)} ${esc((ev.inicio || "").slice(11, 16))}${ev.fim && ev.fim.slice(0,10) !== (ev.inicio||"").slice(0,10) ? " a " + dt(ev.fim) : ""}${ev.modalidade ? " · " + esc(ev.modalidade) : ""}${ev.local ? " · " + esc(ev.local) : ""} · ${ev.origem === "manual" ? "registrada manualmente" : "Sympla"}${ev.url ? ` · <a href="${esc(ev.url)}" target="_blank" rel="noopener">página do evento</a>` : ""}</div>
    <div class="filtros">
      <label class="sub">Tipo: <input id="tipo" list="tiposL" value="${esc(ev.tipo)}"><datalist id="tiposL">${FILTROS.tipos.map(t => `<option>${esc(t)}</option>`).join("")}</datalist></label>
      <button class="sec peq" id="salvaTipo">salvar tipo</button>
    </div>
    <div class="nums">
      <div><b>${a.resumo.inscritos}</b><span>inscrições</span></div><div><b>${a.resumo.validos}</b><span>válidas</span></div>
      <div><b>${encs.length}</b><span>encontro${encs.length > 1 ? "s" : ""}</span></div><div><b>${a.resumo.aptos}</b><span>aptos a certificado (frequência mínima ${a.resumo.freq_minima}%)</span></div>
    </div>
    ${a.previsao ? `<div class="cartao" style="margin-bottom:14px"><b>Quem se inscreveu e presença esperada</b>
      <div class="sub" style="font-size:13px;margin:4px 0 8px">Pelo histórico de presença de cada inscrito(a) em outras atividades, espere cerca de <b>${a.previsao.esperados} pessoas (${a.previsao.pct}% das inscrições válidas)</b>${a.previsao.vieram != null ? ` — vieram ${a.previsao.vieram} pelo check-in` : ""}. ${a.previsao.sem_historico} não têm histórico (contam com a presença típica de estreantes).</div>
      <div>${a.previsao.comportamento.map(([c, n]) => `<span class="tag ${COR_COMP(c)}">${esc(c)} · ${n}</span>`).join("")}</div>
      <div style="margin-top:4px">${a.previsao.segmento.map(([c, n]) => `<span class="tag cinza">${esc(c)} · ${n}</span>`).join("")}</div></div>` : ""}
    <div class="cartao" style="margin-bottom:14px"><b>Temas da atividade</b> <span class="sub" style="font-size:13px">${ev.temas_marcados ? "marcados pela equipe" : "sugeridos pelo nome — confirme ou corrija"} · escolha o principal e, se precisar, um secundário (máximo 2)</span>
      <div style="margin-top:8px;display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:2px 16px">${(FILTROS.temas || []).map(t => `<label title="${esc(t.descricao || "")}" style="font-size:13.5px"><input type="checkbox" data-tema="${esc(t.tema)}" ${ev.eixos.includes(t.tema) ? "checked" : ""}> ${esc(t.tema)}</label>`).join("")}</div>
      <button class="sec peq" id="salvaTemas" style="margin-top:8px">Salvar temas</button>
      <div style="margin-top:14px;display:flex;gap:12px;flex-wrap:wrap;align-items:end">
        <label class="sub" style="font-size:13px">Público prioritário (para quem foi pensada)<br><select id="mPublico"><option value="">— sem marcação —</option>${(FILTROS.publicos || []).map(p => `<option ${p === ev.publico ? "selected" : ""}>${esc(p)}</option>`).join("")}</select></label>
        <label class="sub" style="font-size:13px">Programa ou série (faz parte de quê)<br><input id="mPrograma" list="progL" value="${esc(ev.programa || "")}" placeholder="nenhum" style="min-width:260px"><datalist id="progL">${(FILTROS.programas || []).map(p => `<option>${esc(p)}</option>`).join("")}</datalist></label>
        <button class="sec peq" id="salvaMarc">Salvar público e programa</button></div>
      ${a.alcance ? `<div class="sub" style="font-size:13px;margin-top:8px">Alcance: <b>${a.alcance.pct}%</b> das inscrições válidas (${a.alcance.do_publico} de ${a.alcance.total}) são do público prioritário “${esc(a.alcance.publico)}”, pelo segmento de cada pessoa no histórico.</div>` : ""}</div>
    <div class="cartao">
      <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap"><b>Encontros</b>
        ${virt ? `<span class="sub" style="font-size:13px">Sem encontros cadastrados: tratada como encontro único em ${dt(encs[0].data)}. O check-in do Sympla vale para ele.</span>` : ""}
        <button id="abreCheckin" style="margin-left:auto">Abrir check-in</button>
        <button class="sec peq" id="geraEnc">+ gerar encontros</button>
        <button class="sec peq" id="addEnc">+ cadastrar por data</button>
        <button class="sec peq" id="addPart">+ incluir participante</button></div>
      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:10px;font-size:13.5px">Certificado para quem tiver no mínimo
        <input id="freqMin" type="number" min="0" max="100" step="5" value="${a.resumo.freq_minima}" style="width:76px">% de presença nos encontros
        <button class="sec peq" id="salvaFreq">salvar</button><span class="sub" style="font-size:12.5px">${a.evento.freq_minima == null ? "(padrão da Escola)" : "(definido para esta atividade)"}</span></div>
      ${virt ? "" : `<div class="enc" style="margin-top:10px">${encs.map(e => `<span>${dt(e.data)}${e.titulo ? " · " + esc(e.titulo) : ""} <button class="link" data-apaga="${esc(e.id)}">✕</button></span>`).join("")}</div>`}
    </div>
    <div class="cartao" style="margin-top:14px"><div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap"><b>Certificados</b>
        <span class="sub" style="font-size:13px">${a.resumo.certificados} registrado(s) · ${a.resumo.aptos} apto(s) pela frequência</span>
        <button class="sec peq" id="certAptos" style="margin-left:auto">Marcar todos os aptos como “recebeu”</button><button class="sec peq" id="certLista">Colar lista de quem recebeu</button></div>
      <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-top:12px"><b>Imagem de divulgação</b>
        ${ev.imagem && /^http/.test(ev.imagem) ? `<img src="${esc(ev.imagem)}" alt="" style="height:54px;border-radius:6px">` : `<span class="sub" style="font-size:13px">sem imagem</span>`}
        <input id="imgUrl" placeholder="https://… (endereço da imagem usada na divulgação)" value="${esc(ev.imagem && /^http/.test(ev.imagem) ? ev.imagem : "")}" style="flex:1;min-width:260px"><button class="sec peq" id="salvaImg">Salvar imagem</button></div></div>
    <h2>Presença e certificado</h2>
    <div class="legenda">Clique numa célula para marcar ou desmarcar presença. ✓ verde = presente; o ponto indica registro feito aqui (os demais vêm do check-in do Sympla). Encontros futuros ficam cinza. Use “colar lista” para marcar vários de uma vez a partir de uma lista de e-mails.</div>
    <div class="rolagem"><table class="presenca"><thead><tr><th>Participante</th><th>Situação</th><th class="c">Certif.</th>
      ${encs.map(e => `<th class="c" title="${esc(e.titulo || "")}">${dt(e.data).slice(0, 5)}<br><button class="link" data-lista="${esc(e.id)}">colar lista</button></th>`).join("")}</tr></thead>
      <tbody>${a.participantes.map(p => `<tr><td><a href="#/pessoa/${encodeURIComponent(p.email)}" style="color:inherit"><b>${esc(p.nome || p.email)}</b></a><br><small class="sub">${esc(p.email)}</small></td>
        <td>${situacaoTag(p)}${p.comportamento ? `<br><span class="tag ${COR_COMP(p.comportamento)}" title="histórico em todas as atividades">${esc(p.comportamento)}</span>` : ""}</td>
        <td class="c ${p.certificado ? "p" : "f"}" data-cert="${esc(p.email)}" data-tem="${p.certificado ? 1 : 0}" title="recebeu certificado?">${p.certificado ? "✓" : "–"}</td>
        ${p.encontros.map(e => `<td class="c ${!e.realizado ? "fut" : e.presente ? "p" : "f"} ${e.origem && e.origem !== "sympla" ? "man" : ""}" data-enc="${esc(e.encontro_id)}" data-email="${esc(p.email)}" data-pres="${e.presente ? 1 : 0}" data-real="${e.realizado ? 1 : 0}">${!e.realizado ? "·" : e.presente ? "✓" : "–"}</td>`).join("")}</tr>`).join("")}
      </tbody></table></div>`;
  document.getElementById("salvaMarc").onclick = async () => { await api("/api/atividade/marcacoes", { id: ev.id, publico: document.getElementById("mPublico").value, programa: document.getElementById("mPrograma").value.trim() }); await carregaFiltros(); telaAtividade(id); };
  document.getElementById("salvaTemas").onclick = async () => {
    const marcados = [...document.querySelectorAll("[data-tema]:checked")].map(c => c.dataset.tema);
    if (marcados.length > 2) { alert("Escolha no máximo 2 temas: o principal e um secundário."); return; }
    const principal = marcados.length === 2 && !confirm(`O tema principal é "${marcados[0]}"?\n\nOK = sim · Cancelar = o principal é "${marcados[1]}"`) ? [marcados[1], marcados[0]] : marcados;
    await api("/api/atividade/temas", { id: ev.id, temas: principal }); await carregaFiltros(); telaAtividade(id); };
  document.getElementById("salvaTipo").onclick = async () => { await api("/api/atividade/tipo", { id: ev.id, tipo: document.getElementById("tipo").value.trim() }); await carregaFiltros(); telaAtividade(id); };
  document.querySelectorAll("td.c[data-enc]").forEach(td => td.onclick = async () => {
    if (td.dataset.real !== "1" && !confirm("Este encontro ainda não aconteceu. Registrar mesmo assim?")) return;
    await api("/api/presenca", { encontro_id: td.dataset.enc, email: td.dataset.email, presente: td.dataset.pres !== "1" });
    telaAtividade(id);
  });
  document.querySelectorAll("[data-apaga]").forEach(b => b.onclick = async () => { if (confirm("Apagar este encontro e as presenças registradas nele?")) { await api("/api/encontros/apagar", { id: b.dataset.apaga }); telaAtividade(id); } });
  document.querySelectorAll("[data-lista]").forEach(b => b.onclick = () => modal(`
    <h2 style="margin-top:0">Colar lista de presença</h2>
    <p class="sub" style="font-size:13px">Cole os e-mails de quem esteve presente (de uma planilha, formulário ou lista). Um por linha ou separados por vírgula.</p>
    <textarea id="mLista"></textarea>`, async () => {
      const r = await api("/api/presenca/lista", { evento_id: ev.id, encontro_id: b.dataset.lista, texto: document.getElementById("mLista").value });
      alert(`${r.marcados} presença(s) registrada(s).` + (r.nao_inscritos.length ? `\n\nNão estão inscritos nesta atividade (inclua antes, se for o caso):\n${r.nao_inscritos.join("\n")}` : ""));
      telaAtividade(id);
    }));
  document.getElementById("abreCheckin").onclick = () => location.hash = "#/checkin/" + encodeURIComponent(ev.id);
  document.getElementById("salvaFreq").onclick = async () => { const r = await api("/api/atividade/freq", { id: ev.id, valor: document.getElementById("freqMin").value }); if (!r.ok) alert(r.erro); telaAtividade(id); };
  document.getElementById("geraEnc").onclick = () => modal(`
    <h2 style="margin-top:0">Gerar encontros</h2>
    <p class="sub" style="font-size:13px">Cria os encontros de uma vez, numerados. Depois é possível apagar ou acrescentar datas avulsas.</p>
    ${virt ? `<div class="aviso">A atividade deixa de ser “encontro único”. O check-in do Sympla passa a valer só para o encontro da mesma data.</div>` : ""}
    <p style="display:flex;gap:10px;flex-wrap:wrap;align-items:end"><label style="font-size:12.5px">Quantos encontros<br><input id="gN" type="number" min="1" max="200" value="${Math.max(2, encs.length)}" style="width:90px"></label>
      <label style="font-size:12.5px">Primeiro encontro<br><input id="gIni" type="date" value="${esc((ev.inicio || "").slice(0, 10))}"></label>
      <label style="font-size:12.5px">Nome<br><input id="gTit" value="Encontro" style="width:130px"></label></p>
    <p style="font-size:13.5px"><label><input type="radio" name="gRep" value="7" checked> toda semana</label> &nbsp; <label><input type="radio" name="gRep" value="1"> todo dia</label> &nbsp; <label><input type="radio" name="gRep" value="dias"> nos dias:</label>
      ${["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"].map((d, i) => `<label style="margin-left:6px"><input type="checkbox" class="gDia" value="${i}"> ${d}</label>`).join("")}</p>`, async () => {
      const rep = document.querySelector("[name=gRep]:checked").value, dias = [...document.querySelectorAll(".gDia:checked")].map(x => Number(x.value));
      if (rep === "dias" && !dias.length) { alert("Marque os dias da semana."); return false; }
      const r = await api("/api/encontros/gerar", { evento_id: ev.id, quantidade: document.getElementById("gN").value, primeira: document.getElementById("gIni").value,
        intervalo: rep === "dias" ? null : Number(rep), dias_semana: rep === "dias" ? dias : null, titulo: document.getElementById("gTit").value });
      if (!r.ok) { alert(r.erro); return false; }
      telaAtividade(id);
    });
  document.querySelectorAll("td[data-cert]").forEach(td => td.onclick = async () => { await api("/api/atividade/certificados", { evento_id: ev.id, emails: [td.dataset.cert], valor: td.dataset.tem !== "1" }); telaAtividade(id); });
  document.getElementById("certAptos").onclick = async () => { if (!confirm(`Registrar que os ${a.resumo.aptos} participantes aptos receberam certificado?`)) return; const r = await api("/api/atividade/certificados", { evento_id: ev.id, aptos: true }); alert(`${r.marcados} certificado(s) registrado(s).`); telaAtividade(id); };
  document.getElementById("certLista").onclick = () => modal(`
    <h2 style="margin-top:0">Quem recebeu certificado</h2>
    <p class="sub" style="font-size:13px">Cole os e-mails de quem recebeu (por exemplo, a coluna de e-mails da planilha de emissão). Um por linha ou separados por vírgula.</p>
    <textarea id="mCert"></textarea>`, async () => {
      const r = await api("/api/atividade/certificados", { evento_id: ev.id, texto: document.getElementById("mCert").value });
      alert(`${r.marcados} certificado(s) registrado(s).` + (r.nao_inscritos.length ? `\n\nNão estão inscritos nesta atividade:\n${r.nao_inscritos.join("\n")}` : "")); telaAtividade(id); });
  document.getElementById("salvaImg").onclick = async () => { const r = await api("/api/atividade/imagem", { id: ev.id, url: document.getElementById("imgUrl").value }); if (!r.ok) alert(r.erro); telaAtividade(id); };
  document.getElementById("addEnc").onclick = () => modal(`
    <h2 style="margin-top:0">Cadastrar encontros</h2>
    <p class="sub" style="font-size:13px">Uma data por linha, opcionalmente seguida do título. Ex.:<br><code>04/08/2026 Aula 1 – O que faz um vereador</code><br><code>11/08/2026 Aula 2</code></p>
    ${virt ? `<div class="aviso">A atividade deixa de ser “encontro único”. O check-in do Sympla passa a valer só para o encontro da mesma data.</div>` : ""}
    <textarea id="mEnc"></textarea>`, async () => {
      const r = await api("/api/encontros/criar", { evento_id: ev.id, linhas: document.getElementById("mEnc").value });
      if (r.nao_entendidas.length) alert("Não entendi estas linhas:\n" + r.nao_entendidas.join("\n"));
      telaAtividade(id);
    });
  document.getElementById("addPart").onclick = () => modal(`
    <h2 style="margin-top:0">Incluir participante</h2>
    <p class="sub" style="font-size:13px">Para quem participou sem inscrição no Sympla.</p>
    <p><input id="mNomeP" placeholder="Nome completo" style="width:100%"></p><p><input id="mEmailP" placeholder="E-mail" style="width:100%"></p>`, async () => {
      const r = await api("/api/participante/adicionar", { evento_id: ev.id, email: document.getElementById("mEmailP").value, nome: document.getElementById("mNomeP").value.trim() });
      if (!r.ok) { alert(r.erro); return false; } telaAtividade(id);
    });
}

// ------------------------------------------------------------ utilidades
function modal(html, aoConfirmar) {
  const m = document.createElement("div"); m.className = "modal";
  m.innerHTML = `<div class="cartao">${html}<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px"><button class="sec" data-x>Cancelar</button><button data-ok>Salvar</button></div></div>`;
  document.body.appendChild(m);
  m.querySelector("[data-x]").onclick = () => m.remove();
  m.querySelector("[data-ok]").onclick = async () => { if ((await aoConfirmar()) !== false) m.remove(); };
  const campo = m.querySelector("input,textarea"); if (campo) campo.focus();
}

// ==================================================================== de onde vêm os dados (no lugar do servidor local)
const hojeBR = () => new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
const DIAS = ["Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado", "Domingo"];
const TURNOS = ["Manhã", "Tarde", "Noite"];
const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const STATUS_VALIDOS = new Set(["", "Aprovado", "Manual"]);
const TAXA_ESTREANTE = 0.23;
const turno = ini => { const h = parseInt(String(ini || "").slice(11, 13), 10); return isNaN(h) ? null : h < 12 ? "Manhã" : h < 18 ? "Tarde" : "Noite"; };
const diaSemana = ini => { const m = String(ini || "").match(/^(\d{4})-(\d{2})-(\d{2})/); if (!m) return null; const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).getUTCDay(); return DIAS[(d + 6) % 7]; };
const semAc = s => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const ts = s => String(s || "").replace("T", " ").slice(0, 19);
const erroDe = r => { if (r.error) throw new Error(r.error.message); return r.data; };

async function todas(fazer, tam = 1000) {           // lê todas as linhas de uma consulta, de 1000 em 1000
  const out = [];
  for (let i = 0; ; i += tam) { const d = erroDe(await fazer().range(i, i + tam - 1)); out.push(...d); if (d.length < tam) break; }
  return out;
}
async function emPartes(lista, tam, fn) { const out = []; for (let i = 0; i < lista.length; i += tam) out.push(...(await fn(lista.slice(i, i + tam)))); return out; }

// ---- números do Painel e opções de filtro (publicados pelo Mac em part_painel)
let BASE = null, BASE_EM = 0;
async function base() {
  if (BASE && Date.now() - BASE_EM < 5 * 60e3) return BASE;
  const d = erroDe(await SBc().from("part_painel").select("dados,atualizado_em").eq("chave", "base").maybeSingle());
  if (!d) throw new Error("O computador da Escola ainda não publicou os números do Painel. Confira a aba Sincronização.");
  const b = d.dados; const C = b.campos, ix = Object.fromEntries(C.map((c, i) => [c, i]));
  const pes = b.pessoas.map(p => { const o = {}; C.forEach((c, i) => { o[c] = c === "n_validas" ? p[i] : (p[i] < 0 ? null : b.dic[p[i]]); }); return o; });
  const evs = b.eventos.map(e => ({ ...e, eixos: e.eixos || [] }));
  const linhas = b.linhas.map(([pi, ei, fl]) => [pi, evs[ei].id, !!(fl & 1), !!(fl & 2), !!(fl & 4)]);
  const evsPorId = Object.fromEntries(evs.map(e => [e.id, e]));
  BASE = { evs: evsPorId, lista: evs, linhas, pessoas: pes, previsoes: b.previsoes || {}, ix }; BASE_EM = Date.now();
  return BASE;
}
async function carregaFiltros() {
  const [f, l] = await Promise.all([SBc().from("part_painel").select("dados").eq("chave", "filtros").maybeSingle(),
    SBc().from("part_listas").select("id,nome,filtros,criado_por,criado_em").order("nome")]);
  FILTROS = { tipos: [], anos: [], freq_minima: 75, ...((f.data && f.data.dados) || {}),
    listas: (l.data || []).map(x => ({ ...x, filtros: JSON.stringify(x.filtros || {}) })) };
  OPC_PAINEL = null;
}

// ---- Painel: a mesma conta do painel.py do Mac, feita no navegador
const passa = (ev, f, ignora = []) => !ev.cancelado && !(!ignora.includes("ano") && f.ano && ev.ano !== f.ano) && !(f.evento && ev.id !== f.evento)
  && !(f.tipo && ev.tipo !== f.tipo) && !(f.eixo && !ev.eixos.includes(f.eixo)) && !(f.modalidade && ev.modalidade !== f.modalidade)
  && !(f.turno && ev.turno !== f.turno) && !(f.dia && ev.dia !== f.dia) && !(f.publico && ev.publico !== f.publico) && !(f.programa && ev.programa !== f.programa);
const pctN = (a, b) => b ? Math.round(1000 * a / b) / 10 : null;
function totais(linhas, B, ate) {
  let insc = 0, cd = 0, pres = 0, cert = 0; const eventos = new Set(), gente = new Map();
  for (const [em, evId, veio, tem, ce] of linhas) {
    const ev = B.evs[evId]; if (ate && ev.inicio.slice(5, 10) > ate) continue;
    insc++; eventos.add(evId); if (tem) { cd++; if (veio) pres++; } if (ce) cert++;
    const g = gente.get(em); if (g === undefined || ev.inicio < g) gente.set(em, ev.inicio);
  }
  let novos = 0; for (const [em, ini] of gente) if ((B.pessoas[em] || {}).primeira === ini) novos++;
  return { atividades: eventos.size, inscricoes: insc, pessoas: gente.size, presenca_pct: pctN(pres, cd), presencas: pres, com_registro: cd,
    certificados: cert, novos, retornaram: gente.size - novos, media_por_atividade: eventos.size ? Math.round(10 * insc / eventos.size) / 10 : null };
}
function porAtrib(linhas, B, chave, ordem) {
  const g = new Map();
  for (const [em, evId, veio, tem] of linhas) {
    const v = B.evs[evId][chave];
    for (let k of (Array.isArray(v) ? v : [v])) {
      if (!k) k = ["publico", "programa"].includes(chave) ? "(sem marcação)" : "Não informado";
      let d = g.get(k); if (!d) g.set(k, d = { ev: new Set(), insc: 0, cd: 0, pres: 0 });
      d.ev.add(evId); d.insc++; if (tem) { d.cd++; if (veio) d.pres++; }
    }
  }
  const out = [...g].map(([k, d]) => ({ valor: k, atividades: d.ev.size, inscricoes: d.insc, media: Math.round(10 * d.insc / d.ev.size) / 10, presenca_pct: pctN(d.pres, d.cd) }));
  if (ordem) out.sort((a, b) => (ordem.indexOf(a.valor) < 0 ? 99 : ordem.indexOf(a.valor)) - (ordem.indexOf(b.valor) < 0 ? 99 : ordem.indexOf(b.valor)));
  else out.sort((a, b) => b.inscricoes - a.inscricoes);
  return out;
}
const v2 = n => Number(n).toFixed(1).replace(".", ",");
function destaquesDe(tot, comp, turnos, mods, temas, proj) {
  const d = [];
  if (comp && comp.inscricoes) { const v = Math.round(100 * (tot.inscricoes - comp.inscricoes) / comp.inscricoes);
    d.push(`Inscrições ${v >= 0 ? "subiram" : "caíram"} ${Math.abs(v)}% em relação a${comp.rotulo.includes("mesmo") ? "o" : ""} ${comp.rotulo} (${mil(comp.inscricoes)} → ${mil(tot.inscricoes)}).`); }
  let c = turnos.filter(t => t.presenca_pct != null && t.atividades >= 3);
  if (c.length >= 2) { const m = c.reduce((a, b) => b.presenca_pct > a.presenca_pct ? b : a), p = c.reduce((a, b) => b.presenca_pct < a.presenca_pct ? b : a);
    if (m.presenca_pct - p.presenca_pct >= 3) d.push(`Quem se inscreve para a ${m.valor.toLowerCase()} comparece mais (${v2(m.presenca_pct)}%) do que para a ${p.valor.toLowerCase()} (${v2(p.presenca_pct)}%).`); }
  c = mods.filter(t => t.presenca_pct != null && t.atividades >= 3 && t.valor !== "Não informada");
  if (c.length >= 2) { const m = c.reduce((a, b) => b.media > a.media ? b : a), mp = c.reduce((a, b) => b.presenca_pct > a.presenca_pct ? b : a);
    d.push(`Atividades em formato ${m.valor.toLowerCase()} atraem mais inscrições (${v2(m.media)} por atividade); a presença é maior no formato ${mp.valor.toLowerCase()} (${v2(mp.presenca_pct)}%).`); }
  if (tot.pessoas && tot.retornaram) d.push(`${Math.round(100 * tot.novos / tot.pessoas)}% das pessoas deste recorte chegaram à Escola por ele; ${Math.round(100 * tot.retornaram / tot.pessoas)}% já tinham participado antes.`);
  c = temas.filter(t => t.atividades >= 2 && t.valor !== "A classificar");
  if (c.length) { const m = c.reduce((a, b) => b.media > a.media ? b : a); d.push(`Tema que mais atrai por atividade: ${m.valor} (${v2(m.media)} inscrições em média, ${m.atividades} atividades).`); }
  if (proj) d.push(`No ritmo atual, ${proj.ano} deve fechar com cerca de ${mil(proj.projecao)} inscrições (${mil(proj.ano_anterior_total)} no ano anterior).`);
  return d;
}
async function painelDados(f) {
  const B = await base(), hoje = hojeBR();
  f = Object.fromEntries(Object.entries(f).filter(([, v]) => v));
  const ids = new Set(B.lista.filter(ev => passa(ev, f)).map(e => e.id));
  const linhas = B.linhas.filter(l => ids.has(l[1]));
  const passadas = linhas.filter(l => B.evs[l[1]].inicio.slice(0, 10) <= hoje);
  const tot = totais(passadas, B);
  let comp = null;
  if (f.ano && !f.evento) {
    const ant = String(+f.ano - 1);
    const idsAnt = new Set(B.lista.filter(ev => passa(ev, f, ["ano"]) && ev.ano === ant).map(e => e.id));
    const ate = f.ano === hoje.slice(0, 4) ? hoje.slice(5, 10) : null;
    const tA = totais(B.linhas.filter(l => idsAnt.has(l[1])), B, ate);
    if (tA.inscricoes) comp = { rotulo: ate ? `mesmo período de ${ant}` : ant, ...tA };
  }
  const porMes = !!f.ano, grupos = new Map();
  for (const l of passadas) { const ev = B.evs[l[1]], k = porMes ? ev.mes : ev.ano; if (!k) continue; if (!grupos.has(k)) grupos.set(k, []); grupos.get(k).push(l); }
  const serie = [...grupos.keys()].sort().map(k => ({ rotulo: porMes ? MESES[+k - 1] : k, ...totais(grupos.get(k), B) }));
  const matriz = new Map();
  for (const [em, evId, veio, tem] of passadas) { const ev = B.evs[evId]; if (!ev.dia || !ev.turno) continue; const k = ev.dia + "|" + ev.turno;
    let d = matriz.get(k); if (!d) matriz.set(k, d = { ev: new Set(), insc: 0, cd: 0, pres: 0 }); d.ev.add(evId); d.insc++; if (tem) { d.cd++; if (veio) d.pres++; } }
  const dia_turno = [...matriz].map(([k, d]) => ({ dia: k.split("|")[0], turno: k.split("|")[1], atividades: d.ev.size, media: Math.round(10 * d.insc / d.ev.size) / 10, presenca_pct: pctN(d.pres, d.cd) }));
  const emails = new Set(passadas.map(l => l[0]));
  const publico = (campo, ordem, limite = 8) => { const c = new Map(); for (const e of emails) { const v = (B.pessoas[e] || {})[campo] || "Não informado"; c.set(v, (c.get(v) || 0) + 1); }
    let it = [...c].map(([valor, pessoas]) => ({ valor, pessoas })).sort((a, b) => b.pessoas - a.pessoas);
    if (ordem) it.sort((a, b) => (a.valor === "Não informado") - (b.valor === "Não informado") || a.valor.localeCompare(b.valor));
    return it.slice(0, limite); };
  const porEv = new Map();
  for (const [em, evId, veio, tem, ce] of linhas) { let p = porEv.get(evId); if (!p) porEv.set(evId, p = [0, 0, 0, 0]); p[0]++; if (tem) p[1]++; if (tem && veio) p[2]++; if (ce) p[3]++; }
  const ativ = [...porEv].map(([i, p]) => { const e = B.evs[i]; return { id: i, nome: e.nome, inicio: e.inicio, tipo: e.tipo, modalidade: e.modalidade, turno: e.turno, eixos: e.eixos, imagem: e.imagem,
    inscricoes: p[0], presenca_pct: pctN(p[2], p[1]), certificados: p[3] }; });
  const realizadas = ativ.filter(a => a.inicio.slice(0, 10) <= hoje);
  const proximas = ativ.filter(a => a.inicio.slice(0, 10) > hoje).sort((a, b) => a.inicio.localeCompare(b.inicio)).slice(0, 8);
  proximas.forEach(a => { const pv = B.previsoes[a.id]; a.previsao = pv || null; a.esperados = pv ? pv.esperados : null; });
  let proj = null; const anoAtual = hoje.slice(0, 4);
  if (!f.evento && (f.ano || anoAtual) === anoAtual) {
    const bf = { ...f }; delete bf.ano;
    const lAno = B.linhas.filter(l => { const e = B.evs[l[1]]; return e.ano === anoAtual && passa(e, bf) && e.inicio.slice(0, 10) <= hoje; });
    const lAnt = B.linhas.filter(l => { const e = B.evs[l[1]]; return e.ano === String(+anoAtual - 1) && passa(e, bf); });
    const ateAnt = lAnt.filter(l => B.evs[l[1]].inicio.slice(5, 10) <= hoje.slice(5, 10)).length;
    if (lAno.length && ateAnt >= 50) {
      const fator = lAnt.length / ateAnt;
      const agendadas = B.linhas.filter(l => { const e = B.evs[l[1]]; return e.ano === anoAtual && passa(e, bf) && e.inicio.slice(0, 10) > hoje; }).length;
      proj = { ano: anoAtual, ate_hoje: lAno.length, ano_anterior_total: lAnt.length, ano_anterior_ate_hoje: ateAnt,
        projecao: Math.max(Math.round(lAno.length * fator), lAno.length + agendadas), ja_inscritos_em_futuras: agendadas };
    }
  }
  const est = new Map(), mail = { aceita: 0, recusa: 0, sem: 0 }, faixas = { "1 atividade": 0, "2 a 4": 0, "5 a 9": 0, "10 ou mais": 0 };
  for (const e of emails) { const p = B.pessoas[e] || {}; const s = p.estagio || "Sem atividade"; est.set(s, (est.get(s) || 0) + 1);
    mail[p.mailing === "aceita" ? "aceita" : p.mailing === "recusa" ? "recusa" : "sem"]++;
    const n = p.n_validas || 1; faixas[n === 1 ? "1 atividade" : n <= 4 ? "2 a 4" : n <= 9 ? "5 a 9" : "10 ou mais"]++; }
  const pTurno = porAtrib(passadas, B, "turno", TURNOS), pMod = porAtrib(passadas, B, "modalidade"), pTema = porAtrib(passadas, B, "eixos");
  return {
    filtros: f, hoje, totais: tot, comparacao: comp, serie, serie_por: porMes ? "mês" : "ano",
    por_tema: pTema, por_tipo: porAtrib(passadas, B, "tipo"), por_modalidade: pMod, por_turno: pTurno, por_dia: porAtrib(passadas, B, "dia", DIAS),
    por_publico: porAtrib(passadas, B, "publico"), por_programa: porAtrib(passadas, B, "programa"), dia_turno, dias: DIAS, turnos: TURNOS,
    publico: { segmento: publico("segmento"), regiao: publico("regiao"), zona: publico("zona", false, 10), faixa_etaria: publico("faixa_etaria", true),
      escolaridade: publico("escolaridade"), vinculo: publico("vinculo") },
    frequencia: Object.entries(faixas).map(([valor, pessoas]) => ({ valor, pessoas })),
    estagios: (FILTROS.estagios_todos || ["Novo(a)", "Ativo(a)", "Esfriando", "Dormente", "Sem atividade"]).filter(k => est.get(k)).map(k => ({ valor: k, pessoas: est.get(k) })),
    mailing: mail,
    funil: [{ etapa: "Inscrições válidas", n: tot.inscricoes }, { etapa: "Em atividades com presença registrada", n: tot.com_registro },
      { etapa: "Compareceram", n: tot.presencas }, { etapa: "Certificados registrados", n: tot.certificados }],
    mais_procuradas: [...realizadas].sort((a, b) => b.inscricoes - a.inscricoes).slice(0, 8),
    maior_presenca: realizadas.filter(a => a.presenca_pct != null && a.inscricoes >= 30).sort((a, b) => b.presenca_pct - a.presenca_pct).slice(0, 8),
    proximas, projecao: proj, destaques: destaquesDe(tot, comp, pTurno, pMod, pTema, proj),
  };
}
async function painelOpcoes() {
  const B = await base(); const evs = B.lista.filter(e => !e.cancelado); const conta = new Map();
  for (const l of B.linhas) conta.set(l[1], (conta.get(l[1]) || 0) + 1);
  const uniq = a => [...new Set(a.filter(Boolean))].sort((x, y) => x.localeCompare(y));
  return { anos: uniq(evs.map(e => e.ano)).reverse(), tipos: uniq(evs.map(e => e.tipo)), eixos: uniq(evs.flatMap(e => e.eixos)),
    modalidades: uniq(evs.map(e => e.modalidade)), turnos: TURNOS, dias: DIAS, publicos: uniq(evs.map(e => e.publico)), programas: uniq(evs.map(e => e.programa)),
    eventos: [...evs].sort((a, b) => b.inicio.localeCompare(a.inicio)).map(e => ({ id: e.id, nome: e.nome, inicio: e.inicio.slice(0, 10), ano: e.ano, inscricoes: conta.get(e.id) || 0 })) };
}

// ---- atividades, presença e ficha (lidas ao vivo das tabelas part_*)
let EVS = null, EVS_EM = 0;
async function eventos() {
  if (EVS && Date.now() - EVS_EM < 60e3) return EVS;
  const [evs, encs] = await Promise.all([todas(() => SBc().from("part_eventos").select("*").order("inicio", { ascending: false })),
    todas(() => SBc().from("part_encontros").select("evento_id").order("id"))]);
  const n = {}; encs.forEach(e => n[e.evento_id] = (n[e.evento_id] || 0) + 1);
  EVS = evs.map(e => ({ ...e, inicio: ts(e.inicio), fim: ts(e.fim), eixos: e.temas || [], dia: diaSemana(e.inicio), turno: turno(ts(e.inicio)),
    encontros: n[e.id] || 1, certificados: e.certificados_n, presentes: e.presentes_n, presenca_pct: e.com_registro ? Math.round(1000 * e.presentes_n / e.com_registro) / 10 : null }));
  EVS_EM = Date.now(); return EVS;
}
async function atividades(q) {
  const termos = semAc(q.q || "").split(/\s+/).filter(Boolean), hoje = hojeBR();
  return (await eventos()).filter(d => (!q.tipo || d.tipo === q.tipo) && (!q.ano || d.inicio.startsWith(q.ano)) && termos.every(t => semAc(d.nome).includes(t))
    && (!q.dia || d.dia === q.dia) && (!q.turno || d.turno === q.turno)
    && !(q.quando === "realizadas" && (d.inicio.slice(0, 10) > hoje || d.cancelado)) && !(q.quando === "proximas" && d.inicio.slice(0, 10) <= hoje)
    && (!q.eixo || d.eixos.includes(q.eixo)) && (!q.modalidade || d.modalidade === q.modalidade)
    && (!q.publico || (d.publico || "") === (q.publico === "(sem marcação)" ? "" : q.publico))
    && (!q.programa || (d.programa || "") === (q.programa === "(sem marcação)" ? "" : q.programa))
    && !(q.quando === "realizadas" && !d.validas));
}
const freqMin = ev => ev && ev.freq_minima != null && ev.freq_minima !== "" ? Number(ev.freq_minima) : Number(FILTROS.freq_minima || 75);
function encontrosDe(ev, encs) {
  const l = encs.filter(e => e.evento_id === ev.id).sort((a, b) => (a.data + a.id).localeCompare(b.data + b.id));
  return l.length ? l : [{ id: "u-" + ev.id, evento_id: ev.id, data: ev.inicio.slice(0, 10), titulo: "Encontro único", virtual: true }];
}
function situacao(ins, ev, encs, reg) {
  const hj = hojeBR(); const linha = []; let realizados = 0, presentes = 0;
  for (const enc of encs) {
    const r = reg[enc.id + "|" + ins.email]; let p;
    if (r) p = { presente: !!r.presente, origem: r.origem || "manual" };
    else if (ins.checkin_sympla && (encs.length === 1 || ts(ins.checkin_sympla_em).slice(0, 10) === enc.data)) p = { presente: true, origem: "sympla" };
    else p = { presente: false, origem: null };
    const ja = !!enc.data && enc.data <= hj; if (ja) { realizados++; if (p.presente) presentes++; }
    linha.push({ encontro_id: enc.id, data: enc.data, titulo: enc.titulo, realizado: ja, ...p });
  }
  const freq = realizados ? Math.round(100 * presentes / realizados) : null, concluida = realizados === encs.length && realizados > 0;
  const valida = ins.valida !== false && STATUS_VALIDOS.has(ins.status || "") || ins.valida === true;
  return { encontros: linha, realizados, presentes, total_encontros: encs.length, frequencia: freq, concluida, valida,
    apta_certificado: !!(concluida && valida && freq != null && freq >= freqMin(ev)) };
}
function previsaoDe(validos, pf, insc) {
  if (!validos.length) return null;
  const temDado = insc.some(i => i.checkin_sympla), veio = new Set(insc.filter(i => i.checkin_sympla).map(i => i.email));
  let esp = 0, estreantes = 0; const comp = new Map(), seg = new Map();
  for (const em of validos) { const r = pf[em]; const n = (r ? r.n_com_dado || 0 : 0) - (temDado ? 1 : 0), p = (r ? r.n_presencas || 0 : 0) - (veio.has(em) ? 1 : 0);
    if (n <= 0) { estreantes++; esp += TAXA_ESTREANTE; } else esp += (p + 2 * TAXA_ESTREANTE) / (n + 2);
    if (r) { comp.set(r.comportamento, (comp.get(r.comportamento) || 0) + 1); seg.set(r.segmento, (seg.get(r.segmento) || 0) + 1); } }
  const ord = m => [...m].sort((a, b) => b[1] - a[1]);
  return { esperados: Math.round(esp), pct: Math.round(100 * esp / validos.length), sem_historico: estreantes, vieram: temDado ? veio.size : null, comportamento: ord(comp), segmento: ord(seg) };
}
async function pessoasPor(emails, cols) {
  const out = {};
  await emPartes([...new Set(emails)], 150, async lote => { const d = erroDe(await SBc().from("part_pessoas").select(cols).in("email", lote)); d.forEach(p => out[p.email] = p); return []; });
  return out;
}
async function atividade(id) {
  const ev0 = erroDe(await SBc().from("part_eventos").select("*").eq("id", id).maybeSingle());
  if (!ev0) return { erro: "atividade não encontrada" };
  const ev = { ...ev0, inicio: ts(ev0.inicio), fim: ts(ev0.fim), eixos: ev0.temas || [] };
  const [encs0, reg0, insc, certs] = await Promise.all([todas(() => SBc().from("part_encontros").select("*").eq("evento_id", id).order("data")),
    todas(() => SBc().from("part_presencas").select("*").eq("evento_id", id).order("encontro_id")),
    todas(() => SBc().from("part_inscricoes").select("*").eq("evento_id", id).order("id")),
    todas(() => SBc().from("part_certificados").select("email").eq("evento_id", id).order("email"))]);
  const encs = encontrosDe(ev, encs0.map(e => ({ ...e, data: String(e.data).slice(0, 10) })));
  const reg = {}; reg0.forEach(r => reg[r.encontro_id + "|" + r.email] = r);
  const pf = await pessoasPor(insc.map(i => i.email), "email,nome,comportamento,taxa,n_validas,n_com_dado,n_presencas,segmento");
  const cset = new Set(certs.map(c => c.email));
  const part = insc.map(i => ({ email: i.email, nome: (pf[i.email] || {}).nome || i.nome, status_pedido: i.status || "", ...situacao(i, ev, encs, reg),
    certificado: cset.has(i.email), comportamento: (pf[i.email] || {}).comportamento || null, taxa_historica: (pf[i.email] || {}).taxa, n_atividades: (pf[i.email] || {}).n_validas }))
    .sort((a, b) => semAc(a.nome || a.email).localeCompare(semAc(b.nome || b.email)));
  const validos = part.filter(p => p.valida);
  const pub = (FILTROS.publicos_segmentos || []).find(p => p.nome === ev.publico);
  let alcance = null;
  if (pub && (pub.segmentos || []).length && validos.length) { const n = validos.filter(p => pub.segmentos.includes((pf[p.email] || {}).segmento)).length;
    alcance = { publico: pub.nome, do_publico: n, total: validos.length, pct: Math.round(100 * n / validos.length) }; }
  return { evento: ev, encontros: encs, participantes: part, previsao: previsaoDe(validos.map(p => p.email), pf, insc), alcance,
    resumo: { inscritos: part.length, validos: validos.length, aptos: validos.filter(p => p.apta_certificado).length, certificados: cset.size, freq_minima: freqMin(ev) } };
}
async function ficha(email) {
  const p = erroDe(await SBc().from("part_pessoas").select("*").eq("email", email).maybeSingle());
  if (!p) return { erro: "pessoa não encontrada" };
  const emails = [p.email, ...(p.outros_emails || [])];
  const [insc, certs, notas, pend] = await Promise.all([todas(() => SBc().from("part_inscricoes").select("*").in("email", emails).order("id")),
    todas(() => SBc().from("part_certificados").select("evento_id,emitido_em").in("email", emails).order("evento_id")),
    SBc().from("part_notas").select("*").eq("email", p.email).order("criado_em", { ascending: false }),
    SBc().from("part_edicoes").select("id,corpo,por,criado_em").eq("rota", "/api/notas").is("aplicado_em", null)]);
  const evIds = [...new Set(insc.map(i => i.evento_id))];
  const [evs, encs, reg] = evIds.length ? await Promise.all([emPartes(evIds, 150, l => SBc().from("part_eventos").select("*").in("id", l).then(erroDe)),
    emPartes(evIds, 150, l => SBc().from("part_encontros").select("*").in("evento_id", l).then(erroDe)),
    emPartes(evIds, 100, l => SBc().from("part_presencas").select("*").in("evento_id", l).in("email", emails).then(erroDe))]) : [[], [], []];
  const E = Object.fromEntries(evs.map(e => [e.id, { ...e, inicio: ts(e.inicio), fim: ts(e.fim), eixos: e.temas || [] }]));
  const ENC = encs.map(e => ({ ...e, data: String(e.data).slice(0, 10) }));
  const R = {}; reg.forEach(r => R[r.encontro_id + "|" + r.email] = r);
  const C = {}; certs.forEach(c => C[c.evento_id] = c.emitido_em);
  const ativ = insc.map(i => { const ev = E[i.evento_id] || { id: i.evento_id, nome: "Atividade " + i.evento_id, inicio: "", eixos: [] };
    const s = situacao(i, ev, encontrosDe(ev, ENC), R);
    return { imagem: ev.imagem, publico: ev.publico, programa: ev.programa, turno: turno(ev.inicio), certificado: ev.id in C, certificado_em: C[ev.id],
      evento_id: ev.id, evento: ev.nome, tipo: ev.tipo, inicio: ev.inicio, modalidade: ev.modalidade, local: ev.local, fim: ev.fim, url: ev.url,
      cancelado: ev.cancelado, origem: ev.origem, inscricao_id: i.id, ingresso: i.ingresso, status_pedido: i.status, inscrito_em: ts(i.inscrito_em), eixos: ev.eixos, ...s }; });
  const val = ativ.filter(a => a.valida), concl = val.filter(a => a.concluida);
  const inis = ativ.map(a => a.inicio).filter(Boolean).sort();
  return { pessoa: { email: p.email, nome: p.nome, telefone: p.telefone }, comportamento: p, perfil: { eixos: p.eixos || {}, declarados: {} },
    consolidado: null, duplicados: [], outros_emails: (p.outros_emails || []).map(e => ({ email: e })),
    resumo: { inscricoes: ativ.length, validas: val.length, concluidas: concl.length, aptas_certificado: concl.filter(a => a.apta_certificado).length,
      certificados: ativ.filter(a => a.certificado).length, primeira: inis[0] || null, ultima: inis[inis.length - 1] || null },
    atividades: ativ, notas: (notas.data || []).map(n => ({ ...n, criado_em: ts(n.criado_em) })),
    notas_pendentes: (pend.data || []).filter(x => (x.corpo || {}).email === p.email).map(x => ({ texto: x.corpo.texto, autor: x.corpo.autor })) };
}

// ---- mudanças: presença vai direto; o resto entra na fila do Mac
async function presenca(c, origem = "manual") {
  const evento_id = c.evento_id || (await SBc().from("part_encontros").select("evento_id").eq("id", c.encontro_id).maybeSingle()).data?.evento_id
    || (String(c.encontro_id).startsWith("u-") ? String(c.encontro_id).slice(2) : null);
  const r = await SBc().from("part_presencas").upsert({ encontro_id: c.encontro_id, evento_id, email: c.email, presente: c.presente !== false && c.presente != null,
    origem, registrado_por: EU.email || autor(), registrado_em: new Date().toISOString() }, { onConflict: "encontro_id,email" });
  if (r.error) throw new Error(r.error.message);
  return { ok: true };
}
async function presencaLista(c) {
  const emails = [...new Set((String(c.texto || "").match(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g) || []).map(e => e.toLowerCase()))].sort();
  const insc = new Set((await todas(() => SBc().from("part_inscricoes").select("email").eq("evento_id", c.evento_id).order("id"))).map(i => i.email.toLowerCase()));
  const ok = emails.filter(e => insc.has(e)), fora = emails.filter(e => !insc.has(e));
  if (ok.length) { const r = await SBc().from("part_presencas").upsert(ok.map(email => ({ encontro_id: c.encontro_id, evento_id: c.evento_id, email, presente: true, origem: "lista",
    registrado_por: EU.email || autor(), registrado_em: new Date().toISOString() })), { onConflict: "encontro_id,email" }); if (r.error) throw new Error(r.error.message); }
  return { ok: true, marcados: ok.length, nao_inscritos: fora };
}
function aguardando(texto) {
  let el = document.getElementById("filaAviso");
  if (!el) { el = document.createElement("div"); el.id = "filaAviso"; el.className = "fila-aviso"; document.body.appendChild(el); }
  el.innerHTML = texto; el.hidden = !texto;
}
async function naFila(rota, corpo, opc) {
  opc = opc || {};
  const ins = await SBc().from("part_edicoes").insert({ rota, corpo: { ...corpo, autor: autor() } }).select("id").single();
  if (ins.error) throw new Error(ins.error.message);
  aguardando(opc.texto || `<b>Enviado ao computador da Escola.</b> Aplicando a mudança…`);
  const fim = Date.now() + (opc.prazo || 90e3);
  try {
    while (Date.now() < fim) {
      await new Promise(r => setTimeout(r, 2500));
      const r = (await SBc().from("part_edicoes").select("aplicado_em,resultado,erro").eq("id", ins.data.id).single()).data;
      if (r && r.aplicado_em) { EVS = null; BASE = null; if (r.erro) return { ok: false, erro: r.erro, ...(r.resultado || {}) }; return { ok: true, ...(r.resultado || {}) }; }
    }
    return { ok: true, pendente: true, marcados: 0, nao_inscritos: [], nao_entendidas: [] };
  } finally {
    aguardando("");
    if (Date.now() >= fim) alert("A mudança ficou na fila: o computador da Escola ainda não respondeu (pode estar desligado). Ela entra assim que ele voltar a publicar; confira na aba Sincronização.");
  }
}

// ---- a mesma assinatura do servidor local: api(rota, corpo)
async function api(rota, corpo) {
  const [cam, qs] = rota.split("?"); const q = Object.fromEntries(new URLSearchParams(qs || ""));
  try {
    if (!corpo) {
      if (cam === "/api/filtros") { await carregaFiltros(); return FILTROS; }
      if (cam === "/api/painel/opcoes") return await painelOpcoes();
      if (cam === "/api/painel") return await painelDados(q);
      if (cam === "/api/pessoas") { const pg = +q.pagina || 1; delete q.pagina; return erroDe(await SBc().rpc("part_lista", { f: q, pagina: pg, por_pagina: 50 })); }
      if (cam === "/api/pessoas/resumo") { delete q.pagina; return erroDe(await SBc().rpc("part_lista_resumo", { f: q })); }
      if (cam === "/api/grupos") { const por = q.por; delete q.por; return erroDe(await SBc().rpc("part_grupos", { f: q, por })); }
      if (cam === "/api/atividades") return await atividades(q);
      if (cam === "/api/atividade") return await atividade(q.id);
      if (cam === "/api/ficha") return await ficha(q.email);
      if (cam === "/api/limpeza") return await naFila("/api/limpeza/ler", { pagina: +q.pagina || 1 }, { texto: "Buscando os dados da limpeza na máquina da Escola…" });
      if (cam === "/api/importacoes") return ((await naFila("/api/importacoes/ler", {}, { texto: "Buscando as últimas importações…" })).itens) || [];
      return { erro: "rota não encontrada" };
    }
    if (cam === "/api/presenca") return await presenca(corpo);
    if (cam === "/api/presenca/lista") return await presencaLista(corpo);
    if (cam === "/api/listas/salvar") { const r = await SBc().from("part_listas").insert({ nome: corpo.nome, filtros: corpo.filtros || {}, criado_por: EU.email }); if (r.error) throw new Error(r.error.message); return { ok: true }; }
    if (cam === "/api/listas/apagar") { const r = await SBc().from("part_listas").delete().eq("id", corpo.id); if (r.error) throw new Error(r.error.message); return { ok: true }; }
    return await naFila(cam, corpo);
  } catch (e) {
    console.error(rota, e);
    if (corpo) { alert("Não consegui: " + (e.message || e)); return { ok: false, erro: e.message, marcados: 0, nao_inscritos: [], nao_entendidas: [] }; }
    pagina().insertAdjacentHTML("afterbegin", `<div class="aviso">Não consegui carregar: ${esc(e.message || e)}</div>`);
    throw e;
  }
}
async function exportarCSV(f) {
  const ff = { ...f }; if (!ff.todos && !ff.mailing) ff.mailing = "pode"; delete ff.todos;
  aguardando("Preparando o CSV…");
  try {
    const linhas = [];
    for (let pg = 1; ; pg++) { const r = erroDe(await SBc().rpc("part_lista", { f: { ...ff, ordem: "nome" }, pagina: pg, por_pagina: 2000 })); linhas.push(...r.itens); if (r.itens.length < 2000) break; }
    const cel = v => { const s = Array.isArray(v) ? v.join(", ") : v && typeof v === "object" ? Object.keys(v).slice(0, 3).join(", ") : String(v ?? ""); return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
    const cols = [["Nome", "nome"], ["E-mail", "email"], ["Telefone", "telefone"], ["Segmento", "segmento"], ["Comportamento", "comportamento"], ["Estágio", "estagio"],
      ["Mailing", p => p.mailing || "sem resposta"], ["Inscrições", "n_validas"], ["Presenças", "n_presencas"], ["% presença", p => p.taxa == null ? "" : String(p.taxa).replace(".", ",")],
      ["Primeira atividade", p => String(p.primeira || "").slice(0, 10)], ["Última atividade", p => String(p.ultima || "").slice(0, 10)], ["Instituição", "instituicao"], ["Cargo", "cargo"],
      ["Cidade", "cidade"], ["Região", "regiao"], ["Atuação", "atuacao"], ["Formação", "formacao"], ["Escolaridade", "escolaridade"], ["Faixa etária", "faixa_etaria"],
      ["Modalidade mais usada", "modalidade"], ["Temas de interesse", "eixos"], ["Multiplicador(a)", "multiplicador"], ["Programas", "programas"], ["UF", "uf"],
      ["Território", "zona"], ["Bairro", "bairro"], ["Tipo de unidade escolar", "unidade"], ["Certificados", "n_certificados"], ["Cadastro", "completude"], ["Outros e-mails da pessoa", "outros_emails"]];
    const txt = "﻿" + [cols.map(c => c[0]).join(";"), ...linhas.map(p => cols.map(([, k]) => cel(typeof k === "function" ? k(p) : p[k])).join(";"))].join("\n");
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([txt], { type: "text/csv;charset=utf-8" })); a.download = "participantes-ep.csv"; a.click();
  } finally { aguardando(""); }
}

// ==================================================================== telas novas do portal
async function telaSincronizacao() {
  const _r = ROTA_N;
  app.innerHTML = `<h1>Sincronização</h1><div class="sub">O computador da Escola é o motor: lê o Sympla, importa planilhas, limpa os dados e publica aqui. Também aplica as mudanças feitas neste portal.</div><div id="sinc"><div class="vazio">Carregando…</div></div>`;
  const [est, pub, fila] = await Promise.all([SBc().from("part_painel").select("dados,atualizado_em").eq("chave", "estado_mac").maybeSingle(),
    SBc().from("part_publicacao").select("valor,atualizado_em").eq("chave", "ultima_publicacao").maybeSingle(),
    SBc().from("part_edicoes").select("id,rota,corpo,por,criado_em,aplicado_em,erro").order("id", { ascending: false }).limit(25)]);
  if (_r !== ROTA_N) return;
  const e = (est.data || {}).dados || null, viu = est.data ? new Date(est.data.atualizado_em) : null;
  const min = viu ? Math.round((Date.now() - viu) / 60e3) : null;
  const ligado = min != null && min <= Math.max(10, 3 * ((e && e.intervalo_nuvem_min) || 2));
  const NOMES = { "/api/notas": "nota", "/api/notas/apagar": "apagar nota", "/api/atividade/criar": "nova atividade", "/api/atividade/marcacoes": "público e programa",
    "/api/atividade/temas": "temas", "/api/atividade/tipo": "tipo da atividade", "/api/atividade/freq": "frequência mínima", "/api/atividade/imagem": "imagem",
    "/api/atividade/certificados": "certificados registrados", "/api/encontros/criar": "encontros por data", "/api/encontros/gerar": "gerar encontros",
    "/api/encontros/apagar": "apagar encontro", "/api/participante/adicionar": "incluir participante", "/api/sincronizar": "sincronizar com o Sympla", "/api/nuvem/sincronizar": "publicar de novo" };
  const quando = s => s ? new Date(s).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : "—";
  document.getElementById("sinc").innerHTML = `
    <div class="nums">
      <div><b>${ligado ? "ligado" : "sem notícias"}</b><span>computador da Escola${viu ? ` · última conversa ${min < 1 ? "agora há pouco" : "há " + min + " min"}` : ""}</span></div>
      <div><b>${e ? mil(e.totais.pessoas) : "—"}</b><span>pessoas na base</span></div><div><b>${e ? mil(e.totais.eventos) : "—"}</b><span>atividades</span></div>
      <div><b>${e ? mil(e.totais.inscricoes) : "—"}</b><span>inscrições</span></div>
    </div>
    ${!ligado ? `<div class="aviso">O computador da Escola não publica há algum tempo. As consultas continuam funcionando com os últimos dados; as mudanças feitas aqui ficam na fila até ele voltar.</div>` : ""}
    <div class="cartao"><div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap"><b>Sympla</b>
      <span class="sub">${e ? esc((e.sympla.rodando ? "sincronizando agora… " : "") + (e.sympla.ultima ? `última: ${e.sympla.ultima} · ${e.sympla.mensagem}` : e.sympla.mensagem || "")) : ""}${e && e.exemplo ? " · <b>usando dados de exemplo</b>" : ""}</span>
      <button class="sec peq" id="sSympla" style="margin-left:auto">Sincronizar com o Sympla agora</button><button class="sec peq" id="sPub">Publicar de novo</button></div>
      <div class="sub" style="margin-top:6px">O Mac lê o Sympla a cada ${e ? e.intervalo_sympla_min : 60} min e publica aqui a cada ${e ? String(e.intervalo_nuvem_min).replace(".", ",") : 2} min; a fila de mudanças é conferida a cada 20 s. Última publicação: ${esc((pub.data || {}).valor || "—")}.</div></div>
    <h2>Fila de mudanças feitas no portal</h2>
    <div class="cartao" style="padding:0;overflow:auto">${(fila.data || []).length ? `<table><thead><tr><th>Pedido</th><th>Quem</th><th>Quando</th><th>Situação</th></tr></thead><tbody>${fila.data.map(x => `<tr>
      <td>${esc(NOMES[x.rota] || x.rota)}${x.corpo && (x.corpo.nome || x.corpo.tipo) ? ` · <span class="sub">${esc(x.corpo.nome || x.corpo.tipo)}</span>` : ""}</td><td>${esc(x.por || "")}</td><td>${quando(x.criado_em)}</td>
      <td>${x.erro ? `<span class="tag nao" title="${esc(x.erro)}">não aplicada: ${esc(x.erro.slice(0, 60))}</span>` : x.aplicado_em ? `<span class="tag ok">aplicada ${quando(x.aplicado_em)}</span>` : `<span class="tag and">esperando o computador da Escola</span>`}</td></tr>`).join("")}</tbody></table>` : `<div class="vazio">Nenhuma mudança feita pelo portal ainda.</div>`}</div>
    ${e && (e.historico || []).length ? `<h2>Últimas leituras do Sympla</h2><div class="cartao" style="padding:0;overflow:auto"><table><thead><tr><th>Início</th><th>Atividades</th><th>Inscrições</th><th>Erro</th></tr></thead><tbody>${e.historico.map(h => `<tr><td>${esc(h.inicio)}</td><td>${h.eventos ?? ""}</td><td>${h.inscricoes ?? ""}</td><td>${esc((h.erro || "").slice(0, 80))}</td></tr>`).join("")}</tbody></table></div>` : ""}`;
  document.getElementById("sSympla").onclick = async () => { const r = await api("/api/sincronizar", {}); if (r.ok) alert("Pedido enviado: o computador da Escola começou a ler o Sympla. Os números chegam aqui em alguns minutos."); telaSincronizacao(); };
  document.getElementById("sPub").onclick = async () => { await api("/api/nuvem/sincronizar", {}); telaSincronizacao(); };
}
// ---- Limpeza e Importar (22/11/2026): as mesmas telas do localhost:3100, agora servidas pelo motor na máquina da Oracle.
// Leitura e mudanças passam pela fila part_edicoes; as planilhas sobem para o balde privado "importacoes" do Supabase,
// o motor importa e apaga o arquivo em seguida.
let paginaLimpeza = 1;
async function telaLimpeza() {
  const _r = ROTA_N;
  app.innerHTML = `<h1>Limpeza dos dados</h1><div class="vazio">Carregando…</div>`;
  const L = await api("/api/limpeza?pagina=" + paginaLimpeza), R = L.resumo || {};
  if (_r !== ROTA_N) return;
  if (!L.ok && L.erro) { app.innerHTML = `<h1>Limpeza dos dados</h1><div class="aviso">Não consegui buscar os dados: ${esc(L.erro)}</div>`; return; }
  if (L.pendente) { app.innerHTML = `<h1>Limpeza dos dados</h1><div class="aviso">A máquina da Escola não respondeu a tempo. Tente de novo em instantes.</div>`; return; }
  const fila = L.fila || [], unioes = L.unioes || [], falt = L.faltando || {}, paginas = Math.max(1, Math.ceil((L.fila_total || 0) / 30));
  app.innerHTML = `
    <h1>Limpeza dos dados</h1>
    <div class="sub">A cada importação o sistema padroniza nomes, cidades e instituições e une cadastros repetidos. As respostas originais continuam guardadas em cada inscrição; aqui só muda a versão usada para listar, ordenar e agrupar.</div>
    <div class="nums">
      <div><b>${mil(R.nomes_corrigidos)}</b><span>nomes arrumados (caixa, espaços, nome completo)</span></div>
      <div><b>${mil(R.cidades_corrigidas)}</b><span>cidades padronizadas</span></div>
      <div><b>${mil(R.instituicoes_grafias)} → ${mil(R.instituicoes_grupos)}</b><span>grafias de instituição reunidas</span></div>
      <div><b>${mil(L.n_unioes)}</b><span>cadastros repetidos unidos (${mil(L.n_automaticas)} automáticos)</span></div>
      <div><b>${mil(L.fila_total)}</b><span>possíveis duplicatas para revisar</span></div>
    </div>
    <div class="legenda">Entre quem tem inscrição válida, ainda falta: instituição em ${mil(falt.instituicao)} pessoas · cidade em ${mil(falt.cidade)} · CEP/território em ${mil(falt.territorio)}.${(L.completude || []).length ? ` Cadastro: ${L.completude.map(x => `${esc(x.valor)} ${mil(x.pessoas)}`).join(" · ")}.` : ""}
      <button class="link" id="refaz">refazer a limpeza agora</button> · <button class="link" id="imagens">buscar imagens de divulgação no Sympla</button></div>
    <h2>Possíveis duplicatas para revisar</h2>
    <div class="sub" style="font-size:13px">O sistema só une sozinho quando tem certeza (mesmo nome completo e mesma data de nascimento, ou mesmo nome e registro funcional). Os casos abaixo dependem de alguém olhar.</div>
    ${fila.map((g, i) => `<div class="cartao" style="margin-top:10px"><div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap"><span class="tag ${g.forca === 0 ? "ok" : g.forca === 2 ? "cinza" : "and"}">${esc(g.motivo)}</span>
        <span style="margin-left:auto"></span><button class="sec peq" data-une="${i}">São a mesma pessoa: unir</button><button class="sec peq" data-naoune="${i}">São pessoas diferentes</button></div>
      <div style="overflow:auto"><table style="margin-top:6px"><tbody>${g.pessoas.map((x, j) => `<tr><td style="width:26px"><input type="radio" name="pr${i}" value="${esc(x.email)}" ${j === 0 ? "checked" : ""} title="ficha que permanece"></td><td><a href="#/pessoa/${encodeURIComponent(x.email)}"><b>${esc(x.nome)}</b></a><br><small class="sub">${esc(x.email)}</small></td>
        <td>${x.nascimento ? "nasc. " + dt(x.nascimento) : `<span class="sub">sem data de nascimento</span>`}</td><td>${esc(x.cidade || "—")}</td><td>${esc(x.instituicao || "—")}</td><td class="num">${x.n_validas} inscr.</td><td>${dt(x.ultima)}</td></tr>`).join("")}</tbody></table></div></div>`).join("") || `<div class="vazio">Nada para revisar.</div>`}
    ${paginas > 1 ? `<div class="paginas">página ${L.pagina} de ${paginas} <button class="sec peq" id="lant" ${L.pagina <= 1 ? "disabled" : ""}>← anterior</button><button class="sec peq" id="lprox" ${L.pagina >= paginas ? "disabled" : ""}>próxima →</button></div>` : ""}
    <h2>Uniões feitas <span class="sub" style="font-weight:400;font-size:13px">· as ${unioes.length} mais recentes</span></h2>
    <div class="cartao" style="padding:0;overflow:auto;max-height:420px"><table><thead><tr><th>Ficha que ficou</th><th>E-mail unido a ela</th><th>Como</th><th>Quando</th><th></th></tr></thead><tbody>
      ${unioes.map(u => `<tr><td><a href="#/pessoa/${encodeURIComponent(u.email_principal)}"><b>${esc(u.nome || u.email_principal)}</b></a><br><small class="sub">${esc(u.email_principal)}</small></td><td>${esc(u.email_alias)}</td><td>${esc(u.unido_por || "equipe")}</td><td>${dt(u.unido_em)}</td><td><button class="link" data-separa="${esc(u.email_alias)}">desfazer</button></td></tr>`).join("") || `<tr><td colspan="5" class="vazio">Nenhuma união ainda.</td></tr>`}</tbody></table></div>`;
  const espera = (b, t) => { b.disabled = true; b.textContent = t; };
  document.getElementById("refaz").onclick = async ev => { espera(ev.target, "refazendo… (pode levar alguns minutos)"); await naFila("/api/limpeza/refazer", {}, { texto: "Refazendo a limpeza na máquina da Escola…", prazo: 600e3 }); await carregaFiltros(); telaLimpeza(); };
  document.getElementById("imagens").onclick = async ev => { espera(ev.target, "buscando… (pode levar um minuto)"); const r = await naFila("/api/imagens/buscar", { limite: 60 }, { prazo: 300e3 }); alert(`Tentei ${r.tentadas || 0} atividades e achei imagem em ${r.encontradas || 0}.\nCom imagem agora: ${r.com_imagem || 0}. Ainda por tentar: ${r.faltam_tentar || 0}.`); telaLimpeza(); };
  app.querySelectorAll("[data-une]").forEach(b => b.onclick = async () => { const g = fila[b.dataset.une], principal = document.querySelector(`[name=pr${b.dataset.une}]:checked`).value;
    if (!confirm(`Unir ${g.pessoas.length} cadastros na ficha de ${principal}?`)) return; espera(b, "unindo…");
    for (const x of g.pessoas) if (x.email !== principal) await api("/api/pessoas/unir", { alias: x.email, principal }); telaLimpeza(); });
  app.querySelectorAll("[data-naoune]").forEach(b => b.onclick = async () => { espera(b, "registrando…"); await api("/api/pessoas/nao-unir", { emails: fila[b.dataset.naoune].pessoas.map(x => x.email) }); telaLimpeza(); });
  app.querySelectorAll("[data-separa]").forEach(b => b.onclick = async () => { if (!confirm(`Desfazer a união de ${b.dataset.separa}? As inscrições feitas com esse e-mail voltam a ser um cadastro separado e o sistema não tentará uni-los de novo.`)) return; espera(b, "desfazendo…"); const r = await api("/api/pessoas/separar", { alias: b.dataset.separa }); if (!r.ok) alert(r.erro); telaLimpeza(); });
  const a = document.getElementById("lant"), pr = document.getElementById("lprox");
  if (a) a.onclick = () => { paginaLimpeza--; telaLimpeza(); }; if (pr) pr.onclick = () => { paginaLimpeza++; telaLimpeza(); };
}
async function telaImportar() {
  app.innerHTML = `
    <h1>Importar</h1><div class="sub">Traga novas inscrições e novos cadastros. Depois de cada importação os perfis e categorias são recalculados pela máquina da Escola (pode levar alguns minutos). O arquivo é apagado do servidor assim que a importação termina.</div>
    <div class="grade2" style="grid-template-columns:repeat(auto-fit,minmax(280px,1fr));margin-top:16px">
      <div class="cartao"><h2 style="margin-top:0">Planilha de participantes do Sympla</h2>
        <p class="sub" style="font-size:13px">No painel do Sympla: evento → Participantes → <b>Exportar Participantes</b>. Envie o arquivo .xlsx como veio (ou um .zip com vários). Se a atividade já existe, a planilha atualiza as inscrições, o check-in e as respostas do formulário; se for nova, a atividade é criada com data, horário, local e modalidade.</p>
        <input type="file" id="arqSympla" accept=".xlsx,.zip" multiple> <button id="envSympla">Importar</button><div id="resSympla" style="margin-top:10px"></div></div>
      <div class="cartao"><h2 style="margin-top:0">Respostas do formulário de mailing</h2>
        <p class="sub" style="font-size:13px">No Google Forms “Inclusão no Mailing da Escola do Parlamento”: Respostas → ⋮ → <b>Fazer download das respostas (.csv)</b>, ou baixe a planilha de respostas em .xlsx. A planilha precisa ter a coluna de e-mail.</p>
        <input type="file" id="arqMailing" accept=".csv,.xlsx,.zip"> <button id="envMailing">Importar</button><div id="resMailing" style="margin-top:10px"></div></div>
    </div>
    <h2>Últimas planilhas do Sympla importadas</h2><div id="hist" class="cartao" style="padding:0;overflow:auto"><div class="vazio">Carregando…</div></div>`;
  const envia = async (tipo, arq) => {
    if (arq.size > 60 * 1024 * 1024) return { ok: false, mensagem: "arquivo grande demais (máx. 60 MB)" };
    const caminho = `${tipo}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${arq.name.replace(/[^\w.\-]+/g, "_")}`;
    aguardando(`<b>Enviando ${esc(arq.name)}…</b>`);
    const up = await SBc().storage.from("importacoes").upload(caminho, arq, { upsert: false });
    if (up.error) { aguardando(""); return { ok: false, mensagem: "não consegui enviar o arquivo: " + up.error.message }; }
    return await naFila("/api/importar/arquivo", { tipo, caminho, nome: arq.name }, { texto: `<b>Importando ${esc(arq.name)}</b> na máquina da Escola e recalculando os perfis… (pode levar alguns minutos; pode continuar usando o portal em outra aba)`, prazo: 900e3 });
  };
  const erroTxt = r => r.pendente ? "a importação ainda está rodando na máquina da Escola; confira o resultado em alguns minutos." : (r.mensagem || r.erro || "erro desconhecido");
  document.getElementById("envSympla").onclick = async () => {
    const arqs = [...document.getElementById("arqSympla").files], out = document.getElementById("resSympla"); if (!arqs.length) return;
    let html = "";
    for (const a of arqs) { const r = await envia("sympla", a);
      html += r.ok && r.itens ? r.itens.map(i => i.erro ? `<div class="aviso">${esc(i.arquivo)}: ${esc(i.erro)}</div>` : i.pulado ? `<div class="sub">${esc(i.arquivo)}: já estava importada, sem mudanças.</div>` : `<div><span class="tag ok">importada</span> <b>${esc(i.atividade || i.arquivo)}</b> — ${i.inscricoes} inscrições · ${dt(i.inicio)} ${esc((i.inicio || "").slice(11, 16))} · ${esc(i.modalidade || "modalidade não identificada")} <a href="#/atividade/${encodeURIComponent(i.evento_id)}">abrir</a></div>`).join("") : `<div class="aviso">${esc(a.name)}: ${esc(erroTxt(r))}</div>`;
      out.innerHTML = html; }
    await carregaFiltros(); historico_();
  };
  document.getElementById("envMailing").onclick = async () => {
    const a = document.getElementById("arqMailing").files[0], out = document.getElementById("resMailing"); if (!a) return;
    const r = await envia("mailing", a);
    out.innerHTML = r.ok && r.itens ? r.itens.map(i => `<div><span class="tag ok">importado</span> ${i.respostas} respostas · <b>${i.novos}</b> cadastros novos (${i.ja_participantes} já eram participantes, ${i.so_mailing} só no mailing) · ${i.atualizados} atualizados${i.sem_email ? ` · ${i.sem_email} sem e-mail válido` : ""}</div>`).join("") : `<div class="aviso">${esc(erroTxt(r))}</div>`;
    await carregaFiltros();
  };
  const historico_ = async () => { const l = await api("/api/importacoes");
    document.getElementById("hist").innerHTML = l.length ? `<table><thead><tr><th>Arquivo</th><th>Inscrições</th><th>Quando</th><th></th></tr></thead><tbody>${l.map(i => `<tr><td>${esc(i.arquivo)}</td><td>${i.linhas}</td><td>${esc(i.importado_em)}</td><td>${i.erro ? `<span class="tag nao">${esc(i.erro)}</span>` : i.evento_id ? `<a href="#/atividade/${encodeURIComponent(i.evento_id)}">abrir atividade</a>` : ""}</td></tr>`).join("")}</tbody></table>` : `<div class="vazio">Nenhuma planilha importada ainda.</div>`; };
  historico_();
}

// ==================================================================== aparência (as classes das telas do Mac, nas tintas do portal)
document.head.insertAdjacentHTML("beforeend", `<style>
main.mac { max-width:1400px; }
.mac .mini { float:left; width:64px; height:44px; border-radius:6px; background:#e9ecf3 center/cover no-repeat; margin:0 10px 4px 0; }
/* título longo fica ao lado da miniatura, sem cair para baixo dela (20/11/2026) */
.mac td:has(> .mini) { position:relative; padding-left:86px; height:64px; }
.mac td > .mini { position:absolute; left:12px; top:10px; float:none; margin:0; }
.mac h3 { font-size:13.5px; margin:0 0 8px; color:var(--azul); }
.mac .filtros { display:flex; flex-wrap:wrap; gap:10px; margin:16px 0; align-items:center; }
.mac input[type=search] { flex:1; min-width:240px; } .mac textarea { font:inherit; padding:8px 10px; border:1px solid var(--linha); border-radius:8px; background:#fff; color:inherit; }
.mac th { text-align:left; font-size:12px; text-transform:uppercase; letter-spacing:.04em; color:var(--suave); font-weight:600; padding:10px 12px; border-bottom:1px solid var(--linha); }
.mac td { vertical-align:top; } .mac table { background:#FFFDF8; }
.mac a.tag, .mac .cat { text-decoration:none; cursor:pointer; } .mac a.tag:hover { outline:1.5px solid var(--azul); }
.mac .cat { color:inherit; } .mac .cat:hover { color:var(--azul); text-decoration:underline; }
.mac .paginas { display:flex; gap:8px; align-items:center; justify-content:flex-end; margin-top:12px; color:var(--suave); flex-wrap:wrap; }
.mac .nums { display:grid; grid-template-columns:repeat(auto-fit,minmax(150px,1fr)); gap:10px; margin:16px 0; }
.mac .nums > div { background:#FFFDF8; border:1px solid var(--linha); border-top:3px solid var(--coral); border-radius:8px; padding:10px 14px; min-width:0; }
.mac .nums > div:nth-child(3n+2) { border-top-color:var(--azul); } .mac .nums > div:nth-child(3n) { border-top-color:#F7BE28; }
.mac .nums b { display:block; font-family:'Bricolage Grotesque',sans-serif; font-size:24px; line-height:1.25; color:var(--azul); } .mac .nums span { font-size:12px; color:var(--suave); display:block; }
.mac .nums em { font-style:normal; font-size:12px; display:block; margin-top:2px; } .mac .nums em.sobe { color:var(--verde); } .mac .nums em.desce { color:var(--verm); }
.mac .grade2 { display:grid; grid-template-columns:minmax(0,1fr) 380px; gap:20px; align-items:start; }
.mac dl.dados { display:grid; grid-template-columns:1fr; gap:2px 0; margin:0; } .mac dl.dados dt { font-size:12px; color:var(--suave); margin-top:8px; } .mac dl.dados dd { margin:0; }
.mac .meta { color:var(--suave); font-size:12.5px; display:flex; flex-wrap:wrap; gap:4px 12px; margin-top:2px; }
.mac .enc { display:flex; flex-wrap:wrap; gap:4px; margin-top:8px; }
.mac .enc span { font-size:11.5px; padding:2px 7px; border-radius:6px; border:1px solid var(--linha); color:var(--suave); background:#fff; }
.mac .enc span.p { background:var(--verde-cl); border-color:#bfe3cb; color:var(--verde); } .mac .enc span.f { background:var(--verm-cl); border-color:#f3c5bf; color:var(--verm); }
.mac details { margin-top:8px; font-size:13px; } .mac details summary { cursor:pointer; color:var(--suave); }
.mac .nota { border-top:1px solid #eef0f4; padding:8px 0; font-size:13.5px; white-space:pre-wrap; } .mac .nota small { color:var(--suave); display:block; }
.mac .presenca td.c { text-align:center; cursor:pointer; user-select:none; font-weight:600; width:44px; }
.mac .presenca td.c.p { background:var(--verde-cl); color:var(--verde); } .mac .presenca td.c.f { color:#c4c9d3; } .mac .presenca td.c.fut { color:#d7dae1; cursor:default; }
.mac .presenca td.c.man::after { content:"•"; font-size:9px; vertical-align:super; margin-left:1px; }
.mac .presenca th.c { text-align:center; font-size:11px; text-transform:none; letter-spacing:0; }
.mac .rolagem { overflow:auto; max-height:70vh; border:1px solid var(--linha); border-radius:10px; } .mac .rolagem thead th { position:sticky; top:0; background:#FFFDF8; }
.modal { position:fixed; inset:0; background:rgba(28,35,64,.35); display:flex; align-items:center; justify-content:center; z-index:20; }
.modal .cartao { width:min(560px,92vw); } .modal textarea { width:100%; min-height:140px; font:inherit; padding:8px 10px; border:1px solid var(--linha); border-radius:8px; }
.mac .aviso { background:var(--ambar-cl); color:#7a4a00; border-radius:8px; padding:8px 12px; font-size:13px; font-weight:400; margin:10px 0; }
.mac .legenda { font-size:12px; color:var(--suave); margin:8px 0; }
.mac .seg { flex-wrap:wrap; } .mac .seg button { padding:6px 11px; font-size:13px; }
.mac .toggles { display:flex; flex-wrap:wrap; gap:10px 18px; margin:12px 0; align-items:center; }
.mac .toggles label { font-size:12px; color:var(--suave); display:flex; flex-direction:column; gap:3px; }
.mac .chips { display:flex; flex-wrap:wrap; gap:6px; margin:8px 0; align-items:center; }
.mac .chip { background:var(--azul-cl); color:var(--azul); border-radius:99px; padding:2px 4px 2px 10px; font-size:12.5px; display:inline-flex; gap:4px; align-items:center; }
.mac .chip button { background:none; border:0; color:inherit; padding:0 6px; font-size:14px; line-height:1; box-shadow:none !important; }
.mac .comlado { display:grid; grid-template-columns:250px minmax(0,1fr); gap:20px; align-items:start; }
.mac .lado { background:#FFFDF8; border:1px solid var(--linha); border-radius:10px; padding:12px 14px; position:sticky; top:80px; max-height:calc(100vh - 100px); overflow:auto; }
.mac .lado h3 { margin:14px 0 6px; text-transform:uppercase; font-family:'IBM Plex Mono',monospace; font-size:11.5px; letter-spacing:.08em; color:var(--coral-t); } .mac .lado h3:first-child { margin-top:0; }
.mac .lado select, .mac .lado input { width:100%; min-width:0; margin-bottom:6px; padding:6px 8px; font-size:13.5px; }
.mac .pessoas td { padding:9px 10px; font-size:13.5px; } .mac .pessoas th { padding:9px 10px; white-space:nowrap; }
.mac .pessoas th.ord { cursor:pointer; } .mac .pessoas th.ord:hover { color:var(--azul); }
.mac .pessoas small { color:var(--suave); display:block; } .mac .pessoas th:first-child { width:21%; } .mac .pessoas th:nth-child(9) { width:17%; }
.mac .num { text-align:right; font-variant-numeric:tabular-nums; white-space:nowrap; }
.mac .graficos { display:grid; grid-template-columns:repeat(auto-fit,minmax(340px,1fr)); gap:16px; margin-top:16px; } .mac .graficos .largo { grid-column:1 / -1; }
.mac .bl { display:grid; grid-template-columns:minmax(90px,42%) minmax(0,1fr) auto; gap:5px 10px; align-items:center; font-size:13px; }
.mac .bl .r { line-height:1.25; } .mac .bl .r.clicavel { cursor:pointer; } .mac .bl .r.clicavel:hover { color:var(--azul); text-decoration:underline; }
.mac .bl .t { height:14px; border-radius:0 4px 4px 0; background:var(--azul); min-width:2px; } .mac .bl .t.taxa { background:var(--coral); }
.mac .bl .v { font-variant-numeric:tabular-nums; white-space:nowrap; } .mac .bl .v small { color:var(--suave); }
.mac .colunas { display:flex; align-items:flex-end; gap:2px; height:170px; padding-top:18px; border-bottom:1px solid var(--linha); }
.mac .colunas .c { flex:1; min-width:0; display:flex; flex-direction:column; justify-content:flex-end; align-items:center; height:100%; }
.mac .colunas .c i { display:block; width:72%; max-width:46px; background:var(--azul); border-radius:4px 4px 0 0; min-height:2px; } .mac .colunas.taxa .c i { background:var(--coral); }
.mac .colunas .c span { font-size:11px; margin-bottom:2px; font-variant-numeric:tabular-nums; white-space:nowrap; }
.mac .eixo { display:flex; gap:2px; } .mac .eixo span { flex:1; text-align:center; font-size:11.5px; color:var(--suave); padding-top:3px; min-width:0; overflow:hidden; }
.mac .calor { border-collapse:separate; border-spacing:2px; background:none; } .mac .calor td, .mac .calor th { border:0; padding:6px 4px; text-align:center; font-size:12.5px; }
.mac .calor td { border-radius:4px; font-variant-numeric:tabular-nums; } .mac .calor th { text-transform:none; letter-spacing:0; }
.mac .destaques { margin:0; padding-left:18px; } .mac .destaques li { margin:3px 0; }
.mac .funil div { margin:6px 0; } .mac .funil .f { height:26px; background:var(--azul); border-radius:0 4px 4px 0; min-width:3px; }
.mac .cab { display:flex; gap:16px; align-items:flex-start; flex-wrap:wrap; }
.mac .avatar { width:54px; height:54px; border-radius:50%; background:var(--coral); color:var(--tinta); display:flex; align-items:center; justify-content:center; font-weight:700; font-size:19px; flex:none; }
.mac .ativ { display:grid; grid-template-columns:112px minmax(0,1fr); gap:14px; background:#FFFDF8; border:1px solid var(--linha); border-radius:10px; padding:10px; margin-bottom:10px; }
.mac .ativ .foto { width:112px; height:76px; border-radius:7px; background:#e9ecf3 center/cover no-repeat; display:flex; align-items:center; justify-content:center; color:#8a93a6; font-size:11px; text-align:center; padding:4px; overflow:hidden; }
.mac .ativ .tit { font-weight:600; } .mac .ativ .tit a { color:inherit; text-decoration:none; } .mac .ativ .tit a:hover { text-decoration:underline; }
.mac .part { display:flex; flex-wrap:wrap; gap:6px 16px; margin-top:6px; font-size:12.5px; } .mac .part b { font-weight:600; }
.mac .sim { color:var(--verde); } .mac .nao { color:var(--verm); } .mac .talvez { color:var(--suave); }
.mac .linhas { display:grid; grid-template-columns:118px minmax(0,1fr); gap:6px 10px; font-size:13.5px; } .mac .linhas dt { color:var(--suave); font-size:12.5px; } .mac .linhas dd { margin:0; overflow-wrap:anywhere; }
.mac .ano { font-size:12px; font-weight:700; color:var(--coral-t); font-family:'IBM Plex Mono',monospace; letter-spacing:.08em; margin:16px 0 6px; }
.fila-aviso { position:fixed; left:50%; bottom:18px; transform:translateX(-50%); background:var(--azul); color:#fff; padding:10px 16px; border-radius:10px; box-shadow:4px 4px 0 var(--coral); z-index:30; font-size:14px; }
@media (max-width:1000px){ .mac .grade2, .mac .comlado { grid-template-columns:minmax(0,1fr); } .mac .lado { position:static; max-height:none; } .mac .oc { display:none; } }
@media (max-width:640px){ .mac .ativ { grid-template-columns:minmax(0,1fr); } .mac .ativ .foto { width:100%; height:120px; } }
/* ---- telas estreitas (23/11/2026): até 1000px (celular e janela pela metade) os filtros ficam numa gaveta e as listas viram cartões ---- */
.so-cel, .cartoes-cel { display:none; }
.mac .busca { display:flex; gap:8px; align-items:center; } .mac .busca input { flex:1; min-width:0; margin-bottom:6px; }
/* tabela larga: título da atividade sem quebrar letra a letra, temas em etiquetas retas */
.mac td:has(> .mini) { min-width:280px; } .mac td .tag { border-radius:7px; }
@media (max-width:1000px){
  .so-cel { display:inline-block; } .mac .so-desk { display:none; } .mac .cartoes-cel { display:block; }
  .mac.filtros-fechados .so-aberto { display:none !important; }
  .mac.filtros-fechados .lado > :not(.busca) { display:none; }
  .mac.filtros-fechados .lado { background:none; border:0; padding:0; }
  .mac.filtros-fechados .filtros > select { display:none; }
  .mac .busca input { margin-bottom:0; padding:9px 11px; font-size:15.5px; } .mac .busca button, #abreFiltrosA { white-space:nowrap; flex:none; }
  .mac .lado { display:grid; grid-template-columns:repeat(auto-fill,minmax(210px,1fr)); gap:0 12px; align-items:start; }
  .mac .lado > .busca, .mac .lado > .toggles, .mac .lado > h3, .mac .lado > button.link { grid-column:1 / -1; }
  .mac .filtros { flex-wrap:wrap; gap:8px; margin:12px 0 4px; } .mac .filtros input[type=search] { min-width:0; flex:1 1 0; } .mac .filtros select { flex:1 1 210px; }
  .mac .lado .toggles { margin:4px 0 10px; } .mac .toggles { gap:8px 12px; }
  .mac .comlado { gap:8px; }
  .mac .cartoes-cel { display:grid; grid-template-columns:repeat(auto-fill,minmax(330px,1fr)); }
  .mac .pcel, .mac .acel { padding:11px 14px; border-bottom:1px solid #eef0f4; cursor:pointer; min-width:0; }
  .mac .pcel:active, .mac .acel:active { background:var(--azul-cl); } .mac .pcel:hover, .mac .acel:hover { background:#FBF3E6; }
  .mac .pcel .l1 { display:flex; justify-content:space-between; align-items:flex-start; gap:8px; } .mac .pcel .l1 b { font-size:15.5px; line-height:1.25; }
  .mac .pcel .l1 .tag { flex:none; margin:0; white-space:nowrap; }
  .mac .pcel .l2 { font-size:13px; color:var(--suave); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; margin-top:1px; }
  .mac .pcel .l3 { display:flex; justify-content:space-between; gap:8px; font-size:13px; margin-top:3px; font-variant-numeric:tabular-nums; }
  .mac .pcel .l3 em { font-style:normal; color:var(--verm); } .mac .pcel .l3 .dt { color:var(--suave); white-space:nowrap; }
  .mac .acel { display:flex; gap:12px; align-items:flex-start; }
  .mac .acel .mini { float:none; flex:none; width:64px; height:44px; margin:2px 0 0; }
  .mac .acel .t { font-weight:600; line-height:1.25; display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; overflow:hidden; }
  .mac .acel .m { font-size:12.5px; color:var(--suave); margin-top:2px; } .mac .acel .m b { color:var(--tinta); font-weight:600; }
}
@media (max-width:640px){
  .oc-cel { display:none; } .mac h1 { font-size:23px; }
  .mac .filtros select { flex:1 1 100%; }
  .mac .nums { display:flex; overflow-x:auto; gap:8px; margin:8px -12px 10px; padding:0 12px 4px; scrollbar-width:none; }
  .mac .nums::-webkit-scrollbar { display:none; }
  .mac .nums > div { flex:0 0 auto; width:132px; padding:7px 10px; border-top-width:3px; }
  .mac .nums b { font-size:18px; } .mac .nums span { font-size:11.5px; line-height:1.3; }
  .mac .paginas { justify-content:flex-start; font-size:13px; }
}
</style>`);

let FILTROS_PRONTOS = null;
async function rota(h) {
  ROTA_N++;
  pagina().classList.add("mac"); pagina().classList.remove("filtros-fechados");
  if (!FILTROS_PRONTOS) FILTROS_PRONTOS = carregaFiltros().catch(e => { FILTROS_PRONTOS = null; throw e; });
  try { await FILTROS_PRONTOS; } catch (e) { app.innerHTML = `<div class="cartao"><b>Não consegui carregar.</b><div class="sub">${esc(e.message || e)}</div></div>`; return; }
  if (h.startsWith("#/pessoa/")) return telaPessoa(decodeURIComponent(h.slice(9)));
  if (h.startsWith("#/atividade/")) return telaAtividade(decodeURIComponent(h.slice(12)));
  if (h.startsWith("#/atividades")) return telaAtividades();
  if (h.startsWith("#/categorias")) return telaGrupos();
  if (h.startsWith("#/participantes")) return telaPessoas();
  if (h.startsWith("#/sincronizacao")) return telaSincronizacao();
  if (h.startsWith("#/limpeza")) return telaLimpeza();
  if (h.startsWith("#/importar")) return telaImportar();
  return telaPainel();
}
return { rota, sair: () => { ROTA_N++; pagina().classList.remove("mac"); } };
})();
