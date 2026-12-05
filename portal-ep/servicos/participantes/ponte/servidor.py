"""Servidor da ponte: painel do histórico (Dashboard App do Chatwoot) + API local.

Rotas (todas pedem ?chave=PAINEL_CHAVE):
  GET  /                    página de início: estado e busca de pessoas
  GET  /painel              página que vai dentro do Chatwoot, ao lado da conversa
  GET  /api/estado          última sincronização
  GET  /api/historico       ?email=  ou  ?contato_id=&email=&telefone=
  GET  /api/busca?q=        busca pessoas por nome, e-mail, telefone ou CPF
  POST /api/vincular        {"contato_id": 12, "email": "x@y"}  liga um contato do Chatwoot a uma pessoa
  POST /api/desvincular     {"contato_id": 12}
  POST /api/sincronizar     dispara a sincronização agora
  POST /api/simular         cria conversas fictícias no Chatwoot (só com dados de exemplo)
"""
import hmac
import json
import os
import threading
import time
import urllib.parse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import acoes
import base
import chatwoot
import engajamento
import importar_mailing
import historico
import importar_planilhas
import xlsx_simples
import config
import limpar
import limpeza
import painel
import nuvem
import perfis
import simular
import sincronizar
import sympla as sympla_mod

PASTA = os.path.dirname(os.path.abspath(__file__))


def _pagina(nome):
    with open(os.path.join(PASTA, "web", nome), "rb") as f:
        return f.read()


def resolve_email(con, contato_id=None, email=None, telefone=None):
    """Acha a pessoa do Sympla para um contato do Chatwoot: vínculo manual > e-mail > telefone."""
    if contato_id:
        e = base.email_do_contato(con, int(contato_id))
        if e:
            return e, "vinculo" if con.execute("SELECT 1 FROM vinculos WHERE chatwoot_contato_id=?",
                                               (int(contato_id),)).fetchone() else "contato"
    email = base.normaliza_email(email)
    if email and con.execute("SELECT 1 FROM pessoas WHERE email=?", (email,)).fetchone():
        return email, "email"
    dig = base.so_digitos(telefone)
    if len(dig) >= 8:
        fim = dig[-8:]
        for r in con.execute("SELECT email, telefone FROM pessoas WHERE telefone IS NOT NULL").fetchall():
            if base.so_digitos(r["telefone"]).endswith(fim):
                return r["email"], "telefone"
    return None, None


def recarrega():
    """Relê o código da ponte (ajustes entram sem reiniciar o contêiner)."""
    import importlib
    if sincronizar.estado.get("rodando"):
        return
    for m in (base, limpeza, perfis, historico, engajamento, painel, nuvem, acoes, importar_mailing, xlsx_simples, importar_planilhas, chatwoot, sympla_mod, sincronizar, simular, limpar):
        importlib.reload(m)


