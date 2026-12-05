/* Peças do portal da Escola do Parlamento: pasta da Escola no SharePoint e aprovação no Mutirão.
   Usado pelo Designer EP, pelos Vídeos EP e pelo Gerador de mailing. Precisa do /ep-auth.js carregado antes.

   1. Pasta da Escola. Cada pessoa escolhe uma vez, no computador, a biblioteca “Documentos Compartilhados” da Escola
      sincronizada pelo OneDrive. Tudo é guardado por iniciativa: Iniciativas › ano › iniciativa › Artes | Vídeos | Mailing |
      Documentos | Memória. O que ainda não tem iniciativa vai para _A classificar › pasta. O OneDrive sobe os arquivos sozinho
      e o link da pasta é montado a partir do endereço fixo da biblioteca. Funciona no Chrome e no Edge do computador.
   2. Aprovação. A peça vira (ou atualiza) uma demanda do NUCE no Mutirão, com o link e a lista de quem aprova:
      quem pediu, a coordenação do NUCE e, quando marcada, a diretoria. O banco guarda só texto; os arquivos ficam
      no SharePoint. */
(function(){
"use strict";
var LS_URL = "ep_pasta_url", LS_NOME = "ep_pasta_nome";
var temPasta = typeof window.showDirectoryPicker === "function", memo = null;   /* memo: a pasta já aberta nesta página */
function esc(s){ return String(s == null ? "" : s).replace(/[&<>"']/g, function(c){ return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]; }); }
function lsGet(k){ try{ return localStorage.getItem(k) || ""; }catch(e){ return ""; } }
function lsSet(k, v){ try{ localStorage.setItem(k, v); }catch(e){} }
function hoje(){ var d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
function rid(){ return Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-5); }
function agora(){ return new Date().toISOString(); }
/* nomes aceitos no Windows, no Mac e no SharePoint */
function limpaNome(s, max){ var n = String(s || "").replace(/[\\/:*?"<>|#%]/g, " ").replace(/[\u0000-\u001f]/g, "").replace(/\s+/g, " ").trim().replace(/[. ]+$/, ""); return (n.slice(0, max || 120).trim() || "peca"); }

/* ---------- guarda do atalho da pasta (IndexedDB) ---------- */
function idb(){ return new Promise(function(res, rej){ var r = indexedDB.open("ep-portal", 1); r.onupgradeneeded = function(){ r.result.createObjectStore("kv"); }; r.onsuccess = function(){ res(r.result); }; r.onerror = function(){ rej(r.error); }; }); }
function idbGet(k){ return idb().then(function(db){ return new Promise(function(res){ var q = db.transaction("kv").objectStore("kv").get(k); q.onsuccess = function(){ res(q.result || null); }; q.onerror = function(){ res(null); }; }); }).catch(function(){ return null; }); }
function idbSet(k, v){ return idb().then(function(db){ return new Promise(function(res, rej){ var tx = db.transaction("kv", "readwrite"); tx.objectStore("kv").put(v, k); tx.oncomplete = function(){ res(); }; tx.onerror = function(){ rej(tx.error); }; }); }); }

/* ---------- link do SharePoint ---------- */
function confereUrl(v){
  var u; try{ u = new URL(String(v || "").trim()); }catch(e){ return "Cole o endereço completo, começando com https://"; }
  if(u.protocol !== "https:") return "O endereço precisa começar com https://";
  if(/\/:[a-z]:\//i.test(u.pathname)) return "Este é um link de compartilhamento, que não serve para montar os links das peças. Abra a pasta no SharePoint pelo navegador e copie o endereço da barra (ele tem “id=” ou o caminho da pasta).";
  return "";
}
/* link de uma pasta do SharePoint. Aceita o endereço da barra do navegador em qualquer formato (biblioteca do site, AllItems.aspx?id=,
   ou o mesmo caminho aberto pelo OneDrive, camarasp-my…/my?id=/sites/…) e devolve sempre o endereço da biblioteca do site:
   https://<empresa>.sharepoint.com/sites/<site>/<biblioteca>/Forms/AllItems.aspx?id=<caminho da pasta>.
   Um caminho de site (/sites/…, /teams/…) aberto pelo endereço do OneDrive (-my) não abre para quem aprova: por isso a troca do endereço. */
function spPasta(base, partes){
  if(!base || confereUrl(base)) return "";
  var u = new URL(String(base).trim()), id = u.searchParams.get("id") || u.searchParams.get("RootFolder"), P = (partes || []).filter(Boolean);
  if(id){
    id = id.replace(/\/+$/, ""); var seg = id.split("/"), host = u.host;
    if(/^(sites|teams)$/i.test(seg[1] || "")) host = host.replace(/-my\.sharepoint\.com$/i, ".sharepoint.com");
    var lib = seg.slice(0, 4).map(encodeURIComponent).join("/");
    return "https://" + host + lib + "/Forms/AllItems.aspx?id=" + encodeURIComponent(id + (P.length ? "/" + P.join("/") : ""));
  }
  return u.origin + u.pathname.replace(/\/Forms\/[^/]*\.aspx$/i, "").replace(/\/+$/, "") + (P.length ? "/" + P.map(encodeURIComponent).join("/") : "");
}
function linkDe(base, sub){ return spPasta(base, [sub]); }

/* ---------- caixa de diálogo ---------- */
var css = document.createElement("style");
css.textContent = "#epp-m{position:fixed;inset:0;z-index:9000;background:rgba(20,27,63,.45);display:flex;align-items:flex-start;justify-content:center;padding:4vh 14px;overflow:auto;font-family:'Source Sans 3','Segoe UI',Arial,sans-serif;color:#1C1E2B}" +
  "#epp-m .epp-bx{background:#fff;border-radius:14px;max-width:560px;width:100%;padding:24px 24px 20px;box-shadow:0 20px 50px rgba(20,27,63,.25);font-size:15.5px;line-height:1.45}" +
  "#epp-m h2{font-family:'Source Serif 4',Georgia,serif;font-weight:600;font-size:24px;color:#25336F;margin:0 0 6px;line-height:1.15}#epp-m p{margin:0 0 12px;color:#5A6275}" +
  "#epp-m label,#epp-m .epp-l{display:block;font-weight:700;font-size:13.5px;margin:14px 0 5px}#epp-m .epp-h{font-weight:400;color:#5A6275;font-size:13px;margin:4px 0 0}" +
  "#epp-m input[type=text],#epp-m input[type=url],#epp-m input[type=date],#epp-m select,#epp-m textarea{width:100%;box-sizing:border-box;font:inherit;font-size:15px;padding:9px 11px;border:1px solid #BDB6A6;border-radius:8px;background:#fff;color:inherit}" +
  "#epp-m textarea{min-height:64px;resize:vertical}#epp-m .epp-op{display:flex;gap:8px;align-items:flex-start;font-weight:400;margin:6px 0;font-size:15px}#epp-m .epp-op input{margin-top:4px}" +
  "#epp-m .epp-row{display:flex;gap:10px;justify-content:flex-end;flex-wrap:wrap;margin-top:20px}#epp-m button{font:inherit;font-size:15px;font-weight:700;padding:10px 16px;border-radius:8px;border:1px solid #BDB6A6;background:#fff;color:#25336F;cursor:pointer}" +
  "#epp-m button.epp-p{background:#25336F;border-color:#25336F;color:#fff}#epp-m button[disabled]{opacity:.55;cursor:default}#epp-m .epp-er{color:#A3261C;font-size:14px;margin-top:8px;min-height:18px}" +
  "#epp-m .epp-box{background:#F5F1E6;border-radius:10px;padding:10px 12px;margin-top:12px;font-size:14px}#epp-m .epp-ok{color:#1f6b47;font-weight:700}#epp-m .epp-warn{background:#FFF4DE;border-radius:10px;padding:10px 12px;margin-top:10px;font-size:14px}" +
  "#epp-m :focus-visible{outline:3px solid #274B91;outline-offset:2px}#epp-m a{color:#274B91;font-weight:700}" +
  /* as páginas que usam este arquivo têm estilos próprios para label e input: aqui eles são neutralizados */
  "#epp-m [hidden]{display:none!important}#epp-m label.epp-op{display:flex!important;flex-direction:row!important;gap:8px!important;align-items:flex-start!important;font-weight:400!important;text-transform:none!important;letter-spacing:0!important}" +
  "#epp-m .epp-op input{width:auto!important;min-width:0!important;height:auto!important;display:inline-block!important;margin:4px 0 0!important;flex:none!important;padding:0!important}#epp-m .epp-op span{display:inline!important}" +
  "#epp-m label:not(.epp-op),#epp-m .epp-l{text-transform:none!important;letter-spacing:0!important;color:#1C1E2B!important}" +
  ".epp-bar{display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin:12px 0 4px}.epp-bar .epp-st{font-size:13.5px;color:#5A6275}";
(document.head || document.documentElement).appendChild(css);
function fechar(){ var m = document.getElementById("epp-m"); if(m) m.remove(); document.removeEventListener("keydown", tecla, true); }
function tecla(e){ if(e.key === "Escape"){ e.stopPropagation(); fechar(); } }
function modal(html, monta){
  fechar(); var m = document.createElement("div"); m.id = "epp-m";
  m.innerHTML = '<div class="epp-bx" role="dialog" aria-modal="true" aria-labelledby="epp-t">' + html + "</div>";
  document.body.appendChild(m); document.addEventListener("keydown", tecla, true);
  m.addEventListener("click", function(e){ if(e.target === m || e.target.closest("[data-epp-fechar]")) fechar(); });
  if(monta) monta(m); var f = m.querySelector("input:not([type=hidden]),select,textarea,button.epp-p"); if(f) f.focus(); return m;
}
function q(m, s){ return m.querySelector(s); }

/* ---------- pasta da Escola (biblioteca “Documentos Compartilhados” do SharePoint da EP) ----------
   Desde 20/11/2026 a raiz é a biblioteca inteira da Escola, sincronizada pelo OneDrive. Dentro dela:
     Iniciativas › <ano> › <iniciativa> › Artes | Vídeos | Mailing | Documentos | Memória
     _A classificar › <pasta> › Artes | Vídeos | …   (o que ainda não tem iniciativa; é uma fila de triagem)
   O endereço da biblioteca no navegador é fixo: ninguém precisa colar link. */
var LS_V = "ep_pasta_v", PASTA_V = "2";
var RAIZ_URL = "https://internal.example.test/sites/escola-exemplo/Documentos%20Compartilhados/Forms/AllItems.aspx?id=%2Fsites%2Fescola-exemplo%2FDocumentos%20Compartilhados";
function configurar(){
  return new Promise(function(fim){
    var h0 = null, nome0 = lsGet(LS_V) === PASTA_V ? lsGet(LS_NOME) : "";
    modal('<h2 id="epp-t">Pasta da Escola neste computador</h2><p>Configure uma vez em cada computador. Depois, tudo o que o portal guarda (artes, vídeos, mailings) vai direto para a pasta da iniciativa no SharePoint, e o OneDrive sobe os arquivos sozinho.</p>' +
      '<span class="epp-l">1. Sincronize a biblioteca da Escola (só na primeira vez)</span><div class="epp-h">Abra <a href="' + RAIZ_URL + '" target="_blank" rel="noopener">os Documentos Compartilhados da Escola no SharePoint</a> e clique em <b>Sincronizar</b>. O OneDrive cria no computador uma pasta parecida com “Escola do Parlamento - Documentos Compartilhados”. Se ela já aparece no Finder ou no Explorador de Arquivos, pule este passo.</div>' +
      '<span class="epp-l">2. Escolha essa pasta aqui</span><div class="epp-h">Escolha a pasta da biblioteca inteira (a que tem COMUNICACAO dentro), não uma subpasta.</div>' +
      '<div class="epp-bar"><button type="button" id="epp-esc">Escolher a pasta</button><span class="epp-st" id="epp-pn">' + (nome0 ? "Escolhida: <b>" + esc(nome0) + "</b>" : "Nenhuma escolhida") + "</span></div>" +
      '<div class="epp-er" id="epp-er" role="alert"></div><div class="epp-row"><button type="button" data-epp-fechar>Cancelar</button><button type="button" class="epp-p" id="epp-ok">Salvar</button></div>', function(m){
      var fechou = true;
      q(m, "#epp-esc").onclick = function(){ window.showDirectoryPicker({id:"ep-escola", mode:"readwrite"}).then(function(h){
          return pastas(h).then(function(L){ var nomes = L.map(function(d){ return d.name.toLowerCase(); }), er = q(m, "#epp-er"); er.textContent = "";
            if(/^(iniciativas|artes|_a classificar)$/i.test(h.name)) er.textContent = "Esta parece ser uma subpasta. Escolha a pasta da biblioteca inteira, que tem COMUNICACAO e Iniciativas dentro.";
            else if(nomes.indexOf("comunicacao") < 0 && nomes.indexOf("iniciativas") < 0) er.textContent = "Não achei COMUNICACAO dentro desta pasta. Confira se é a biblioteca da Escola; se for, pode salvar mesmo assim.";
            h0 = h; q(m, "#epp-pn").innerHTML = "Escolhida: <b>" + esc(h.name) + "</b>"; }); })
        .catch(function(e){ if(e && e.name === "AbortError") return; q(m, "#epp-er").textContent = "O navegador não deixou usar esta pasta" + (e && e.message ? " (" + e.message + ")" : "") + "."; }); };
      q(m, "#epp-ok").onclick = function(){
        if(!h0 && !nome0){ q(m, "#epp-er").textContent = "Escolha a pasta no computador."; return; }
        (h0 ? idbSet("pasta", h0) : Promise.resolve()).then(function(){ if(h0){ memo = h0; lsSet(LS_NOME, h0.name); } lsSet(LS_URL, RAIZ_URL); lsSet(LS_V, PASTA_V); fechou = false; fechar(); fim(true); })
          .catch(function(){ q(m, "#epp-er").textContent = "Não foi possível guardar a escolha neste navegador."; }); };
      new MutationObserver(function(_, ob){ if(!document.body.contains(m)){ ob.disconnect(); if(fechou) fim(false); } }).observe(document.body, {childList:true});
    });
  });
}
/* pede a permissão de escrita; precisa vir de um clique. Configuração antiga (pasta de uma área só) pede para escolher de novo. */
function pastaPronta(){
  if(lsGet(LS_V) !== PASTA_V){ memo = null; return Promise.resolve(null); }
  return (memo ? Promise.resolve(memo) : idbGet("pasta")).then(function(h){ if(!h) return null; memo = h;
    var o = {mode:"readwrite"}; return (h.queryPermission ? h.queryPermission(o) : Promise.resolve("prompt")).then(function(p){ return p === "granted" ? p : h.requestPermission(o); })
      .then(function(p){ return p === "granted" ? h : null; }).catch(function(){ return null; }); });
}
/* situação da pasta neste navegador, sem pedir nada (para a página inicial): ok | permissao | configurar | navegador */
function estadoPasta(){
  if(!temPasta) return Promise.resolve("navegador");
  if(lsGet(LS_V) !== PASTA_V) return Promise.resolve("configurar");
  return idbGet("pasta").then(function(h){ if(!h) return "configurar"; memo = h;
    return (h.queryPermission ? h.queryPermission({mode:"readwrite"}) : Promise.resolve("prompt")).then(function(p){ return p === "granted" ? "ok" : "permissao"; }).catch(function(){ return "permissao"; }); });
}
function liberarPasta(){ return pastaPronta().then(function(h){ return !!h; }); }
/* compatível com as páginas que já chamavam salvar(titulo, gerar): agora pergunta a iniciativa e grava na subpasta do tipo */
var ultimo = null;
function salvar(titulo, gerar, tipo){
  return guardarArte({titulo:titulo, gerar:gerar, tipo:tipo || "Artes", destino:ultimo && ultimo.titulo === titulo ? ultimo.destino : null})
    .then(function(r){ if(r.ok) ultimo = {titulo:titulo, destino:r.destino}; return r; });
}

/* ---------- Mutirão ---------- */
function todos(consulta){ var L = [], p = 0; function pg(){ return consulta().range(p * 1000, p * 1000 + 999).then(function(r){ if(r.error) throw r.error; L = L.concat(r.data || []); if((r.data || []).length === 1000 && p < 9){ p++; return pg(); } return L; }); } return pg(); }
function carrega(sb){
  var D = "mutirao_docs";
  return Promise.all([
    sb.from(D).select("data").eq("path", "meta/ep").maybeSingle(),
    sb.from(D).select("id,data").eq("col", "projects"),
    todos(function(){ return sb.from(D).select("id,nome:data->>name,pid:data->>projectId,sid:data->>sectionId,due:data->>due,kind:data->>kind,ini:data->>initiative,ak:data->>assigneeKey,nsub:data->>nsub,start:data->>start,cri:data->>createdAt,ficha:data->ficha").eq("col", "tasks").is("data->>parentId", null).eq("data->>completed", "false").order("path"); }),
    todos(function(){ return sb.from(D).select("id,nome:data->>name,par:data->>parentId,pid:data->>projectId,due:data->>due,nuce:data->>nuce,cb:data->>createdBy,ak:data->>assigneeKey,apv:data->nuceApv->>status").eq("col", "tasks").in("data->>nuce", ["camp", "cob", "peca"]).eq("data->>completed", "false").order("path"); }),
    todos(function(){ return sb.from(D).select("id,lu:data->>linkedUser").eq("col", "people").order("path"); }).catch(function(){ return []; })
  ]).then(function(r){
    if(r[1].error) throw r[1].error;
    var meta = (r[0].data && r[0].data.data) || {}, P = {}; (r[1].data || []).forEach(function(x){ P[x.id] = x.data || {}; });
    var initProj = function(p){ if(!p) return false; if(p.initiatives != null) return !!p.initiatives; return (p.fields || []).some(function(f){ return f.id === "tipo" || f.id === "etapa"; }); };
    var inis = r[2].filter(function(t){ var k = t.kind || "task"; if(t.ini === "true") return true; if(t.ini === "false" || k !== "task") return false; var p = P[t.pid]; return p && !p.archived && initProj(p); })
      .sort(function(a, b){ return String(a.nome).localeCompare(String(b.nome), "pt-BR"); });
    var byId = {}; r[2].forEach(function(t){ byId[t.id] = t; });
    var nuceP = Object.keys(P).map(function(k){ return Object.assign({id:k}, P[k]); }).filter(function(p){ return !p.archived && (p.epNuce || /^nuce\b|n[uú]cleo de comunica/i.test(p.name || "")); })[0] || null;
    var dem = r[3].map(function(t){ return Object.assign({}, t, {parNome:t.par && byId[t.par] ? byId[t.par].nome : ""}); }).sort(function(a, b){ return String(a.due || "9").localeCompare(String(b.due || "9")); });
    var equipe = (meta.equipe || []).filter(function(p){ return !p.inativo && p.key; }).sort(function(a, b){ return String(a.nome).localeCompare(String(b.nome), "pt-BR"); });
    var ligado = {}; (r[4] || []).forEach(function(x){ if(x.lu) ligado[x.id] = x.lu; });
    // a chave de cada pessoa da equipe pode ser de usuário (u:…) ou do cadastro de pessoas (x:…); a notificação vai para o usuário ligado
    var usuario = function(k){ k = String(k || ""); if(k.indexOf("u:") === 0) return k; if(k.indexOf("x:") === 0 && ligado[k.slice(2)]) return "u:" + ligado[k.slice(2)]; return null; };
    return {meta:meta, inis:inis, byId:byId, dem:dem, nuceP:nuceP, equipe:equipe, nuceCoord:meta.nuceCoord || "", usuario:usuario};
  });
}
var PAPEL = {pedido:"quem pediu", nuce:"coordenação do NUCE", diretoria:"diretoria"};
function aprovadores(pedido, coord, dir){ var L = []; function add(k, p){ if(k && !L.some(function(x){ return x.key === k; })) L.push({key:k, papel:p, status:"pending", at:null, by:null}); }
  add(pedido, "pedido"); add(coord, "nuce"); (dir || []).forEach(function(k){ add(k, "diretoria"); }); return L; }

function enviar(o){
  var A = window.EPAuth; if(!A || !A.sb || !A.user){ alert("Entre com o login da equipe para enviar a peça ao Mutirão."); return; }
  var sb = A.sb, me = "u:" + A.user.id;
  modal('<h2 id="epp-t">Enviar para aprovação</h2><p>Carregando as iniciativas e os pedidos do Mutirão…</p><div class="epp-row"><button type="button" data-epp-fechar>Cancelar</button></div>');
  carrega(sb).then(function(C){
    var nm = function(k){ var p = C.equipe.find(function(x){ return x.key === k; }); return p ? p.nome : (k === me ? A.nome : "alguém"); };
    var dir = C.equipe.filter(function(p){ return p.vinculo === "diretoria"; });
    var demOpts = C.dem.map(function(t){ return '<option value="' + esc(t.id) + '">' + esc(t.nome) + (t.parNome ? " · " + esc(t.parNome) : "") + (t.due ? " · " + esc(t.due.split("-").reverse().join("/")) : "") + "</option>"; }).join("");
    var iniOpts = C.inis.map(function(t){ return '<option value="' + esc(t.id) + '">' + esc(t.nome) + "</option>"; }).join("");
    var pesOpts = C.equipe.map(function(p){ return '<option value="' + esc(p.key) + '"' + (p.key === me ? " selected" : "") + ">" + esc(p.nome) + "</option>"; }).join("") + (C.equipe.some(function(p){ return p.key === me; }) ? "" : '<option value="' + esc(me) + '" selected>' + esc(A.nome) + "</option>");
    modal('<h2 id="epp-t">Enviar para aprovação no Mutirão</h2><p>A peça vira uma demanda do NUCE, com o link e a lista de quem aprova. Os arquivos ficam no SharePoint.</p>' +
      '<label for="epp-n">Nome da peça</label><input type="text" id="epp-n" maxlength="140" value="' + esc(o.titulo || "") + '">' +
      '<span class="epp-l">Esta peça atende a</span>' +
      (C.dem.length ? '<label class="epp-op"><input type="radio" name="epp-v" value="dem"> <span>um pedido já feito ao NUCE</span></label>' : "") +
      '<label class="epp-op"><input type="radio" name="epp-v" value="ini" checked> <span>uma iniciativa</span></label>' +
      '<label class="epp-op"><input type="radio" name="epp-v" value="nada"> <span>nenhuma iniciativa por enquanto <span class="epp-h">(fica um alerta no Mutirão para decidir se ela deve ser ligada a algo)</span></span></label>' +
      '<div id="epp-wdem" hidden><select id="epp-dem" aria-label="Pedido feito ao NUCE"><option value="">— escolha o pedido —</option>' + demOpts + "</select></div>" +
      '<div id="epp-wini"><select id="epp-ini" aria-label="Iniciativa"><option value="">— escolha a iniciativa —</option>' + iniOpts + "</select></div>" +
      '<label for="epp-ped">Quem pediu a peça</label><select id="epp-ped">' + pesOpts + "</select>" +
      (dir.length ? '<span class="epp-l">A diretoria também precisa aprovar?</span>' + dir.map(function(p){ return '<label class="epp-op"><input type="checkbox" data-dir="' + esc(p.key) + '"> <span>' + esc(p.nome) + "</span></label>"; }).join("") : "") +
      '<label for="epp-due">Para quando (publicação)</label><input type="date" id="epp-due">' +
      '<label for="epp-link">Link da peça no SharePoint</label><input type="url" id="epp-link" value="' + esc(o.link || "") + '" placeholder="https://…sharepoint.com/…">' +
      (o.link ? "" : '<div class="epp-h">Salve a peça na pasta da equipe para o link vir sozinho, ou cole aqui o link da pasta ou do arquivo.</div>') +
      '<label for="epp-obs">Observação para quem aprova</label><textarea id="epp-obs" placeholder="Opcional"></textarea>' +
      '<div class="epp-box" id="epp-quem"></div><div class="epp-er" id="epp-er" role="alert"></div>' +
      '<div class="epp-row"><button type="button" data-epp-fechar>Cancelar</button><button type="button" class="epp-p" id="epp-go">Enviar para aprovação</button></div>', function(m){
      var modo = function(){ var r = m.querySelector("input[name=epp-v]:checked"); return r ? r.value : "ini"; };
      var dirSel = function(){ return Array.prototype.slice.call(m.querySelectorAll("[data-dir]:checked")).map(function(x){ return x.dataset.dir; }); };
      var quem = function(){ var L = aprovadores(q(m, "#epp-ped").value, C.nuceCoord, dirSel());
        q(m, "#epp-quem").innerHTML = "<b>Vão aprovar:</b> " + (L.map(function(x){ return esc(nm(x.key)) + " <span class=\"epp-h\" style=\"display:inline\">(" + PAPEL[x.papel] + ")</span>"; }).join(", ") || "ninguém definido") +
          (C.nuceCoord ? "" : '<div class="epp-warn">A coordenação do NUCE ainda não está definida no Mutirão (tela NUCE). Até lá, aprovam só quem pediu e a diretoria marcada.</div>'); };
      var troca = function(){ var v = modo(); q(m, "#epp-wdem").hidden = v !== "dem"; q(m, "#epp-wini").hidden = v !== "ini";
        if(v === "dem"){ var d = C.dem.find(function(t){ return t.id === q(m, "#epp-dem").value; }); if(d){ if(d.cb) q(m, "#epp-ped").value = d.cb; if(d.due) q(m, "#epp-due").value = d.due; } }
        if(v === "ini"){ var i = C.byId[q(m, "#epp-ini").value]; if(i && i.due && !q(m, "#epp-due").value) q(m, "#epp-due").value = i.due; } quem(); };
      Array.prototype.forEach.call(m.querySelectorAll("input[name=epp-v],#epp-dem,#epp-ini"), function(el){ el.addEventListener("change", troca); });
      m.addEventListener("change", function(e){ if(e.target.id === "epp-ped" || e.target.dataset.dir) quem(); });
      if(!o.iniciativaId && !o.semIniciativa && ultimo && ultimo.titulo === o.titulo && ultimo.destino){ if(ultimo.destino.tipo === "ini") o.iniciativaId = ultimo.destino.id; else o.semIniciativa = true; }
      if(o.iniciativaId && C.byId[o.iniciativaId]){ q(m, "#epp-ini").value = o.iniciativaId; }
      else if(o.semIniciativa){ var rn = m.querySelector("input[name=epp-v][value=nada]"); if(rn) rn.checked = true; }
      /* reenvio de um ajuste (20/11/2026): volta para a mesma tarefa */
      if(o.tarefaId && C.dem.some(function(t){ return t.id === o.tarefaId; })){ var rd = m.querySelector("input[name=epp-v][value=dem]"); if(rd) rd.checked = true; q(m, "#epp-dem").value = o.tarefaId; }
      troca();
      q(m, "#epp-go").onclick = function(){
        var er = q(m, "#epp-er"), bt = q(m, "#epp-go"), v = modo(), nome = q(m, "#epp-n").value.trim(), link = q(m, "#epp-link").value.trim(), ped = q(m, "#epp-ped").value, ds = dirSel();
        if(!nome){ er.textContent = "Dê um nome à peça."; return; }
        if(link && confereUrl(link) && !/^https:\/\//.test(link)){ er.textContent = "O link precisa começar com https://"; return; }
        var dem = v === "dem" ? C.dem.find(function(t){ return t.id === q(m, "#epp-dem").value; }) : null, par = v === "ini" ? C.byId[q(m, "#epp-ini").value] : null;
        if(v === "dem" && !dem){ er.textContent = "Escolha o pedido."; return; } if(v === "ini" && !par){ er.textContent = "Escolha a iniciativa ou marque “nenhuma iniciativa por enquanto”."; return; }
        if(v === "nada" && !C.nuceP){ er.textContent = "O Mutirão ainda não tem o projeto do NUCE para receber peças sem iniciativa. Crie o projeto na tela NUCE ou escolha uma iniciativa."; return; }
        bt.disabled = true; bt.textContent = "Enviando…"; er.textContent = "";
        var t0 = agora(), L = aprovadores(ped, C.nuceCoord, ds), obs = q(m, "#epp-obs").value.trim(), due = q(m, "#epp-due").value || null;
        var peca = {origem:o.origem || "designer", formatos:o.formatos || [], codigo:o.codigo || "", pasta:o.pasta || "", arquivos:o.n || null, detalhes:o.detalhes || "", enviadaPor:me, enviadaEm:t0, arteId:o.arteId || null, ajustados:o.ajustados || null};
        var comum = {nuceLink:link, peca:peca, pedidoPor:ped, apvDir:ds, aprovadores:L, nuceApv:{status:"pending", by:me, at:t0}};
        var D = "mutirao_docs", id, feito;
        if(dem){ id = dem.id; var patch = Object.assign({}, comum, dem.ak ? {} : {assigneeKey:me}); if(due && !dem.due) patch.due = due;
          feito = sb.rpc("mutirao_merge_doc", {p_path:"tasks/" + id, p_patch:patch}).then(function(r){ if(r.error) throw r.error; if(r.data === false) throw new Error("o pedido não existe mais"); });
        } else {
          id = rid(); var sec = C.nuceP && (C.nuceP.sections || []).find(function(s){ return /produ/i.test(s.name || ""); }) || (C.nuceP && (C.nuceP.sections || [])[0]) || null;
          var fol = [me]; L.forEach(function(x){ if(fol.indexOf(x.key) < 0) fol.push(x.key); });
          var d = Object.assign({name:nome, notes:obs, notesHtml:obs ? esc(obs).replace(/\n/g, "<br>") : null, projectId:par ? par.pid : C.nuceP.id, sectionId:par ? (par.sid || null) : (sec ? sec.id : null), parentId:par ? par.id : null,
            assigneeKey:me, due:due, start:null, completed:false, completedAt:null, followers:fol, createdAt:t0, createdBy:me, order:Date.now(), attachments:[], kind:"task", nuce:"peca", semIniciativa:!par}, comum);
          feito = sb.from(D).insert({path:"tasks/" + id, col:"tasks", id:id, data:d, updated_at:t0, updated_by:A.user.id}).then(function(r){ if(r.error) throw r.error;
            if(par) return sb.rpc("mutirao_merge_doc", {p_path:"tasks/" + par.id, p_patch:{nsub:(+par.nsub || 0) + 1}}); });
        }
        feito.then(function(){
          var aid = rid(), txt = "Peça enviada para aprovação pelo " + (peca.origem === "videos" ? "Vídeos EP" : peca.origem === "mailing" ? "Gerador de mailing" : "Designer EP") + (link ? "" : " (sem link do SharePoint)") + ". Aprovam: " + L.map(function(x){ return nm(x.key) + " (" + PAPEL[x.papel] + ")"; }).join(", ") + "." + (dem && obs ? " Observação: " + obs : "");
          var ex = [sb.from(D).insert({path:"activity/" + aid, col:"activity", id:aid, data:{taskId:id, by:me, at:t0, text:txt}, updated_at:t0, updated_by:A.user.id})];
          // cada aprovador recebe o pedido na caixa de entrada do Mutirão, inclusive quem enviou, se também aprova
          var avisados = {};
          L.forEach(function(x){ var to = C.usuario(x.key); if(!to || avisados[to]) return; avisados[to] = 1; var nid = rid();
            ex.push(sb.from(D).insert({path:"inbox/" + nid, col:"inbox", id:nid, data:{to:to, kind:"approval_request", taskId:id, taskName:dem ? dem.nome : nome, projectId:dem ? dem.pid : (par ? par.pid : C.nuceP.id), by:me, at:t0, read:false, archived:false}, updated_at:t0, updated_by:A.user.id})); });
          return Promise.all(ex.map(function(p){ return p.then(function(){}, function(){}); }));
        }).then(function(){
          /* prévias leves para o visualizador de aprovação (Supabase Storage: exceção aprovada à regra “só texto”) */
          if(!o.previas) return; bt.textContent = "Subindo as prévias…";
          return Promise.resolve(o.previas()).then(function(lst){ return subirPrevias(sb, id, lst || []); }).catch(function(e){ console.warn("prévias", e); });
        }).then(function(){
          modal('<h2 id="epp-t">Peça enviada</h2><p><span class="epp-ok">✓</span> ' + esc(dem ? dem.nome : nome) + " está aguardando a aprovação de " + esc(L.map(function(x){ return nm(x.key); }).join(", ")) + ".</p>" +
            (v === "nada" ? '<div class="epp-warn">Ficou sem iniciativa. No Mutirão, a peça aparece com o alerta “decidir vínculo” na fila do NUCE.</div>' : "") +
            (link ? "" : '<div class="epp-warn">Foi sem o link do SharePoint. Quem aprova vai precisar dele: cole o link no campo de acervo da peça, no Mutirão.</div>') +
            '<div class="epp-row"><button type="button" data-epp-fechar>Fechar</button><a class="epp-p" style="background:#25336F;color:#fff;padding:10px 16px;border-radius:8px;text-decoration:none" href="/mutirao/#tarefa-' + esc(id) + '" target="_blank" rel="noopener">Abrir no Mutirão</a></div>' +
            (o.previas ? '<p style="margin-top:12px"><a href="/aprovar/?t=' + encodeURIComponent(id) + '" target="_blank" rel="noopener">Ver como quem aprova</a> (o mesmo link chega no aviso do Mutirão e abre bem no celular)</p>' : ""));
          if(o.aoEnviar) try{ o.aoEnviar({id:id}); }catch(e){}
        }).catch(function(e){ bt.disabled = false; bt.textContent = "Enviar para aprovação"; er.textContent = "Não foi possível enviar: " + (e && e.message || e) + ". Confira a conexão e tente de novo."; });
      };
    });
  }).catch(function(e){ modal('<h2 id="epp-t">Não foi possível falar com o Mutirão</h2><p>' + esc(e && e.message || String(e)) + '</p><div class="epp-row"><button type="button" data-epp-fechar>Fechar</button></div>'); });
}


/* ---------- guardar por iniciativa (20/11/2026) ----------
   Iniciativas › <ano de início> › <iniciativa> › <tipo> › <data e título>. Cada pasta de iniciativa tem um _iniciativa.json com o id
   do Mutirão: se a iniciativa mudar de nome ou de ano, os arquivos continuam caindo na mesma pasta. O caminho e o link da pasta
   ficam gravados na iniciativa do Mutirão (botão “Abrir a pasta”). Ao guardar de novo, a versão anterior vai para _versoes. */
var P_INI = "Iniciativas", P_SEM = "_A classificar", ARQ_INI = "_iniciativa.json", EXT_ARTE = ".arte-ep.json";
var TIPOS = ["Artes", "Vídeos", "Mailing", "Documentos", "Memória"];
function filhos(h){ var out = [], it = h.values(); function nx(){ return it.next().then(function(r){ if(r.done) return out; out.push(r.value); return nx(); }); } return nx(); }
function pastas(h){ return filhos(h).then(function(L){ return L.filter(function(x){ return x.kind === "directory" && x.name.charAt(0) !== "_" && x.name.charAt(0) !== "."; }); }); }
function sub0(h, nome, criar){ return h.getDirectoryHandle(nome, {create:!!criar}).catch(function(){ return null; }); }
function lerJSON(h, nome){ return h.getFileHandle(nome).then(function(f){ return f.getFile(); }).then(function(f){ return f.text(); }).then(JSON.parse).catch(function(){ return null; }); }
function grava(h, nome, blob){ return h.getFileHandle(nome, {create:true}).then(function(fh){ return fh.createWritable(); }).then(function(w){ return w.write(blob).then(function(){ return w.close(); }); }); }
function raiz(){ if(!temPasta) return Promise.resolve(null); return pastaPronta().then(function(h){ if(h) return h; return configurar().then(function(ok){ return ok ? pastaPronta() : null; }); }); }
function anoDe(t){ var d = (t && (t.start || t.due || t.cri)) || ""; return /^\d{4}/.test(d) ? d.slice(0, 4) : String(new Date().getFullYear()); }
/* acha a pasta da iniciativa pelo id (em qualquer ano); se não existe e criar=true, cria no ano de início */
function pastaIniciativa(r, ini, criar){
  return sub0(r, P_INI, criar).then(function(base){ if(!base) return null;
    return pastas(base).then(function(anos){
      return anos.reduce(function(p, a){ return p.then(function(ach){ if(ach) return ach;
        return pastas(a).then(function(L){ return L.reduce(function(p2, d){ return p2.then(function(x){ if(x) return x; return lerJSON(d, ARQ_INI).then(function(j){ return j && j.id === ini.id ? {h:d, ano:a.name} : null; }); }); }, Promise.resolve(null)); }); }); }, Promise.resolve(null))
      .then(function(ach){ if(ach || !criar) return ach; var ano = ini.ano || String(new Date().getFullYear());
        return base.getDirectoryHandle(ano, {create:true}).then(function(ah){ return pastas(ah).then(function(L){
          var nome = limpaNome(ini.nome, 70), usados = L.map(function(d){ return d.name.toLowerCase(); }), n = 2, final = nome;
          while(usados.indexOf(final.toLowerCase()) >= 0) final = nome + " (" + (n++) + ")";
          return ah.getDirectoryHandle(final, {create:true}).then(function(d){
            return grava(d, ARQ_INI, new Blob([JSON.stringify({id:ini.id, nome:ini.nome, ano:ano, criadaEm:agora(), obs:"Pasta da iniciativa do Mutirão. Não apague este arquivo: é ele que liga a pasta à iniciativa, mesmo se o nome mudar."}, null, 2)], {type:"application/json"}))
              .then(function(){ return {h:d, ano:ano, nova:true}; }); }); }); }); }); }); });
}
function pastaDestino(r, dest, tipo, criar){
  if(dest.tipo === "ini") return pastaIniciativa(r, dest, criar).then(function(P){ if(!P) return null;
    return sub0(P.h, tipo, criar).then(function(d){ return d ? {h:d, caminho:[P_INI, P.ano, P.h.name, tipo], pastaIni:[P_INI, P.ano, P.h.name], nova:P.nova} : null; }); });
  return sub0(r, P_SEM, criar).then(function(base){ if(!base) return null; return sub0(base, limpaNome(dest.pasta, 70), criar).then(function(pd){ if(!pd) return null;
    return sub0(pd, tipo, criar).then(function(d){ return d ? {h:d, caminho:[P_SEM, pd.name, tipo]} : null; }); }); });
}
function nomeDestino(dest){ return !dest ? "" : dest.tipo === "ini" ? "Iniciativa: " + dest.nome : "A classificar · pasta “" + dest.pasta + "”"; }
function linkCaminho(L){ return spPasta(RAIZ_URL, L); }
/* grava na iniciativa do Mutirão onde fica a pasta dela (uma vez) */
function registraPasta(dest, P){
  var A = window.EPAuth; if(!A || !A.sb || !A.user || dest.tipo !== "ini" || !P.pastaIni) return Promise.resolve();
  var dados = {caminho:P.pastaIni.join(" › "), link:linkCaminho(P.pastaIni), em:agora()};
  return A.sb.from("mutirao_docs").select("data->pastaSP").eq("path", "tasks/" + dest.id).maybeSingle().then(function(r){
    var ja = r.data && r.data.pastaSP; if(ja && ja.link === dados.link) return;
    return A.sb.rpc("mutirao_merge_doc", {p_path:"tasks/" + dest.id, p_patch:{pastaSP:dados}}); }).catch(function(){});
}

/* escolher onde guardar: uma iniciativa do Mutirão ou, de forma explícita, uma pasta “a classificar” */
function escolherDestino(o){
  o = o || {};
  return new Promise(function(fim){
    var A = window.EPAuth, logado = !!(A && A.sb && A.user), C = null, semPastas = [], pronto = false;
    var desenha = function(m){
      var iniOpts = (C ? C.inis : []).map(function(t){ return '<option value="' + esc(t.id) + '"' + (o.atual && o.atual.tipo === "ini" && o.atual.id === t.id ? " selected" : "") + ">" + esc(t.nome) + "</option>"; }).join("");
      var semOpts = semPastas.map(function(n){ return '<option' + (o.atual && o.atual.tipo === "sem" && o.atual.pasta === n ? " selected" : "") + ">" + esc(n) + "</option>"; }).join("");
      var marcado = o.atual ? o.atual.tipo : "";
      m.querySelector(".epp-bx").innerHTML = '<h2 id="epp-t">Onde guardar</h2>' +
        '<p>Tudo fica na pasta da iniciativa a que pertence (Iniciativas › ano › iniciativa › ' + esc(o.tipo || "Artes") + '). Trabalho contínuo também tem iniciativa: as permanentes, como a comunicação institucional do ano.</p>' +
        '<label class="epp-op"><input type="radio" name="epp-d" value="ini"' + (marcado === "ini" ? " checked" : "") + (logado ? "" : " disabled") + '> <span>Na pasta de uma iniciativa do Mutirão</span></label>' +
        '<div id="epp-dini" hidden><input type="text" id="epp-dq" placeholder="Procurar iniciativa" aria-label="Procurar iniciativa"><select id="epp-dsel" size="8" aria-label="Iniciativa" style="margin-top:6px">' + iniOpts + "</select>" +
          (logado ? "" : '<div class="epp-warn">Entre com o login da equipe para ver as iniciativas.</div>') + "</div>" +
        '<label class="epp-op"><input type="radio" name="epp-d" value="sem"' + (marcado === "sem" ? " checked" : "") + '> <span>Ainda sem iniciativa: guardar em “_A classificar” <span class="epp-h">(pasta de passagem; depois alguém move para a iniciativa certa)</span></span></label>' +
        '<div id="epp-dsem" hidden>' + (semPastas.length ? '<label class="epp-op"><input type="radio" name="epp-s" value="ex"' + (o.atual && o.atual.tipo === "sem" ? " checked" : "") + '> <span>Numa pasta que já está lá</span></label><select id="epp-sex" aria-label="Pasta a classificar">' + semOpts + "</select>" : "") +
          '<label class="epp-op"><input type="radio" name="epp-s" value="nova"' + (!semPastas.length || !(o.atual && o.atual.tipo === "sem") ? " checked" : "") + '> <span>Numa pasta nova</span></label><input type="text" id="epp-snova" maxlength="70" placeholder="Nome da pasta (por exemplo, Campanha de fim de ano)" value="' + esc(o.titulo || "") + '"></div>' +
        '<div class="epp-er" id="epp-er" role="alert"></div><div class="epp-row"><button type="button" data-epp-fechar>Cancelar</button><button type="button" class="epp-p" id="epp-dgo">Guardar aqui</button></div>';
      var modo = function(){ var r = m.querySelector("input[name=epp-d]:checked"); return r ? r.value : ""; };
      var troca = function(){ q(m, "#epp-dini").hidden = modo() !== "ini"; q(m, "#epp-dsem").hidden = modo() !== "sem"; };
      Array.prototype.forEach.call(m.querySelectorAll("input[name=epp-d]"), function(r){ r.addEventListener("change", troca); }); troca();
      var dq = q(m, "#epp-dq"), ds = q(m, "#epp-dsel"), sa = function(s){ return String(s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, ""); };
      if(dq) dq.oninput = function(){ var t = sa(dq.value.trim()); Array.prototype.forEach.call(ds.options, function(op){ op.hidden = !!t && sa(op.textContent).indexOf(t) < 0; }); };
      q(m, "#epp-snova").addEventListener("focus", function(){ var r = m.querySelector("input[name=epp-s][value=nova]"); if(r) r.checked = true; });
      q(m, "#epp-dgo").onclick = function(){ var er = q(m, "#epp-er"), v = modo();
        if(!v){ er.textContent = "Escolha a iniciativa ou marque que ainda não tem iniciativa."; return; }
        if(v === "ini"){ var t = C && C.byId[ds.value]; if(!t){ er.textContent = "Escolha a iniciativa na lista."; return; } pronto = true; fechar(); fim({tipo:"ini", id:t.id, nome:t.nome, ano:anoDe(t)}); return; }
        var s = m.querySelector("input[name=epp-s]:checked"), nome = s && s.value === "ex" ? q(m, "#epp-sex").value : q(m, "#epp-snova").value.trim();
        if(!nome){ er.textContent = "Dê um nome à pasta nova."; return; } pronto = true; fechar(); fim({tipo:"sem", pasta:limpaNome(nome, 70)}); };
    };
    var m = modal('<h2 id="epp-t">Onde guardar</h2><p>Carregando as iniciativas e as pastas…</p><div class="epp-row"><button type="button" data-epp-fechar>Cancelar</button></div>');
    new MutationObserver(function(_, ob){ if(!document.body.contains(m)){ ob.disconnect(); if(!pronto) fim(null); } }).observe(document.body, {childList:true});
    Promise.all([logado ? carrega(A.sb).catch(function(){ return null; }) : Promise.resolve(null),
      (o.raiz ? sub0(o.raiz, P_SEM, false).then(function(b){ return b ? pastas(b) : []; }) : Promise.resolve([])).catch(function(){ return []; })])
      .then(function(r){ C = r[0]; semPastas = (r[1] || []).map(function(d){ return d.name; }).sort(function(a, b){ return a.localeCompare(b, "pt-BR"); }); if(document.body.contains(m)) desenha(m); });
  });
}
/* guardar: gerar() devolve [{nome, blob}]; tipo é a subpasta (Artes, Vídeos, Mailing, Documentos, Memória) */
function guardarArte(o){
  if(!temPasta) return Promise.resolve({ok:false, motivo:"navegador"});
  var r0 = null, tipo = TIPOS.indexOf(o.tipo) >= 0 ? o.tipo : "Artes";
  return raiz().then(function(r){ if(!r) return null; r0 = r;
      return o.destino ? o.destino : escolherDestino({titulo:o.titulo, raiz:r, tipo:tipo}); })
    .then(function(dest){ if(!dest) return {ok:false, motivo:"cancelado"};
      return pastaDestino(r0, dest, tipo, true).then(function(P){
        var sub = o.sub || limpaNome(hoje() + " " + o.titulo, 80);
        return Promise.resolve(o.gerar()).then(function(arq){ return P.h.getDirectoryHandle(sub, {create:true}).then(function(dir){
          /* ao guardar de novo, os arquivos da versão anterior vão para _versoes/<data e hora>: a pasta fica só com a versão atual */
          return filhos(dir).then(function(L){ var velhos = L.filter(function(x){ return x.kind === "file" && x.name.charAt(0) !== "."; });
            if(!velhos.length) return;
            var d0 = new Date(), dd = function(n){ return String(n).padStart(2, "0"); }, carimbo = hoje() + " " + dd(d0.getHours()) + "h" + dd(d0.getMinutes()) + dd(d0.getSeconds());
            return dir.getDirectoryHandle("_versoes", {create:true}).then(function(vd){ return vd.getDirectoryHandle(carimbo, {create:true}); }).then(function(vd){
              return velhos.reduce(function(p, f){ return p.then(function(){ return f.getFile().then(function(b){ return grava(vd, f.name, b); }).then(function(){ return dir.removeEntry(f.name).catch(function(){}); }); }); }, Promise.resolve()); }); })
          .then(function(){ return arq.reduce(function(p, a){ return p.then(function(){ return grava(dir, limpaNome(a.nome, 150), a.blob); }); }, Promise.resolve()); })
          .then(function(){ return registraPasta(dest, P); })
          .then(function(){ var cam = P.caminho.concat([sub]);
            return {ok:true, destino:dest, sub:sub, caminho:cam, pasta:cam.join(" › "), link:linkCaminho(cam), n:arq.length}; }); }); });
      });
    }).catch(function(e){ return {ok:false, motivo:"erro", erro:e && e.message || String(e)}; });
}
/* lista as artes guardadas (Iniciativas › ano › iniciativa › Artes e _A classificar › pasta › Artes) */
function listarArtes(r){
  var out = [];
  var artesDe = function(pd, dest, grupo){ return sub0(pd, "Artes", false).then(function(ad){ if(!ad) return;
    return pastas(ad).then(function(SL){ return SL.reduce(function(p2, sd){ return p2.then(function(){ return filhos(sd).then(function(FL){
      var f = FL.filter(function(x){ return x.kind === "file" && x.name.slice(-EXT_ARTE.length) === EXT_ARTE; })[0];
      if(!f) return; return f.getFile().then(function(b){ out.push({grupo:grupo, pastaNome:pd.name, destino:dest, sub:sd.name, arquivo:f, modificado:b.lastModified}); }); }); }); }, Promise.resolve()); }); }); };
  return Promise.all([sub0(r, P_INI, false), sub0(r, P_SEM, false)]).then(function(B){
    var a = B[0] ? pastas(B[0]).then(function(anos){ return anos.reduce(function(p, ah){ return p.then(function(){ return pastas(ah).then(function(L){
      return L.reduce(function(p1, pd){ return p1.then(function(){ return lerJSON(pd, ARQ_INI).then(function(ij){ return artesDe(pd, ij ? {tipo:"ini", id:ij.id, nome:ij.nome || pd.name, ano:ah.name} : null, "ini"); }); }); }, Promise.resolve()); }); }); }, Promise.resolve()); }) : Promise.resolve();
    return a.then(function(){ return B[1] ? pastas(B[1]).then(function(L){ return L.reduce(function(p, pd){ return p.then(function(){ return artesDe(pd, {tipo:"sem", pasta:pd.name}, "sem"); }); }, Promise.resolve()); }) : null; }); })
    .then(function(){ out.sort(function(a, b){ return b.modificado - a.modificado; }); return out; });
}

/* abrir uma arte: da pasta da equipe ou de um arquivo do computador. Devolve {dados, local:{destino, sub}} ou null */
function abrirArte(){
  return new Promise(function(fim){
    var feito = false, L = [];
    var termina = function(v){ feito = true; fechar(); fim(v); };
    var doArquivo = function(file){ file.text().then(JSON.parse).then(function(d){ termina({dados:d, local:null}); }).catch(function(){ var er = document.querySelector("#epp-er"); if(er) er.textContent = "Este arquivo não é uma arte do Designer EP."; }); };
    var m = modal('<h2 id="epp-t">Abrir uma arte guardada</h2><p id="epp-ast">' + (temPasta ? "Procurando as artes na pasta da equipe…" : "Este navegador não lê a pasta direto. Abra o arquivo da arte (termina em .arte-ep.json) pelo botão abaixo.") + '</p>' +
      '<div id="epp-al"></div><div class="epp-er" id="epp-er" role="alert"></div>' +
      '<div class="epp-row"><input type="file" id="epp-af" accept=".json,application/json" style="position:absolute;left:-9999px;width:1px;height:1px" tabindex="-1" aria-hidden="true"><button type="button" id="epp-afb" style="margin-right:auto">Abrir um arquivo do computador</button><button type="button" data-epp-fechar>Cancelar</button></div>', function(m){
        q(m, "#epp-afb").onclick = function(){ q(m, "#epp-af").click(); };
        q(m, "#epp-af").onchange = function(e){ var f = e.target.files && e.target.files[0]; if(f) doArquivo(f); }; });
    new MutationObserver(function(_, ob){ if(!document.body.contains(m)){ ob.disconnect(); if(!feito) fim(null); } }).observe(document.body, {childList:true});
    if(!temPasta) return;
    raiz().then(function(r){ if(!r){ q(m, "#epp-ast").textContent = "Sem acesso à pasta da equipe. Abra o arquivo da arte pelo botão abaixo."; return; }
      return listarArtes(r).then(function(lista){ L = lista; if(!document.body.contains(m)) return;
        var st = q(m, "#epp-ast"), box = q(m, "#epp-al");
        if(!L.length){ st.textContent = "Ainda não há artes guardadas na pasta da equipe (" + r.name + ")."; return; }
        st.textContent = L.length + " arte(s) na pasta da equipe. As mais recentes primeiro.";
        var dt = function(ms){ var d = new Date(ms); return String(d.getDate()).padStart(2, "0") + "/" + String(d.getMonth() + 1).padStart(2, "0") + "/" + d.getFullYear() + " " + String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0"); };
        box.innerHTML = '<input type="text" id="epp-aq" placeholder="Procurar por nome da arte ou da pasta" aria-label="Procurar arte"><div id="epp-alst" style="max-height:52vh;overflow:auto;margin-top:8px"></div>';
        var lst = q(m, "#epp-alst"), aq = q(m, "#epp-aq");
        var pinta = function(){ var t = aq.value.trim().toLowerCase();
          lst.innerHTML = L.map(function(a, i){ var txt = (a.sub + " " + a.pastaNome).toLowerCase(); if(t && txt.indexOf(t) < 0) return "";
            return '<button type="button" data-ai="' + i + '" style="display:block;width:100%;text-align:left;margin:0 0 6px;font-weight:400"><b>' + esc(a.sub) + '</b><br><span class="epp-h" style="display:inline">' + (a.grupo === "ini" ? "Iniciativa: " : "A classificar · ") + esc(a.destino ? (a.destino.nome || a.destino.pasta) : a.pastaNome) + " · " + dt(a.modificado) + "</span></button>"; }).join("") || '<p>Nada encontrado.</p>'; };
        aq.oninput = pinta; pinta();
        lst.onclick = function(e){ var b = e.target.closest("[data-ai]"); if(!b) return; var a = L[+b.dataset.ai];
          a.arquivo.getFile().then(function(f){ return f.text(); }).then(JSON.parse).then(function(d){ termina({dados:d, local:{destino:a.destino, sub:a.sub}}); })
            .catch(function(){ q(m, "#epp-er").textContent = "Não foi possível ler esta arte."; }); };
      }); }).catch(function(e){ var st = document.querySelector("#epp-ast"); if(st) st.textContent = "Não foi possível ler a pasta da equipe (" + (e && e.message || e) + "). Abra o arquivo da arte pelo botão abaixo."; });
  });
}


/* ---------- prévias para o visualizador de aprovação (20/11/2026) ----------
   lst: [{nome, formato, blob}]. Cada imagem vira um JPEG de até 1600 px e sobe para pecas-previas/<id da tarefa>/.
   As prévias antigas da mesma tarefa são trocadas. O caminho fica na tarefa (previas) e o Mutirão mostra “Ver a peça”. */
var BUCKET_PREVIAS = "pecas-previas";
function reduz(blob, max){
  return (window.createImageBitmap ? createImageBitmap(blob) : new Promise(function(res, rej){ var im = new Image(); im.onload = function(){ res(im); }; im.onerror = rej; im.src = URL.createObjectURL(blob); }))
    .then(function(im){ var w = im.width, h = im.height, k = Math.min(1, max / Math.max(w, h)), c = document.createElement("canvas"); c.width = Math.round(w * k); c.height = Math.round(h * k);
      var x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height);
      return new Promise(function(res){ c.toBlob(function(b){ res({blob:b, w:c.width, h:c.height}); }, "image/jpeg", 0.82); }); });
}
function subirPrevias(sb, id, lst){
  if(!lst.length) return Promise.resolve();
  var st = sb.storage.from(BUCKET_PREVIAS), out = [], lote = Date.now().toString(36);
  return st.list(id, {limit:100}).then(function(r){ var velhos = (r.data || []).map(function(f){ return id + "/" + f.name; }); return velhos.length ? st.remove(velhos) : null; }).catch(function(){})
    .then(function(){ return lst.reduce(function(p, a, i){ return p.then(function(){ return reduz(a.blob, 1600).then(function(j){
      var path = id + "/" + lote + "-" + String(i + 1).padStart(2, "0") + "-" + limpaNome(a.nome, 60).normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Za-z0-9._-]+/g, "-").toLowerCase() + ".jpg";
      return st.upload(path, j.blob, {contentType:"image/jpeg", upsert:true}).then(function(r){ if(r.error) throw r.error; out.push({path:path, nome:a.nome, formato:a.formato || a.nome, w:j.w, h:j.h}); }); }); }); }, Promise.resolve()); })
    .then(function(){ return sb.rpc("mutirao_merge_doc", {p_path:"tasks/" + id, p_patch:{previas:out, verLink:"/aprovar/?t=" + id, previasEm:agora()}}); });
}


/* ---------- escolher uma iniciativa do Mutirão (para puxar a ficha) — 20/11/2026 ---------- */
function escolherIniciativa(o){
  o = o || {};
  return new Promise(function(fim){
    var A = window.EPAuth, pronto = false;
    if(!A || !A.sb || !A.user){ alert("Entre com o login da equipe para ver as iniciativas."); fim(null); return; }
    var m = modal('<h2 id="epp-t">' + esc(o.titulo || "Usar a ficha de uma iniciativa") + '</h2><p>Carregando as iniciativas do Mutirão…</p><div class="epp-row"><button type="button" data-epp-fechar>Cancelar</button></div>');
    new MutationObserver(function(_, ob){ if(!document.body.contains(m)){ ob.disconnect(); if(!pronto) fim(null); } }).observe(document.body, {childList:true});
    carrega(A.sb).then(function(C){ if(!document.body.contains(m)) return;
      var L = C.inis.map(function(t){ return {id:t.id, nome:t.nome, ano:anoDe(t), ficha:t.ficha || null, due:t.due}; });
      L.sort(function(a, b){ return (!!b.ficha - !!a.ficha) || String(a.nome).localeCompare(String(b.nome), "pt-BR"); });
      var sa = function(s){ return String(s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, ""); };
      m.querySelector(".epp-bx").innerHTML = '<h2 id="epp-t">' + esc(o.titulo || "Usar a ficha de uma iniciativa") + '</h2><p>' + esc(o.texto || "Os campos da peça são preenchidos com a ficha de divulgação da iniciativa no Mutirão. Iniciativas com ficha aparecem primeiro.") + '</p>' +
        '<input type="text" id="epp-iq" placeholder="Procurar iniciativa" aria-label="Procurar iniciativa"><div id="epp-il" style="max-height:50vh;overflow:auto;margin-top:8px"></div><div class="epp-row"><button type="button" data-epp-fechar>Cancelar</button></div>';
      var lst = q(m, "#epp-il"), iq = q(m, "#epp-iq");
      var pinta = function(){ var tq = sa(iq.value.trim());
        lst.innerHTML = L.map(function(x, i){ if(tq && sa(x.nome).indexOf(tq) < 0) return "";
          return '<button type="button" data-ii="' + i + '" style="display:block;width:100%;text-align:left;margin:0 0 6px;font-weight:400"><b>' + esc(x.nome) + '</b><br><span class="epp-h" style="display:inline">' + (x.ficha ? "com ficha" + (x.ficha.datas ? " · " + esc(x.ficha.datas) : "") : "sem ficha ainda") + " · " + esc(x.ano) + "</span></button>"; }).join("") || "<p>Nada encontrado.</p>"; };
      iq.oninput = pinta; pinta(); iq.focus();
      lst.onclick = function(e){ var b = e.target.closest("[data-ii]"); if(!b) return; pronto = true; var x = L[+b.dataset.ii]; fechar(); fim(x); };
    }).catch(function(e){ m.querySelector(".epp-bx").innerHTML = '<h2 id="epp-t">Não foi possível falar com o Mutirão</h2><p>' + esc(e && e.message || e) + '</p><div class="epp-row"><button type="button" data-epp-fechar>Fechar</button></div>'; });
  });
}


/* ---------- ler da pasta da Escola (20/11/2026): artes de uma iniciativa e arquivos guardados ---------- */
/* PNGs das artes guardadas na pasta da iniciativa (Iniciativas › ano › iniciativa › Artes › <arte>), as mais novas primeiro */
function artesDaIniciativa(ini){
  if(!temPasta) return Promise.resolve({ok:false, motivo:"navegador"});
  return raiz().then(function(r){ if(!r) return {ok:false, motivo:"cancelado"};
    return pastaIniciativa(r, ini, false).then(function(P){ if(!P) return {ok:true, lista:[]};
      return sub0(P.h, "Artes", false).then(function(ad){ if(!ad) return {ok:true, lista:[]}; var out = [];
        return pastas(ad).then(function(SL){ return SL.reduce(function(p, sd){ return p.then(function(){ return filhos(sd).then(function(FL){
          return FL.filter(function(x){ return x.kind === "file" && /\.(png|jpe?g)$/i.test(x.name); }).reduce(function(p2, f){ return p2.then(function(){ return f.getFile().then(function(b){ out.push({arte:sd.name, nome:f.name, arquivo:b, modificado:b.lastModified}); }); }); }, Promise.resolve()); }); }); }, Promise.resolve()); })
          .then(function(){ out.sort(function(a, b){ return b.modificado - a.modificado || a.nome.localeCompare(b.nome); }); return {ok:true, lista:out}; }); }); }); })
    .catch(function(e){ return {ok:false, motivo:"erro", erro:e && e.message || String(e)}; });
}
/* lê um arquivo de texto guardado: caminho = ["Iniciativas", "2026", "Iniciativa", "Mailing", "2026-11-20 Título"], nome = "x-PREVIA.html" */
function lerDaPasta(caminho, nome){
  if(!temPasta) return Promise.resolve(null);
  return raiz().then(function(r){ if(!r) return null;
    return (caminho || []).reduce(function(p, n){ return p.then(function(h){ return h ? sub0(h, n, false) : null; }); }, Promise.resolve(r))
      .then(function(h){ if(!h) return null; return h.getFileHandle(nome).then(function(f){ return f.getFile(); }).then(function(f){ return f.text(); }); }); }).catch(function(){ return null; });
}

window.EPPecas = {spPasta:spPasta, temPasta:temPasta, configurar:configurar, salvar:salvar, enviar:enviar, linkDe:linkDe, fechar:fechar,
  escolherDestino:escolherDestino, guardarArte:guardarArte, abrirArte:abrirArte, nomeDestino:nomeDestino, estadoPasta:estadoPasta, liberarPasta:liberarPasta, raizUrl:RAIZ_URL, escolherIniciativa:escolherIniciativa, artesDaIniciativa:artesDaIniciativa, lerDaPasta:lerDaPasta,
  pastaConfigurada:function(){ return !!lsGet(LS_NOME); }, pastaNome:function(){ return lsGet(LS_NOME); }};
})();
