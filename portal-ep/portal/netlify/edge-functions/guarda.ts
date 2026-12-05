// Guarda do portal de serviços da Escola do Parlamento.
// Roda no Netlify antes de entregar qualquer arquivo: quem não tem uma sessão válida da equipe
// (o mesmo login do Mutirão) é mandado para /entrar/. Assim ficam trancados também os PDFs, áudios e imagens.
// A sessão vem do cookie "ep_sessao", gravado pelo /ep-auth.js depois do login.
// Só funciona quando o site é publicado pela linha de comando do Netlify (netlify deploy), não pelo arrastar e soltar.
import type { Config, Context } from "https://edge.netlify.com";

// Endereço e chave pública vêm do ambiente do Netlify (SUPABASE_URL e SUPABASE_ANON_KEY).
// Nunca coloque aqui a chave secreta (sb_secret_...).
const SUPA = Deno.env.get("SUPABASE_URL") || "";
const CHAVE = Deno.env.get("SUPABASE_ANON_KEY") || "";

// Endereços que abrem sem login: a tela de entrar e o que ela precisa para funcionar.
const LIVRES = [/^\/entrar(\/|$)/, /^\/certificado(\/|$)/, /^\/descadastro(\/|$)/, /^\/avaliacao(\/|$)/, /^\/ep-auth\.js$/, /^\/ep-logo\.svg$/, /^\/robots\.txt$/, /^\/404\.html$/,
  /^\/mutirao\/vendor\/supabase\.js$/, /^\/mutirao\/config\.js$/, /^\/mutirao\/(manifest\.webmanifest|sw\.js)$/, /^\/mutirao\/icones\//,
  // chamada pelo próprio banco (gatilho do push.sql), sem login; a função relê tudo no banco e só manda alertas de avisos reais e recentes
  /^\/\.netlify\/functions\/mutirao-push$/];

const cache = new Map<string, number>(); // token -> válido até (ms)

function expira(token: string): number {
  try { const p = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))); return (p.exp || 0) * 1000; } catch { return 0; }
}

async function valido(token: string): Promise<boolean> {
  const agora = Date.now(), ate = cache.get(token);
  if (ate && ate > agora) return true;
  const exp = expira(token);
  if (!exp || exp <= agora) return false;
  const h = { apikey: CHAVE, Authorization: "Bearer " + token, "Content-Type": "application/json" };
  try {
    const u = await fetch(SUPA + "/auth/v1/user", { headers: h });
    if (!u.ok) return false;
    const m = await fetch(SUPA + "/rest/v1/rpc/mutirao_is_member", { method: "POST", headers: h, body: "{}" });
    if (!m.ok || (await m.json()) !== true) return false;
  } catch { return false; }
  if (cache.size > 500) cache.clear();
  cache.set(token, Math.min(exp, agora + 10 * 60 * 1000));
  return true;
}

export default async (req: Request, ctx: Context) => {
  const url = new URL(req.url);
  if (LIVRES.some((r) => r.test(url.pathname))) return;
  const token = ctx.cookies.get("ep_sessao");
  if (token && (await valido(token))) return;
  const html = req.method === "GET" && (req.headers.get("accept") || "").includes("text/html");
  if (html) return Response.redirect(new URL("/entrar/?volta=" + encodeURIComponent(url.pathname + url.search), url), 302);
  return new Response("Acesso restrito à equipe da Escola do Parlamento.", { status: 401, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });
};

export const config: Config = { path: "/*" };
