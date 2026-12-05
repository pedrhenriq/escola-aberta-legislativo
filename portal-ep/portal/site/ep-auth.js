/* Login único do portal de serviços da Escola do Parlamento.
   Usa a mesma conta do Mutirão (projeto credenciamento-ep no Supabase). A sessão fica no navegador e vale
   para todas as páginas deste endereço: quem entrou na capa já chega logado ao Mutirão, ao check-in e ao credenciamento.
   Inclua no <head>, nesta ordem:
     <script src="/mutirao/vendor/supabase.js"></script><script src="/mutirao/config.js"></script><script src="/ep-auth.js"></script>
   Atenção: esta tela organiza o acesso da equipe; o que protege os dados é o banco (login + lista de membros).
   Para trancar também os arquivos (PDF, áudio, imagens), o portal pode ser publicado com a guarda do Netlify
   (portal EP/netlify/edge-functions/guarda.ts): ela lê o cookie "ep_sessao" gravado aqui e manda para /entrar/
   quem não está logado. */
(function(){
  "use strict";
  var CFG = window.MUTIRAO_CONFIG;
  if(!window.supabase || !CFG || !CFG.supabaseUrl) return;            // sem a biblioteca ou a configuração, não bloqueia
  var root = document.documentElement;
  var css = document.createElement("style");
  css.textContent = "html.ep-lock body>*:not(#ep-gate){display:none!important}html.ep-lock body{background:#F6F0E4}" +
    "#ep-gate{position:fixed;inset:0;z-index:99999;display:flex;align-items:center;justify-content:center;padding:20px;background:#F6F0E4;font-family:'Source Sans 3','Segoe UI',Arial,sans-serif;color:#1C2340;overflow:auto}" +
    "#ep-gate .bx{width:100%;max-width:400px;background:#fff;border:1px solid #DCD6C8;border-radius:14px;padding:28px 26px 24px;box-shadow:0 10px 30px rgba(37,51,111,.08)}" +
    "#ep-gate img{height:56px;display:block;margin:0 0 18px}#ep-gate h1{font-family:'Bricolage Grotesque','Source Sans 3',sans-serif;font-size:28px;line-height:1.1;margin:0 0 6px;color:#2E4884;font-weight:800}" +
    "#ep-gate p{margin:0 0 16px;color:#5A6275;font-size:15.5px;line-height:1.45}#ep-gate label{display:block;font-size:13px;font-weight:700;margin:12px 0 4px;color:#1C2340}" +
    "#ep-gate input{width:100%;box-sizing:border-box;font:inherit;font-size:16px;padding:10px 12px;border:1px solid #BDB6A6;border-radius:8px;background:#fff;color:inherit}" +
    "#ep-gate input:focus-visible,#ep-gate button:focus-visible,#ep-gate a:focus-visible{outline:3px solid #EE6052;outline-offset:2px}" +
    "#ep-gate button{margin-top:18px;width:100%;font:inherit;font-size:16px;font-weight:700;padding:12px;border:0;border-radius:8px;background:#2E4884;color:#fff;cursor:pointer;box-shadow:4px 5px 0 #EE6052}#ep-gate button[disabled]{opacity:.6;cursor:default}" +
    "#ep-gate .er{color:#A3261C;font-size:14.5px;min-height:20px;margin-top:10px}#ep-gate .ft{margin:14px 0 0;font-size:13.5px}#ep-gate a{color:#2E4884}";
  (document.head || root).appendChild(css);
  root.classList.add("ep-lock");

  var sb = window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseAnonKey, {auth:{persistSession:true, autoRefreshToken:true}});
  var done, pronto = new Promise(function(r){ done = r; });
  var COOKIE = "ep_sessao";
  function grava(session){ try{ if(!session || !session.access_token) return; var exp = session.expires_at ? Math.max(60, session.expires_at - Math.floor(Date.now() / 1000)) : 3600;
    document.cookie = COOKIE + "=" + session.access_token + "; Path=/; Max-Age=" + exp + "; SameSite=Lax" + (location.protocol === "https:" ? "; Secure" : ""); }catch(e){} }
  function apaga(){ try{ document.cookie = COOKIE + "=; Path=/; Max-Age=0; SameSite=Lax"; }catch(e){} }
  var A = window.EPAuth = {sb:sb, session:null, user:null, nome:"", pronto:pronto,
    sair:function(){ apaga(); return sb.auth.signOut().then(function(){ try{ sessionStorage.removeItem("ep_membro"); }catch(e){} location.href = "/"; }); }};
  sb.auth.onAuthStateChange(function(ev, s){ if(ev === "SIGNED_OUT") apaga(); else if(s && (ev === "TOKEN_REFRESHED" || ev === "SIGNED_IN")){ grava(s); A.session = s; } });
  /* depois do login em /entrar/, volta para a página pedida (só endereços deste site) */
  function destino(){ if(!/^\/entrar\/?$/.test(location.pathname)) return ""; var v = ""; try{ v = new URLSearchParams(location.search).get("volta") || ""; }catch(e){}
    return /^\/(?!\/)[^\s\\]*$/.test(v) && !/^\/entrar/.test(v) ? v : "/"; }
  function esc(s){ return String(s == null ? "" : s).replace(/[&<>"]/g, function(c){ return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]; }); }
  function body(fn){ if(document.body) fn(); else document.addEventListener("DOMContentLoaded", fn); }
  function gate(html){ body(function(){ var g = document.getElementById("ep-gate"); if(!g){ g = document.createElement("div"); g.id = "ep-gate"; document.body.appendChild(g); }
    g.innerHTML = '<div class="bx" role="dialog" aria-modal="true" aria-labelledby="ep-gt"><img src="/ep-logo.svg" alt="Escola do Parlamento">' + html + "</div>"; var f = g.querySelector("input"); if(f) f.focus(); }); }
  function libera(session){
    grava(session); var d = destino(); if(d){ location.replace(d); return; }
    A.session = session; A.user = session.user; A.nome = (session.user.user_metadata && session.user.user_metadata.name) || String(session.user.email || "").split("@")[0];
    body(function(){ var g = document.getElementById("ep-gate"); if(g) g.remove(); });
    root.classList.remove("ep-lock"); done(A);
    try{ document.dispatchEvent(new CustomEvent("ep-auth", {detail:A})); }catch(e){}
  }
  function telaLogin(msg){
    gate('<h1 id="ep-gt">Serviços da Escola do Parlamento</h1><p>Entre com o mesmo e-mail e a mesma senha do Mutirão. Um login só vale para todas as ferramentas.</p>' +
      '<form id="ep-lf" novalidate><label for="ep-em">E-mail</label><input id="ep-em" type="email" autocomplete="username" inputmode="email" required>' +
      '<label for="ep-pw">Senha</label><input id="ep-pw" type="password" autocomplete="current-password" required>' +
      '<button id="ep-bt" type="submit">Entrar</button><div class="er" id="ep-er" role="alert">' + esc(msg || "") + "</div></form>" +
      '<p class="ft">Sem acesso ou esqueceu a senha? Fale com a coordenação da Escola.</p>');
    body(function(){ var f = document.getElementById("ep-lf"); if(!f) return; f.addEventListener("submit", function(e){ e.preventDefault();
      var em = document.getElementById("ep-em").value.trim(), pw = document.getElementById("ep-pw").value, bt = document.getElementById("ep-bt"), er = document.getElementById("ep-er");
      if(!em || !pw){ er.textContent = "Preencha o e-mail e a senha."; return; }
      bt.disabled = true; bt.textContent = "Entrando…"; er.textContent = "";
      sb.auth.signInWithPassword({email:em, password:pw}).then(function(r){
        if(r.error){ bt.disabled = false; bt.textContent = "Entrar"; er.textContent = /invalid/i.test(r.error.message) ? "E-mail ou senha incorretos." : "Não foi possível entrar: " + r.error.message; return; }
        confere(r.data.session);
      }).catch(function(){ bt.disabled = false; bt.textContent = "Entrar"; er.textContent = "Sem conexão com o servidor. Tente de novo."; }); }); });
  }
  function confere(session){
    var u = session.user;
    if(u.user_metadata && u.user_metadata.must_change_password){ gate('<h1 id="ep-gt">Troque a senha provisória</h1><p>Sua conta ainda usa a senha provisória. Abra o Mutirão, defina a senha nova e volte para cá.</p><p class="ft"><a href="/mutirao/">Abrir o Mutirão</a></p>'); return; }
    var ck = null; try{ ck = sessionStorage.getItem("ep_membro"); }catch(e){}
    if(ck === u.id){ libera(session); return; }
    sb.rpc("mutirao_is_member").then(function(r){
      if(r.error || r.data === true){ if(!r.error){ try{ sessionStorage.setItem("ep_membro", u.id); }catch(e){} } libera(session); return; }   // erro de rede não tranca quem já tem sessão
      gate('<h1 id="ep-gt">Conta sem acesso</h1><p>A conta ' + esc(u.email) + ' não está na lista da equipe. Peça a liberação à coordenação da Escola.</p><button type="button" id="ep-out">Sair e entrar com outra conta</button>');
      body(function(){ var b = document.getElementById("ep-out"); if(b) b.onclick = function(){ A.sair(); }; });
    }).catch(function(){ libera(session); });
  }
  sb.auth.getSession().then(function(r){ var s = r && r.data && r.data.session; if(s) confere(s); else telaLogin(); }).catch(function(){ telaLogin(); });
})();
