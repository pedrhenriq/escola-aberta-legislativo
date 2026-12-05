// Função "mutirao-ia" — IA dentro do Mutirão (Escola do Parlamento)
// Roda no Supabase (Edge Functions). A chave da Claude fica no segredo ANTHROPIC_API_KEY,
// nunca na página. Só atende quem está logado E liberado no Mutirão.
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (o: unknown, status = 200) =>
  new Response(JSON.stringify(o), { status, headers: { ...cors, "Content-Type": "application/json" } });

const SYSTEM = `Você é o assistente do Mutirão, o gerenciador de tarefas da equipe da Escola do Parlamento da Câmara Municipal de São Paulo.
Siga à risca as instruções que vêm na mensagem: elas dizem o formato da resposta (um bloco csv de atualizações) e as regras de interpretação.
Trabalhe só com o que está no pedido, no material e na referência. Não invente tarefas, pessoas, datas ou ids.
Responda em português. Se o pedido não tiver relação com o trabalho da equipe no Mutirão, diga isso em uma frase.`;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ erro: "Use POST." }, 405);
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
    const srv = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const auth = req.headers.get("Authorization") || "";

    // 1. quem está pedindo
    const ub = createClient(url, anon, { global: { headers: { Authorization: auth } } });
    const { data: u } = await ub.auth.getUser();
    const user = u?.user;
    if (!user) return json({ erro: "Sua sessão expirou. Entre no Mutirão de novo." }, 401);
    const { data: member } = await ub.rpc("mutirao_is_member");
    if (member !== true) return json({ erro: "Seu e-mail não está liberado no Mutirão." }, 403);

    const adm = createClient(url, srv);
    const { data: meta } = await adm.from("mutirao_docs").select("data").eq("path", "meta/ep").maybeSingle();
    const cfg = (meta?.data || {}) as Record<string, unknown>;
    const modo = String(cfg.iaModo || "colar");
    const body = await req.json().catch(() => ({}));

    // 2. uso do mês (só administração)
    if (body.acao === "uso") {
      const { data: isAdm } = await ub.rpc("mutirao_is_admin");
      if (isAdm !== true) return json({ erro: "Só a administração vê o uso." }, 403);
      const ini = new Date(); ini.setUTCDate(1); ini.setUTCHours(0, 0, 0, 0);
      const { data: rows } = await adm.from("mutirao_ia_log").select("email,in_tok,out_tok,ok,at").gte("at", ini.toISOString());
      return json({ desde: ini.toISOString(), rows: rows || [] });
    }

    // 3. pedido
    if (!["servidor", "ambos"].includes(modo)) return json({ erro: "A IA dentro do Mutirão está desligada nas configurações." }, 403);
    const key = Deno.env.get("ANTHROPIC_API_KEY");
    if (!key) return json({ erro: "A chave da IA ainda não foi configurada no Supabase." }, 503);
    const prompt = String(body.prompt || "");
    if (!prompt.trim()) return json({ erro: "O pedido veio vazio." }, 400);
    if (prompt.length > 600000) return json({ erro: "O material é grande demais para um pedido só. Divida em partes." }, 413);

    const lim = Number(cfg.iaLimiteDia) || 30;
    const since = new Date(Date.now() - 864e5).toISOString();
    const { count } = await adm.from("mutirao_ia_log").select("id", { count: "exact", head: true }).eq("user_id", user.id).gte("at", since);
    if ((count || 0) >= lim) return json({ erro: `Você chegou ao limite de ${lim} pedidos em 24 horas.` }, 429);

    const model = Deno.env.get("IA_MODELO") || "claude-sonnet-5-5";
    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({ model, max_tokens: 8000, system: SYSTEM, messages: [{ role: "user", content: prompt }] }),
    });
    const j = await r.json().catch(() => ({}));
    await adm.from("mutirao_ia_log").insert({
      user_id: user.id, email: user.email, modelo: model, ok: r.ok,
      in_tok: j?.usage?.input_tokens || 0, out_tok: j?.usage?.output_tokens || 0,
    });
    if (!r.ok) return json({ erro: "A IA respondeu com erro: " + (j?.error?.message || r.status) }, 502);
    const text = (j.content || []).filter((c: { type: string }) => c.type === "text").map((c: { text: string }) => c.text).join("\n");
    return json({ text, modelo: model, usage: j.usage });
  } catch (e) {
    return json({ erro: String((e as Error)?.message || e) }, 500);
  }
});
