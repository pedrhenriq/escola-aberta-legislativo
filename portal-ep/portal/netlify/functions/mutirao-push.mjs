// Alertas do Mutirão no celular e no computador (Web Push), sem bibliotecas externas.
//
// Como funciona: todo aviso que cai na Caixa de entrada é uma linha nova em mutirao_docs (col = 'inbox').
// Um gatilho no Supabase (push.sql) chama esta função com o endereço do aviso. A função relê o aviso no banco,
// confere se é recente e se ainda não foi enviado, vê se a pessoa quer esse tipo como alerta e manda para os
// aparelhos que ela ativou. Quem chama não manda nenhum dado além do endereço: tudo é lido de novo no banco.
//
// Variáveis no Netlify (gravadas pelo netlify/push-chaves.mjs e pelo coordenador):
//   VAPID_PUBLIC, VAPID_PRIVATE  — par de chaves dos alertas (gerado uma vez)
//   SUPABASE_SECRET_KEY          — chave secreta do projeto credenciamento-ep (sb_secret_...)
//   VAPID_SUBJECT (opcional)     — contato do remetente; padrão: endereço do portal
import crypto from "node:crypto";

const SUPA = process.env.SUPABASE_URL || "";   // banco único
const SITE = "https://escoladoparlamentosp.netlify.app";
const PADRAO = ["approval_request", "approval_changes", "mention", "assigned"]; // tipos que viram alerta se a pessoa não escolheu
const RECENTE_MS = 15 * 60 * 1000;

// ---------- utilidades ----------
const b64u = buf => Buffer.from(buf).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const deb64u = s => Buffer.from(String(s).replace(/-/g, "+").replace(/_/g, "/"), "base64");
const hmac = (key, data) => crypto.createHmac("sha256", key).update(data).digest();

// ---------- VAPID (RFC 8292) ----------
export function vapidHeader(endpoint, pub, priv, subject) {
  const P = deb64u(pub);
  const key = crypto.createPrivateKey({ key: { kty: "EC", crv: "P-256", d: b64u(deb64u(priv)), x: b64u(P.subarray(1, 33)), y: b64u(P.subarray(33, 65)) }, format: "jwk" });
  const head = b64u(JSON.stringify({ typ: "JWT", alg: "ES256" }));
  const body = b64u(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: subject }));
  const sig = crypto.sign("sha256", Buffer.from(head + "." + body), { key, dsaEncoding: "ieee-p1363" });
  return "vapid t=" + head + "." + body + "." + b64u(sig) + ", k=" + pub;
}

// ---------- cifra do conteúdo (RFC 8291, aes128gcm) ----------
export function cifra(texto, p256dh, auth) {
  const ua = deb64u(p256dh), segredo = deb64u(auth);
  const ecdh = crypto.createECDH("prime256v1"); ecdh.generateKeys();
  const as = ecdh.getPublicKey();
  const comum = ecdh.computeSecret(ua);
  const prkKey = hmac(segredo, comum);
  const ikm = hmac(prkKey, Buffer.concat([Buffer.from("WebPush: info\0"), ua, as, Buffer.from([1])]));
  const salt = crypto.randomBytes(16);
  const prk = hmac(salt, ikm);
  const cek = hmac(prk, Buffer.concat([Buffer.from("Content-Encoding: aes128gcm\0"), Buffer.from([1])])).subarray(0, 16);
  const nonce = hmac(prk, Buffer.concat([Buffer.from("Content-Encoding: nonce\0"), Buffer.from([1])])).subarray(0, 12);
  const c = crypto.createCipheriv("aes-128-gcm", cek, nonce);
  const corpo = Buffer.concat([c.update(Buffer.concat([Buffer.from(texto, "utf8"), Buffer.from([2])])), c.final(), c.getAuthTag()]);
  const rs = Buffer.alloc(4); rs.writeUInt32BE(4096);
  return Buffer.concat([salt, rs, Buffer.from([as.length]), as, corpo]);
}

export async function enviaPush(sub, dados, env, urgente) {
  const corpo = cifra(JSON.stringify(dados), sub.p256dh, sub.auth);
  return fetch(sub.endpoint, {
    method: "POST",
    headers: {
      Authorization: vapidHeader(sub.endpoint, env.VAPID_PUBLIC, env.VAPID_PRIVATE, env.VAPID_SUBJECT || SITE),
      "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream",
      TTL: "86400", Urgency: urgente ? "high" : "normal", Topic: String(dados.tag || "").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 32) || "mutirao",
    },
    body: corpo,
  });
}

