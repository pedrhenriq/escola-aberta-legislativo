// Gera, UMA VEZ, o par de chaves dos alertas do Mutirão e grava no lugar certo:
//   - a chave PÚBLICA vai para site-ep-netlify/mutirao/push-config.js (é pública mesmo; o navegador precisa dela);
//   - a chave PRIVADA vai só para as variáveis do Netlify (netlify env:set), nunca para a pasta do site.
// Rodar dentro da pasta "portal EP", depois de "netlify link":
//   node netlify/push-chaves.mjs
// Se rodar de novo, ele recusa: chaves novas desligam todos os aparelhos já ativados.
// Para trocar mesmo assim (por exemplo, se a chave privada vazou): node netlify/push-chaves.mjs --trocar
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const raiz = process.cwd();
const destino = path.join(raiz, "site-ep-netlify", "mutirao", "push-config.js");
if (!fs.existsSync(path.join(raiz, "netlify.toml"))) { console.error("Rode este comando dentro da pasta \"portal EP\"."); process.exit(1); }
const jaTem = fs.existsSync(destino) && /vapidPublic:\s*"[A-Za-z0-9_-]{40,}"/.test(fs.readFileSync(destino, "utf8"));
if (jaTem && !process.argv.includes("--trocar")) {
  console.log("As chaves já existem (" + path.relative(raiz, destino) + "). Nada foi mudado.");
  console.log("Para gerar chaves novas e desligar os aparelhos já ativados: node netlify/push-chaves.mjs --trocar");
  process.exit(0);
}
const b64u = b => Buffer.from(b).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const ecdh = crypto.createECDH("prime256v1"); ecdh.generateKeys();
const pub = b64u(ecdh.getPublicKey()), priv = b64u(ecdh.getPrivateKey());

const netlify = args => execFileSync("netlify", args, { stdio: ["ignore", "pipe", "pipe"], encoding: "utf8" });
const falha = e => { console.error("Não consegui gravar as chaves no Netlify. Confira se rodou \"netlify login\" e \"netlify link\".\n" + (e.stderr || e.message)); process.exit(1); };
try { netlify(["env:set", "VAPID_PUBLIC", pub]); } catch (e) { falha(e); }
try { netlify(["env:set", "VAPID_PRIVATE", priv, "--secret"]); }
catch (e) { try { netlify(["env:set", "VAPID_PRIVATE", priv]); } catch (e2) { falha(e2); } } // versões antigas não têm --secret
fs.writeFileSync(destino, "// Chave PÚBLICA dos alertas do Mutirão (gerada por netlify/push-chaves.mjs em " + new Date().toISOString().slice(0, 10) + ").\n// A chave privada fica só nas variáveis do Netlify.\nwindow.MUTIRAO_PUSH = { vapidPublic: \"" + pub + "\" };\n");
console.log("Pronto: chave pública gravada em " + path.relative(raiz, destino) + " e as duas chaves gravadas no Netlify.");
console.log("Falta só a chave secreta do Supabase (se ainda não fez):  netlify env:set SUPABASE_SECRET_KEY <sua chave sb_secret_...>");
