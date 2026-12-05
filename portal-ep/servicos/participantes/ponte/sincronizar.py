"""Sincronização: Sympla -> base local -> Chatwoot.

Rodar à mão:  python sincronizar.py
(o servidor.py também chama isto de tempos em tempos)
"""
import datetime
import json
import threading
import time

import base
import chatwoot
import historico
import config
import sympla

_trava = threading.Lock()
estado = {"rodando": False, "ultima": None, "mensagem": "Ainda não sincronizado"}


_BRASILIA = datetime.timezone(datetime.timedelta(hours=-3))  # sem horário de verão desde 2019


def _agora():
    return datetime.datetime.now(_BRASILIA).strftime("%Y-%m-%d %H:%M:%S")


def atributos_da_pessoa(h):
    r = h["resumo"]
    ult = h["atividades"][0] if h["atividades"] else None
    tipos = ", ".join(f"{t} ({n})" for t, n in sorted(r["por_tipo"].items(), key=lambda x: -x[1]))
    return {
        "sympla_inscricoes": r["inscricoes"],
        "sympla_presencas": r["presencas"],
        "sympla_ultima_atividade": (f"{ult['evento']} ({(ult.get('inicio') or '')[:10]})" if ult else ""),
        "sympla_tipos": tipos,
    }


def sincronizar(log=print):
    if not _trava.acquire(blocking=False):
        return {"ok": False, "mensagem": "Já há uma sincronização em andamento"}
    estado["rodando"] = True
    con = historico.conectar()
    inicio = _agora()
    n_ev = n_insc = n_cw = 0
    erro = None
    try:
        fonte = "dados de EXEMPLO" if config.SYMPLA_EXEMPLO else "API do Sympla"
        log(f"[{inicio}] Lendo eventos ({fonte})...")
        todos = sympla.eventos()
        # só eventos publicados e não cancelados (rascunhos e cancelados ficam de fora)
        ignorar = [base.sem_acento(x) for x in base._carrega_tipos().get("ignorar", [])]
        evs = [e for e in todos if str(e.get("published", 1)) in ("1", "True", "true")
               and str(e.get("cancelled", 0)) not in ("1", "True", "true")
               and not any(x in base.sem_acento(e.get("name", "")) for x in ignorar)]
        if not config.SYMPLA_EXEMPLO:
            manter = {str(e["id"]) for e in evs}
            fora = [r[0] for r in con.execute("SELECT id FROM eventos WHERE COALESCE(origem,'sympla')='sympla'")
                    if r[0] not in manter]
            for eid in fora:
                con.execute("DELETE FROM inscricoes WHERE evento_id=?", (eid,))
                con.execute("DELETE FROM eventos WHERE id=?", (eid,))
            con.commit()
            log(f"  {len(todos)} eventos na conta; {len(evs)} publicados e não cancelados; {len(fora)} removidos da base")
        tocados = set()
        diag = {"eventos_api": len(todos), "eventos_validos": len(evs), "por_evento": [], "paginacao_eventos": sympla.ultima_paginacao.get("/events")}
        estado["diagnostico"] = diag
        for ev in evs:
            base.grava_evento(con, ev)
            n_ev += 1
            pedidos_ev = sympla.pedidos(ev["id"])
            status = {str(p["id"]): p.get("order_status") for p in pedidos_ev}
            if con.execute("SELECT 1 FROM inscricoes WHERE evento_id=? AND id LIKE 'pl-%' LIMIT 1", (str(ev["id"]),)).fetchone():
                diag["por_evento"].append({"id": ev["id"], "nome": (ev.get("name") or "")[:60], "fonte": "planilha"})
                continue  # inscrições desta atividade vêm da planilha exportada do painel
            parts = sympla.participantes(ev["id"])
            via_pedidos = False
            if not parts and pedidos_ev:
                # o Sympla não devolve participantes de alguns eventos antigos: usa quem fez o pedido
                via_pedidos = True
                parts = [{"id": f"pedido-{o['id']}", "event_id": ev["id"], "order_id": o["id"],
                          "first_name": o.get("buyer_first_name"), "last_name": o.get("buyer_last_name"),
                          "email": o.get("buyer_email"), "ticket_name": "Inscrição (dados do pedido)",
                          "ticket_created_at": o.get("order_date"), "custom_form": o.get("custom_form") or []}
                         for o in pedidos_ev]
            sem_email = sum(1 for p in parts if not (p.get("email") or "").strip())
            diag["por_evento"].append({"id": ev["id"], "nome": (ev.get("name") or "")[:60], "inicio": ev.get("start_date"),
                                       "publicado": ev.get("published"), "cancelado": ev.get("cancelled"),
                                       "pedidos": len(pedidos_ev), "participantes": len(parts), "sem_email": sem_email,
                                       "via_pedidos": via_pedidos,
                                       "chaves_pedido": sorted(pedidos_ev[0].keys()) if pedidos_ev else None,
                                       "pag_participantes": sympla.ultima_paginacao.get(f"/events/{ev['id']}/participants")})
            for p in parts:
                p.setdefault("event_id", ev["id"])
                email = base.grava_participante(con, p, status)
                if email:
                    tocados.add(email)
                    n_insc += 1
            con.commit()
            log(f"  · {ev.get('name')}: ok")

        if chatwoot.configurado():
            log("Atualizando contatos no Chatwoot...")
            chatwoot.garante_atributos()
            try:
                chatwoot.garante_painel(f"{config.PAINEL_URL_PUBLICA}/painel?chave={config.PAINEL_CHAVE}")
            except chatwoot.ErroChatwoot as e:
                log(f"  aviso: não consegui cadastrar o painel: {e}")
            pendentes = 0
            for email in sorted(tocados):
                h = base.historico(con, email)
                p = h["pessoa"]
                attrs = atributos_da_pessoa(h)
                assinatura = json.dumps(attrs, sort_keys=True, ensure_ascii=False)
                if p["chatwoot_contato_id"] and p.get("chatwoot_atributos") == assinatura:
                    continue  # nada mudou para esta pessoa desde a última vez
                cid = chatwoot.upsert_contato(email, p["nome"], p["telefone"], attrs, p["chatwoot_contato_id"])
                if cid:
                    con.execute("UPDATE pessoas SET chatwoot_contato_id=?, chatwoot_atributos=? WHERE email=?",
                                (cid, assinatura, email))
                    n_cw += 1
                    pendentes += 1
                    if pendentes >= 25:  # grava aos poucos: se cair no meio, não refaz tudo
                        con.commit(); pendentes = 0
                    time.sleep(0.15)
            # contatos vinculados à mão (ex.: Instagram) também recebem os atributos
            for v in con.execute("SELECT chatwoot_contato_id, email FROM vinculos").fetchall():
                h = base.historico(con, v["email"])
                if h:
                    try:
                        chatwoot.atualiza_atributos(v["chatwoot_contato_id"], atributos_da_pessoa(h))
                    except chatwoot.ErroChatwoot as e:
                        log(f"  aviso: vínculo {v['chatwoot_contato_id']}: {e}")
            con.commit()
        else:
            log("CHATWOOT_API_TOKEN vazio: só a base local foi atualizada.")
    except Exception as e:  # registra e segue; a próxima rodada tenta de novo
        erro = f"{type(e).__name__}: {e}"
        log("ERRO: " + erro)
    finally:
        # imagens de divulgação das atividades novas (página pública do Sympla), para o check-in e as atividades do portal
        try:
            historico.buscar_imagens(con, 40)
        except Exception as e:
            log(f"  aviso: imagens das atividades: {e}")
        n_pes = con.execute("SELECT COUNT(*) FROM pessoas").fetchone()[0]
        con.execute("INSERT INTO sincronizacoes(inicio,fim,eventos,inscricoes,pessoas,contatos_chatwoot,erro) "
                    "VALUES(?,?,?,?,?,?,?)", (inicio, _agora(), n_ev, n_insc, n_pes, n_cw, erro))
        con.commit()
        con.close()
        estado.update(rodando=False, ultima=_agora(),
                      mensagem=erro or f"{n_ev} eventos, {n_insc} inscrições, {n_cw} contatos no Chatwoot")
        _trava.release()
    log(f"Fim: {estado['mensagem']}")
    return {"ok": erro is None, "mensagem": estado["mensagem"]}


if __name__ == "__main__":
    sincronizar()
