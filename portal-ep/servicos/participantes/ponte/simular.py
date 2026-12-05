"""Cria conversas FICTÍCIAS no Chatwoot para testar o fluxo de atendimento.

Usa uma caixa de entrada do tipo API chamada "Simulador (testes)" e cria três situações:
  1. pessoa já inscrita escrevendo por e-mail  -> o painel acha pelo e-mail
  2. mensagem "de Instagram", sem e-mail        -> o painel pede o vínculo manual
  3. pessoa que nunca se inscreveu              -> o painel mostra que não há histórico
Só roda com SYMPLA_EXEMPLO=1 (para não misturar com dados reais).
"""
import chatwoot
import config

NOME_CAIXA = "Simulador (testes)"

CENAS = [
    {"nome": "Ana Ribeiro Lopes", "email": "ana.ribeiro@exemplo.com",
     "msg": "Olá! Fiz o curso de Orçamento Público e não recebi o certificado. Vocês podem reenviar?"},
    {"nome": "carla.menezes (Instagram)", "instagram": "carla.menezes",
     "msg": "Oi! Vai ter turma nova do curso de Processo Legislativo? Quero me inscrever 🙂"},
    {"nome": "Rafael Duarte", "email": "rafael.duarte@exemplo.com",
     "msg": "Bom dia, gostaria de saber como participar das atividades da Escola do Parlamento."},
]


def _caixa_simulador():
    caixas = chatwoot._req("GET", "/inboxes")
    for c in caixas.get("payload", []):
        if c.get("name") == NOME_CAIXA:
            return c["id"]
    nova = chatwoot._req("POST", "/inboxes", {"name": NOME_CAIXA, "channel": {"type": "api"}})
    return nova["id"]


def _contato(cena, inbox_id):
    if cena.get("email"):
        existente = chatwoot.busca_por_email(cena["email"])
    else:
        achados = chatwoot._req("GET", "/contacts/search", params={"q": cena["nome"]}).get("payload", [])
        existente = next((c for c in achados if c.get("name") == cena["nome"]), None)
    if existente:
        cid = existente["id"]
    else:
        corpo = {"name": cena["nome"], "inbox_id": inbox_id}
        if cena.get("email"):
            corpo["email"] = cena["email"]
        if cena.get("instagram"):
            corpo["additional_attributes"] = {"social_profiles": {"instagram": cena["instagram"]},
                                              "description": "Contato fictício (simulação de Instagram)"}
        cid = chatwoot._contato_de(chatwoot._req("POST", "/contacts", corpo))["id"]
    ci = chatwoot._req("POST", f"/contacts/{cid}/contact_inboxes", {"inbox_id": inbox_id})
    return cid, ci.get("source_id") or ci.get("payload", {}).get("source_id")


def simular():
    if not config.SYMPLA_EXEMPLO:
        return {"ok": False, "mensagem": "Simulação desligada: a ponte está com dados reais (SYMPLA_EXEMPLO=0)."}
    if not chatwoot.configurado():
        return {"ok": False, "mensagem": "Falta o CHATWOOT_API_TOKEN no .env."}
    inbox_id = _caixa_simulador()
    feitas = []
    for cena in CENAS:
        cid, source_id = _contato(cena, inbox_id)
        conv = chatwoot._req("POST", "/conversations",
                             {"source_id": source_id, "inbox_id": inbox_id, "contact_id": cid})
        chatwoot._req("POST", f"/conversations/{conv['id']}/messages",
                      {"content": cena["msg"], "message_type": "incoming"})
        feitas.append(cena["nome"])
    return {"ok": True, "mensagem": "Conversas de teste criadas: " + ", ".join(feitas)}


if __name__ == "__main__":
    print(simular())