class Manipulador(BaseHTTPRequestHandler):
    server_version = "EP-crm"

    def log_message(self, fmt, *args):
        pass  # silencioso (os dados são pessoais; não registramos URLs)

    # ---- utilidades
    def _params(self):
        return dict(urllib.parse.parse_qsl(urllib.parse.urlparse(self.path).query))

    def _autorizado(self):
        chave = self._params().get("chave") or self.headers.get("X-Chave", "")
        return bool(config.PAINEL_CHAVE) and hmac.compare_digest(chave, config.PAINEL_CHAVE)

    def _envia(self, codigo, corpo, tipo="application/json; charset=utf-8"):
        if not isinstance(corpo, (bytes, bytearray)):
            corpo = json.dumps(corpo, ensure_ascii=False, default=str).encode("utf-8")
        self.send_response(codigo)
        self.send_header("Content-Type", tipo)
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(corpo)))
        self.end_headers()
        self.wfile.write(corpo)

    def _corpo_json(self):
        n = int(self.headers.get("Content-Length") or 0)
        return json.loads(self.rfile.read(n) or b"{}")

    # ---- rotas
    def do_GET(self):
        rota = urllib.parse.urlparse(self.path).path
        if rota == "/saude":
            return self._envia(200, {"ok": True})
        if not self._autorizado():
            return self._envia(403, "Acesso negado: falta a chave do painel (?chave=...).".encode(), "text/plain; charset=utf-8")
        q = self._params()
        if rota in ("/", "/historico"):
            return self._envia(200, _pagina("app.html"), "text/html; charset=utf-8")
        if rota in ("/sincronizacao", "/inicio"):
            return self._envia(200, _pagina("inicio.html"), "text/html; charset=utf-8")
        if rota == "/jsqr.js":         # leitor de QR code (jsQR, licença Apache 2.0), servido localmente
            return self._envia(200, _pagina("jsqr.js"), "application/javascript; charset=utf-8")
        if rota == "/painel":
            return self._envia(200, _pagina("painel.html"), "text/html; charset=utf-8")
        con = historico.conectar()
        try:
            if rota == "/api/filtros":
                return self._envia(200, historico.filtros(con))
            if rota == "/api/pessoas":
                return self._envia(200, engajamento.lista(con, q))
            if rota == "/api/pessoas/resumo":
                return self._envia(200, engajamento.resumo_filtro(con, q))
            if rota == "/api/nuvem":
                return self._envia(200, nuvem.estado(con))
            if rota == "/api/checkin":
                r = historico.checkin_lista(con, q.get("evento", ""), q.get("encontro") or None)
                return self._envia(200 if r else 404, r or {"erro": "atividade não encontrada"})
            if rota == "/api/painel":
                return self._envia(200, painel.dados(con, q))
            if rota == "/api/painel/opcoes":
                return self._envia(200, painel.opcoes(con))
            if rota == "/api/limpeza":
                return self._envia(200, engajamento.limpeza_painel(con, int(q.get("pagina") or 1)))
            if rota == "/api/grupos":
                return self._envia(200, engajamento.grupos(con, q))
            if rota == "/api/pessoas.csv":
                corpo = engajamento.exportar_csv(con, q)
                self.send_response(200)
                self.send_header("Content-Type", "text/csv; charset=utf-8")
                self.send_header("Content-Disposition", 'attachment; filename="participantes-ep.csv"')
                self.send_header("Content-Length", str(len(corpo)))
                self.end_headers()
                return self.wfile.write(corpo)
            if rota == "/api/importacoes":
                return self._envia(200, [dict(r) for r in con.execute(
                    "SELECT * FROM importacoes ORDER BY importado_em DESC LIMIT 40")] if con.execute(
                    "SELECT 1 FROM sqlite_master WHERE name='importacoes'").fetchone() else [])
            if rota == "/api/ficha":
                f = historico.ficha(con, q.get("email"))
                return self._envia(200 if f else 404, f or {"erro": "pessoa não encontrada"})
            if rota == "/api/atividades":
                lista = historico.lista_atividades(con, q.get("q", ""), q.get("tipo", ""), q.get("ano", ""),
                                                   q.get("eixo", ""), q.get("modalidade", ""),
                                                   q.get("publico", ""), q.get("programa", ""), q.get("dia", ""),
                                                   q.get("turno", ""), q.get("quando", ""))
                contas = painel.por_evento(con)
                for a in lista:
                    v, cd, pr = contas.get(a["id"], (0, 0, 0))
                    a["validas"] = v
                    a["presenca_pct"] = round(100 * pr / cd, 1) if cd else None
                    a["com_registro"], a["presentes"] = cd, pr
                if q.get("quando") == "realizadas":       # como no painel: só atividades que tiveram inscrição válida
                    lista = [a for a in lista if a["validas"]]
                return self._envia(200, lista)
            if rota == "/api/atividade":
                a = historico.atividade(con, q.get("id"))
                return self._envia(200 if a else 404, a or {"erro": "atividade não encontrada"})
            if rota == "/api/estado":
                ult = con.execute("SELECT * FROM sincronizacoes ORDER BY id DESC LIMIT 5").fetchall()
                tot = {t: con.execute(f"SELECT COUNT(*) FROM {t}").fetchone()[0]
                       for t in ("pessoas", "eventos", "inscricoes", "vinculos")}
                return self._envia(200, {"agora": sincronizar.estado, "totais": tot,
                                         "exemplo": config.SYMPLA_EXEMPLO,
                                         "chatwoot": chatwoot.configurado(),
                                         "historico": [dict(r) for r in ult]})
            if rota == "/api/historico":
                email, origem = resolve_email(con, q.get("contato_id"), q.get("email"), q.get("telefone"))
                if not email:
                    return self._envia(200, {"encontrado": False})
                h = base.historico(con, email)
                h.update(encontrado=True, origem=origem)
                return self._envia(200, h)
            if rota == "/api/busca":
                return self._envia(200, base.busca(con, q.get("q")))
            return self._envia(404, {"erro": "rota não encontrada"})
        finally:
            con.close()

    def do_POST(self):
        rota = urllib.parse.urlparse(self.path).path
        if not self._autorizado():
            return self._envia(403, {"erro": "acesso negado"})
        if rota == "/api/sincronizar":
            recarrega()
            threading.Thread(target=_sincroniza_e_perfis, daemon=True).start()
            return self._envia(202, {"ok": True, "mensagem": "Sincronização iniciada"})
        if rota == "/api/importar":
            recarrega()
            try:
                r = importar_planilhas.importar_pasta()
                con = historico.conectar()
                try:
                    r["perfis"] = historico.recalcular_perfis(con)
                finally:
                    con.close()
                return self._envia(200, r)
            except Exception as e:
                return self._envia(500, {"ok": False, "mensagem": f"{type(e).__name__}: {e}"})
        if rota in ("/api/importar/sympla", "/api/importar/mailing"):
            recarrega()
            try:
                n = int(self.headers.get("Content-Length") or 0)
                if n <= 0 or n > 60 * 1024 * 1024:
                    return self._envia(400, {"ok": False, "mensagem": "arquivo vazio ou grande demais (máx. 60 MB)"})
                conteudo = self.rfile.read(n)
                nome = os.path.basename(urllib.parse.unquote(self.headers.get("X-Arquivo") or "planilha.xlsx"))
                if rota.endswith("sympla"):
                    r = {"itens": importar_planilhas.importar_envio(nome, conteudo)}
                else:
                    r = {"itens": [importar_mailing.importar_envio(nome, conteudo)]}
                con = historico.conectar()
                try:
                    r["perfis"] = historico.recalcular_perfis(con)
                finally:
                    con.close()
                return self._envia(200, {"ok": True, **r})
            except Exception as e:
                return self._envia(400, {"ok": False, "mensagem": f"{e}"})
        if rota == "/api/limpar-exemplo":
            try:
                return self._envia(200, limpar.limpar())
            except Exception as e:
                return self._envia(500, {"ok": False, "mensagem": str(e)})
        if rota == "/api/simular":
            try:
                return self._envia(200, simular.simular())
            except Exception as e:
                return self._envia(500, {"ok": False, "mensagem": str(e)})
        dados = self._corpo_json()
        con = historico.conectar()
        try:
            codigo, resposta = acoes.executar(con, rota, dados)
            return self._envia(codigo, resposta)
        finally:
            con.close()


def _espera_chatwoot(limite=180):
    import urllib.request
    fim = time.time() + limite
    while time.time() < fim:
        try:
            urllib.request.urlopen(config.CHATWOOT_URL + "/api", timeout=5)
            return
        except Exception:
            time.sleep(5)


def _sincroniza_e_perfis():
    sincronizar.sincronizar()
    con = historico.conectar()
    try:
        historico.recalcular_perfis(con)
    finally:
        con.close()


def ciclo():
    time.sleep(5)
    if chatwoot.configurado():
        _espera_chatwoot()
    while True:
        try:
            _sincroniza_e_perfis()
        except Exception as e:
            print("Falha na sincronização:", e)
        time.sleep(max(5, config.SYNC_INTERVALO_MIN) * 60)


if __name__ == "__main__":
    base.conectar().close()
    if os.environ.get("SEM_CICLO") != "1":
        threading.Thread(target=ciclo, daemon=True).start()
        threading.Thread(target=nuvem.laco, daemon=True).start()
    print(f"Ponte EP-crm na porta {config.PORTA} — fonte: {'EXEMPLO' if config.SYMPLA_EXEMPLO else 'Sympla'}")
    ThreadingHTTPServer(("0.0.0.0", config.PORTA), Manipulador).serve_forever()