// ---------- texto do alerta ----------
const ACAO = {
  assigned: "atribuiu uma tarefa a você", mention: "mencionou você", comment: "comentou numa tarefa que você segue",
  completed: "concluiu uma tarefa que você segue", approval_request: "pediu sua aprovação", approval_approved: "aprovou",
  approval_changes: "pediu ajustes", approval_rejected: "rejeitou", approval_pending: "reabriu o pedido de aprovação",
  unblocked: "liberou uma tarefa sua", status_update: "publicou uma atualização de status", new_request: "enviou um pedido pelo formulário",
  ferias_conflito: "férias de alguém afetam suas tarefas", escala_pedido: "pediu alteração na escala", teste: "",
};
export function montaAlerta(n, quem, task) {
  if (n.kind === "teste") return { title: "Mutirão · alerta de teste", body: "Os alertas estão funcionando neste aparelho.", url: "/mutirao/#caixa-de-entrada" };
  const acao = ACAO[n.kind] || "atualizou uma tarefa";
  const nome = n.taskName || "uma tarefa";
  const snip = n.snippet ? String(n.snippet).replace(/<[^>]+>/g, "").replace(/@\[([^\]]+)\]\([^)]*\)/g, "@$1").slice(0, 140) : "";
  const peca = /^approval_/.test(n.kind) && task && Array.isArray(task.previas) && task.previas.length;
  const url = peca ? "/aprovar/?t=" + encodeURIComponent(n.taskId) : n.taskId ? "/mutirao/#tarefa-" + encodeURIComponent(n.taskId) : "/mutirao/#caixa-de-entrada";
  const titulo = n.kind === "approval_request" ? "Aprovação: " + nome : nome;
  const linha = (quem ? quem + " " : "") + acao;
  return { title: titulo.slice(0, 90), body: (snip ? linha + ": " + snip : linha).slice(0, 220), url };
}

// ---------- banco ----------
function db(env) {
  const k = env.SUPABASE_SECRET_KEY;
  const cab = { apikey: k, "Content-Type": "application/json", Accept: "application/json" };
  if (k && k.startsWith("eyJ")) cab.Authorization = "Bearer " + k; // chave antiga (JWT)
  const q = (metodo, caminho, corpo, prefer) => fetch(SUPA + "/rest/v1/" + caminho, { method: metodo, headers: prefer ? { ...cab, Prefer: prefer } : cab, body: corpo ? JSON.stringify(corpo) : undefined });
  return {
    async doc(path) { const r = await q("GET", "mutirao_docs?select=col,data&path=eq." + encodeURIComponent(path)); if (!r.ok) throw new Error("banco " + r.status); const a = await r.json(); return a[0] || null; },
    async marca(path) { const r = await q("POST", "mutirao_push_log?on_conflict=path", { path }, "resolution=ignore-duplicates,return=representation"); if (!r.ok) throw new Error("registro " + r.status); return (await r.json()).length > 0; },
    async aparelhos(uid) { const r = await q("GET", "mutirao_push?select=endpoint,p256dh,auth&user_id=eq." + encodeURIComponent(uid)); return r.ok ? r.json() : []; },
    async nome(uid) { const r = await q("GET", "mutirao_profiles?select=name&id=eq." + encodeURIComponent(uid)); const a = r.ok ? await r.json() : []; return (a[0] && a[0].name) || ""; },
    apaga(endpoint) { return q("DELETE", "mutirao_push?endpoint=eq." + encodeURIComponent(endpoint)); },
    ok(endpoint) { return q("PATCH", "mutirao_push?endpoint=eq." + encodeURIComponent(endpoint), { ultimo_ok: new Date().toISOString(), falhas: 0 }); },
  };
}

const resp = (status, o) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

export default async (req) => {
  if (req.method !== "POST") return resp(405, { erro: "use POST" });
  const env = process.env;
  if (!env.VAPID_PUBLIC || !env.VAPID_PRIVATE || !env.SUPABASE_SECRET_KEY) return resp(500, { erro: "faltam variáveis no Netlify" });
  let path = "";
  try { path = String((await req.json()).path || ""); } catch { return resp(400, { erro: "corpo inválido" }); }
  if (!/^inbox\/[A-Za-z0-9_-]{4,64}$/.test(path)) return resp(400, { erro: "endereço inválido" });
  const B = db(env);
  const d = await B.doc(path);
  if (!d || d.col !== "inbox") return resp(404, { erro: "aviso não encontrado" });
  const n = d.data || {};
  const quando = Date.parse(n.at || "");
  if (!quando || Math.abs(Date.now() - quando) > RECENTE_MS) return resp(200, { enviado: 0, motivo: "aviso antigo" });
  if (!String(n.to || "").startsWith("u:")) return resp(200, { enviado: 0, motivo: "sem destinatário" });
  const uid = n.to.slice(2);
  if (n.kind !== "teste") {
    const perfil = await B.doc("perfis/" + uid);
    const tipos = perfil && perfil.data && perfil.data.push && Array.isArray(perfil.data.push.kinds) ? perfil.data.push.kinds : PADRAO;
    if (!tipos.includes(n.kind)) return resp(200, { enviado: 0, motivo: "tipo não escolhido" });
  }
  const aparelhos = await B.aparelhos(uid);
  if (!aparelhos.length) return resp(200, { enviado: 0, motivo: "nenhum aparelho" });
  if (!(await B.marca(path))) return resp(200, { enviado: 0, motivo: "já enviado" });
  const quem = n.by && String(n.by).startsWith("u:") ? await B.nome(n.by.slice(2)) : "";
  const task = n.taskId ? ((await B.doc("tasks/" + n.taskId)) || {}).data : null;
  const alerta = { ...montaAlerta(n, quem, task), tag: path.replace("/", "-") };
  let enviado = 0;
  await Promise.all(aparelhos.map(async (s) => {
    try {
      const r = await enviaPush(s, alerta, env, /^approval_request$|^mention$/.test(n.kind));
      if (r.status === 404 || r.status === 410) await B.apaga(s.endpoint);
      else if (r.ok) { enviado++; await B.ok(s.endpoint); }
    } catch {}
  }));
  return resp(200, { enviado });
};
