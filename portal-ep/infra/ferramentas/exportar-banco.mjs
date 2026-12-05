// Cópia de segurança completa de um projeto Supabase, antes de apagá-lo.
// Baixa TODAS as tabelas (JSON, uma por arquivo) e TODOS os arquivos dos buckets do Storage.
// Só lê: não altera nada no banco.
//
// Como rodar (Terminal, nesta pasta):
//   export SUPABASE_URL="https://xxxx.supabase.co"
//   export SUPABASE_SECRET_KEY="sb_secret_..."      (Supabase → Project Settings → API Keys; nunca cole em chat)
//   node exportar-banco.mjs
// Resultado: ../../_Arquivo/backup-supabase-<projeto>-<data>/  (tabelas/, storage/ e usuarios.json)
// BACKUP_DIR=<pasta> troca a pasta de destino (usado pelo backup diário da ep-servidor).
import fs from "node:fs"; import path from "node:path";
const URL_ = (process.env.SUPABASE_URL || "").replace(/\/$/, ""), KEY = process.env.SUPABASE_SECRET_KEY || "";
if (!URL_ || !KEY) { console.error("Defina SUPABASE_URL e SUPABASE_SECRET_KEY antes (veja o topo deste arquivo)."); process.exit(1); }
const H = { apikey: KEY, Authorization: "Bearer " + KEY };
const proj = new URL(URL_).hostname.split(".")[0], dia = new Date().toISOString().slice(0, 10);
const RAIZ = process.env.BACKUP_DIR ? path.resolve(process.env.BACKUP_DIR)
  : path.resolve(path.dirname(new URL(import.meta.url).pathname), "../../_Arquivo", `backup-supabase-${proj}-${dia}`);
fs.mkdirSync(path.join(RAIZ, "tabelas"), { recursive: true }); fs.mkdirSync(path.join(RAIZ, "storage"), { recursive: true });
const resumo = { projeto: proj, data: dia, tabelas: {}, buckets: {} };

// 1. Tabelas: a raiz da API REST descreve todas as tabelas e visões expostas.
const api = await (await fetch(URL_ + "/rest/v1/", { headers: { ...H, Accept: "application/openapi+json" } })).json();
const nomes = Object.keys(api.definitions || {}).sort();
for (const t of nomes) {
  const linhas = []; let de = 0; const LOTE = 1000;
  while (true) {
    const r = await fetch(`${URL_}/rest/v1/${encodeURIComponent(t)}?select=*`, { headers: { ...H, Range: `${de}-${de + LOTE - 1}`, "Range-Unit": "items" } });
    if (!r.ok) { console.log(`  ! ${t}: ${r.status} ${(await r.text()).slice(0, 120)}`); break; }
    const lote = await r.json(); linhas.push(...lote); if (lote.length < LOTE) break; de += LOTE;
  }
  fs.writeFileSync(path.join(RAIZ, "tabelas", t + ".json"), JSON.stringify(linhas, null, 1));
  resumo.tabelas[t] = linhas.length; console.log(`tabela ${t}: ${linhas.length} linhas`);
}

// 2. Storage: lista cada bucket (com subpastas) e baixa os arquivos.
async function lista(bucket, prefixo) {
  const r = await fetch(`${URL_}/storage/v1/object/list/${bucket}`, { method: "POST", headers: { ...H, "Content-Type": "application/json" }, body: JSON.stringify({ prefix: prefixo, limit: 1000, offset: 0 }) });
  const itens = r.ok ? await r.json() : []; let saida = [];
  for (const i of itens) { const p = prefixo ? `${prefixo}/${i.name}` : i.name; if (i.id) saida.push(p); else saida = saida.concat(await lista(bucket, p)); }
  return saida;
}
const buckets = await (await fetch(URL_ + "/storage/v1/bucket", { headers: H })).json();
for (const b of Array.isArray(buckets) ? buckets : []) {
  const arqs = await lista(b.name, ""); resumo.buckets[b.name] = arqs.length;
  for (const a of arqs) {
    const r = await fetch(`${URL_}/storage/v1/object/${b.name}/${a.split("/").map(encodeURIComponent).join("/")}`, { headers: H });
    if (!r.ok) { console.log(`  ! ${b.name}/${a}: ${r.status}`); continue; }
    const dest = path.join(RAIZ, "storage", b.name, a); fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, Buffer.from(await r.arrayBuffer()));
  }
  console.log(`bucket ${b.name}: ${arqs.length} arquivos`);
}
// 3. Contas de login (auth): e-mail, datas e metadados; a API não entrega senhas.
const usuarios = [];
for (let pg = 1; ; pg++) {
  const r = await fetch(`${URL_}/auth/v1/admin/users?page=${pg}&per_page=1000`, { headers: H });
  if (!r.ok) { console.log(`  ! usuarios: ${r.status}`); break; }
  const j = await r.json(); const lote = j.users || []; usuarios.push(...lote); if (lote.length < 1000) break;
}
fs.writeFileSync(path.join(RAIZ, "usuarios.json"), JSON.stringify(usuarios, null, 1));
resumo.usuarios = usuarios.length; console.log(`usuarios: ${usuarios.length}`);

fs.writeFileSync(path.join(RAIZ, "RESUMO.json"), JSON.stringify(resumo, null, 1));
console.log("\nPronto. Cópia em:", RAIZ);
