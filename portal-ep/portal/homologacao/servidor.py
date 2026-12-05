#!/usr/bin/env python3
"""Homologação do portal da Escola do Parlamento.
Serve a pasta site-ep-netlify em http://localhost:8090, como o Netlify faria:
segue o arquivo _redirects, mostra a 404.html e não guarda cache (o que você
muda na pasta aparece ao recarregar a página). Para parar: feche a janela do Terminal."""
import http.server, os, re, sys, webbrowser, threading, urllib.parse

PORTA = 8090
AQUI = os.path.dirname(os.path.abspath(__file__))
SITE = os.path.join(os.path.dirname(AQUI), "site-ep-netlify")
# Neste snapshot a pasta publicada é portal/site. site-ep-netlify não veio no commit.
if not os.path.isdir(SITE):
    SITE = os.path.join(os.path.dirname(AQUI), "site")

def regras():
    out = []
    try:
        for linha in open(os.path.join(SITE, "_redirects"), encoding="utf-8"):
            linha = linha.strip()
            if not linha or linha.startswith("#"): continue
            p = linha.split()
            if len(p) >= 2: out.append((p[0], p[1], int(p[2]) if len(p) > 2 and p[2].isdigit() else 301))
    except FileNotFoundError: pass
    return out

class H(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k): super().__init__(*a, directory=SITE, **k)
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()
    def log_message(self, fmt, *args): pass
    def _redirecionar(self):
        cam = urllib.parse.urlsplit(self.path).path
        if os.path.isfile(os.path.join(SITE, cam.lstrip("/"))) and not cam.endswith("/"): return False
        for de, para, cod in regras():
            if de.endswith("/*"):
                base = de[:-2]
                if cam == base or cam.startswith(base + "/"):
                    resto = cam[len(base) + 1:] if cam.startswith(base + "/") else ""
                    destino = para.replace(":splat", resto)
                else: continue
            elif cam != de: continue
            else: destino = para
            if destino.rstrip("/") == cam.rstrip("/") and destino.endswith("/") == cam.endswith("/"): continue
            if cod == 200: self.path = destino; return False
            self.send_response(cod); self.send_header("Location", destino); self.end_headers(); return True
        return False
    def _mutirao_teste(self):
        """/mutirao-teste/ = o Mutirão em modo de teste: dados fictícios, só neste navegador, sem banco."""
        cam = urllib.parse.urlsplit(self.path).path
        if cam == "/mutirao-teste":
            self.send_response(301); self.send_header("Location", "/mutirao-teste/"); self.end_headers(); return True
        if not cam.startswith("/mutirao-teste/"): return False
        resto = cam[len("/mutirao-teste/"):] or "index.html"
        if resto == "config.js":
            corpo = b'window.MUTIRAO_MODE = "demo"; window.MUTIRAO_EP = true; window.MUTIRAO_CONFIG = {};\n'
            self.send_response(200); self.send_header("Content-Type", "text/javascript; charset=utf-8"); self.send_header("Content-Length", str(len(corpo))); self.end_headers(); self.wfile.write(corpo); return True
        self.path = "/mutirao/" + resto
        return False
    def do_GET(self):
        if self._mutirao_teste(): return
        if self._redirecionar(): return
        cam = urllib.parse.urlsplit(self.path).path
        alvo = os.path.join(SITE, cam.lstrip("/"))
        if not os.path.exists(alvo) and os.path.exists(os.path.join(SITE, "404.html")):
            corpo = open(os.path.join(SITE, "404.html"), "rb").read()
            self.send_response(404); self.send_header("Content-Type", "text/html; charset=utf-8"); self.send_header("Content-Length", str(len(corpo))); self.end_headers(); self.wfile.write(corpo); return
        super().do_GET()
    def do_HEAD(self):
        if self._redirecionar(): return
        super().do_HEAD()

if __name__ == "__main__":
    if not os.path.isdir(SITE): sys.exit("Não encontrei a pasta site-ep-netlify ao lado da pasta homologacao.")
    http.server.ThreadingHTTPServer.allow_reuse_address = True
    try: srv = http.server.ThreadingHTTPServer(("127.0.0.1", PORTA), H)
    except OSError: sys.exit(f"A porta {PORTA} já está em uso: a homologação provavelmente já está aberta em http://localhost:{PORTA}")
    url = f"http://localhost:{PORTA}/"
    print(f"Homologação do portal no ar: {url}\nPasta: {SITE}\nPara parar, feche esta janela.")
    threading.Timer(0.8, lambda: webbrowser.open(url)).start()
    try: srv.serve_forever()
    except KeyboardInterrupt: pass
