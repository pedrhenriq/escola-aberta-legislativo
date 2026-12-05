"""Remove os dados FICTÍCIOS de exemplo (base local e Chatwoot) antes da carga real.
Apaga apenas: e-mails @exemplo.com, eventos do arquivo de exemplo, o contato
'carla.menezes (Instagram)' do simulador e a caixa 'Simulador (testes)'."""
import json
import os

import base
import chatwoot
import simular

PASTA = os.path.join(os.path.dirname(__file__), "dados_exemplo")


def _ids_eventos_exemplo():
    with open(os.path.join(PASTA, "eventos.json"), encoding="utf-8") as f:
        return [str(e["id"]) for e in json.load(f)["data"]]


def limpar():
    rel = {"base": 0, "contatos": 0, "caixa": False}
    con = base.conectar()
    evs = _ids_eventos_exemplo()
    marca = ",".join("?" * len(evs))
    rel["base"] = con.execute("DELETE FROM inscricoes WHERE email LIKE '%@exemplo.com' OR evento_id IN (" + marca + ")", evs).rowcount
    con.execute("DELETE FROM vinculos WHERE email LIKE '%@exemplo.com'")
    con.execute("DELETE FROM pessoas WHERE email LIKE '%@exemplo.com'")
    con.execute("DELETE FROM eventos WHERE id IN (" + marca + ")", evs)
    con.commit()
    con.close()
    if chatwoot.configurado():
        alvos = {}
        for termo in ["exemplo.com"] + [c["nome"] for c in simular.CENAS if not c.get("email")]:
            pagina = 1
            while True:
                r = chatwoot._req("GET", "/contacts/search", params={"q": termo, "page": pagina}).get("payload", [])
                if not r:
                    break
                for c in r:
                    email = (c.get("email") or "").lower()
                    if email.endswith("@exemplo.com") or c.get("name") in [x["nome"] for x in simular.CENAS]:
                        alvos[c["id"]] = c
                pagina += 1
                if pagina > 50:
                    break
        for cid in alvos:
            chatwoot._req("DELETE", f"/contacts/{cid}")
        rel["contatos"] = len(alvos)
        for cx in chatwoot._req("GET", "/inboxes").get("payload", []):
            if cx.get("name") == simular.NOME_CAIXA:
                chatwoot._req("DELETE", f"/inboxes/{cx['id']}")
                rel["caixa"] = True
    return {"ok": True, "mensagem": f"Removidos: {rel['base']} inscrições fictícias da base, {rel['contatos']} contatos fictícios do Chatwoot" + (", caixa do simulador" if rel["caixa"] else "")}


if __name__ == "__main__":
    print(limpar())
