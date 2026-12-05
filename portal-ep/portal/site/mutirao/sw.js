// Mutirão: guarda a última versão do app para abrir mais rápido e mostrar algo sem rede,
// e mostra os alertas (Web Push) que a função do Netlify manda.
// Os dados (Supabase) nunca ficam no cache: vêm sempre do servidor.
const CACHE = "mutirao-v2";
const APP = ["./", "index.html", "config.js", "push-config.js", "vendor/supabase.js", "manifest.webmanifest", "icones/icone-192.png"];
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(APP)).catch(() => {}).then(() => self.skipWaiting())); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if(e.request.method !== "GET" || u.origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => { const c = r.clone(); caches.open(CACHE).then(k => k.put(e.request, c)); return r; }).catch(() => caches.match(e.request).then(r => r || caches.match("index.html"))));
});

// ---------- alertas ----------
self.addEventListener("push", e => {
  let d = {};
  try{ d = e.data ? e.data.json() : {}; }catch(err){ d = {body: e.data ? e.data.text() : ""}; }
  const titulo = d.title || "Mutirão";
  e.waitUntil(self.registration.showNotification(titulo, {
    body: d.body || "Você tem um aviso novo no Mutirão.",
    icon: "icones/icone-192.png",
    badge: "icones/icone-192.png",
    tag: d.tag || undefined,
    lang: "pt-BR",
    data: {url: d.url || "/mutirao/#caixa-de-entrada"},
  }));
});
self.addEventListener("notificationclick", e => {
  e.notification.close();
  const alvo = new URL((e.notification.data && e.notification.data.url) || "/mutirao/", self.location.origin).href;
  e.waitUntil((async () => {
    const abertas = await self.clients.matchAll({type: "window", includeUncontrolled: true});
    const noMutirao = alvo.includes("/mutirao/");
    for(const c of abertas){
      if(noMutirao && c.url.includes("/mutirao/")){
        try{ await c.focus(); if(c.url !== alvo && "navigate" in c) await c.navigate(alvo); return; }catch(err){}
      }
    }
    return self.clients.openWindow(alvo);
  })());
});
