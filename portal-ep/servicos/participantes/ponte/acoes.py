"""Ações da ponte que mudam a base (as mesmas rotas POST do painel local).

Ficam aqui para servirem a dois caminhos:
  • o servidor local (localhost:3100), quando a equipe usa o painel no computador da Escola;
  • a fila de mudanças do portal online (tabela part_edicoes no Supabase), que o nuvem.py lê e aplica.
Cada ação devolve (código HTTP, resposta).
"""
import base
import chatwoot
import engajamento
import historico
import nuvem
import sincronizar


def executar(con, rota, dados):
    dados = dados or {}
    por = dados.get("autor")
    if rota == "/api/notas":
        historico.adicionar_nota(con, dados["email"], dados["texto"], por)
        return (200, {"ok": True})
    if rota == "/api/notas/apagar":
        historico.apagar_nota(con, dados["id"])
        return (200, {"ok": True})
    if rota == "/api/atividade/criar":
        eid = historico.criar_atividade(con, dados["nome"], dados.get("tipo"), dados["inicio"], dados.get("fim"))
        return (200, {"ok": True, "id": eid})
    if rota == "/api/atividade/marcacoes":
        historico.definir_marcacoes(con, dados["id"], dados.get("publico"), dados.get("programa"))
        return (200, {"ok": True})
    if rota == "/api/atividade/temas":
        historico.definir_temas(con, dados["id"], dados.get("temas"))
        return (200, {"ok": True})
    if rota == "/api/atividade/tipo":
        historico.definir_tipo(con, dados["id"], dados.get("tipo"))
        return (200, {"ok": True})
    if rota == "/api/encontros/criar":
        return (200, {"ok": True, **historico.criar_encontros(con, dados["evento_id"], dados.get("linhas", ""))})
    if rota == "/api/encontros/apagar":
        historico.apagar_encontro(con, dados["id"])
        return (200, {"ok": True})
    if rota == "/api/nuvem/sincronizar":
        try:
            if dados.get("tudo"):
                nuvem.esquecer_envios(con)
            return (200, nuvem.sincronizar(con))
        except Exception as e:
            return (500, {"ok": False, "erro": str(e)[:800]})
    if rota == "/api/checkin/codigo":
        return (200, historico.checkin_codigo(con, dados["evento_id"], dados["encontro_id"],
                                                         dados.get("codigo"), por))
    if rota == "/api/atividade/freq":
        try:
            historico.definir_freq_minima(con, dados["id"], dados.get("valor"))
        except ValueError as e:
            return (400, {"ok": False, "erro": str(e)})
        return (200, {"ok": True})
    if rota == "/api/encontros/gerar":
        try:
            return (200, {"ok": True, **historico.gerar_encontros(
                con, dados["evento_id"], dados.get("quantidade"), dados.get("primeira"),
                dados.get("intervalo") or 7, dados.get("titulo") or "Encontro", dados.get("dias_semana"))})
        except ValueError as e:
            return (400, {"ok": False, "erro": str(e) or "data inválida"})
    if rota == "/api/presenca":
        historico.marcar_presenca(con, dados["encontro_id"], dados["email"], dados.get("presente"), por,
                                  origem=dados.get("origem") if dados.get("origem") in ("checkin", "posterior", "manual") else "manual")
        return (200, {"ok": True})
    if rota == "/api/presenca/lista":
        return (200, {"ok": True, **historico.presenca_por_lista(
            con, dados["evento_id"], dados["encontro_id"], dados.get("texto", ""), por)})
    if rota == "/api/participante/adicionar":
        try:
            historico.adicionar_participante(con, dados["evento_id"], dados["email"], dados.get("nome"))
        except ValueError as e:
            return (400, {"ok": False, "erro": str(e)})
        return (200, {"ok": True})
    if rota == "/api/listas/salvar":
        engajamento.salvar_lista(con, dados["nome"], dados.get("filtros") or {}, por)
        return (200, {"ok": True})
    if rota == "/api/listas/apagar":
        engajamento.apagar_lista(con, dados["id"])
        return (200, {"ok": True})
    if rota == "/api/pessoas/unir":
        try:
            engajamento.unir(con, dados["alias"], dados["principal"], por)
        except ValueError as e:
            return (400, {"ok": False, "erro": str(e)})
        return (200, {"ok": True})
    if rota == "/api/pessoas/separar":
        try:
            engajamento.separar(con, dados["alias"], por)
        except ValueError as e:
            return (400, {"ok": False, "erro": str(e)})
        return (200, {"ok": True})
    if rota == "/api/pessoas/nao-unir":
        engajamento.nao_e_a_mesma(con, dados.get("emails") or [], por)
        return (200, {"ok": True})
    if rota == "/api/limpeza/refazer":
        return (200, {"ok": True, "pessoas": engajamento.recalcular(con)})
    if rota == "/api/atividade/certificados":
        return (200, {"ok": True, **historico.marcar_certificados(
            con, dados["evento_id"], dados.get("emails"), dados.get("valor", True), bool(dados.get("aptos")),
            dados.get("texto"), por)})
    if rota == "/api/imagens/buscar":
        return (200, {"ok": True, **historico.buscar_imagens(con, int(dados.get("limite") or 60))})
    if rota == "/api/atividade/imagem":
        try:
            historico.definir_imagem(con, dados["id"], dados.get("url"))
        except ValueError as e:
            return (400, {"ok": False, "erro": str(e)})
        return (200, {"ok": True})
    if rota == "/api/vincular":
        cid, email = int(dados["contato_id"]), base.normaliza_email(dados["email"])
        if not con.execute("SELECT 1 FROM pessoas WHERE email=?", (email,)).fetchone():
            return (404, {"erro": "pessoa não encontrada na base do Sympla"})
        con.execute("INSERT INTO vinculos(chatwoot_contato_id,email,vinculado_por) VALUES(?,?,?) "
                    "ON CONFLICT(chatwoot_contato_id) DO UPDATE SET email=excluded.email, "
                    "vinculado_por=excluded.vinculado_por, vinculado_em=datetime('now','localtime')",
                    (cid, email, dados.get("agente")))
        con.commit()
        aviso = None
        if chatwoot.configurado():
            try:
                chatwoot.atualiza_atributos(cid, sincronizar.atributos_da_pessoa(base.historico(con, email)))
            except Exception as e:
                aviso = str(e)
        return (200, {"ok": True, "aviso": aviso})
    if rota == "/api/desvincular":
        con.execute("DELETE FROM vinculos WHERE chatwoot_contato_id=?", (int(dados["contato_id"]),))
        con.commit()
        return (200, {"ok": True})
    # ---- portal online (22/11/2026): leituras e importações que antes só existiam no localhost:3100
    if rota == "/api/limpeza/ler":
        return (200, engajamento.limpeza_painel(con, int(dados.get("pagina") or 1)))
    if rota == "/api/importacoes/ler":
        tem = con.execute("SELECT 1 FROM sqlite_master WHERE name='importacoes'").fetchone()
        return (200, {"ok": True, "itens": [dict(r) for r in con.execute(
            "SELECT * FROM importacoes ORDER BY importado_em DESC LIMIT 40")] if tem else []})
    if rota == "/api/importar/arquivo":
        return _importar_do_portal(con, dados)
    return (404, {"erro": "rota não encontrada"})


def _importar_do_portal(con, dados):
    """Baixa do Supabase Storage (balde privado 'importacoes') o arquivo enviado pelo portal, importa e apaga o arquivo."""
    import os, urllib.request, urllib.parse
    import importar_planilhas, importar_mailing
    tipo, caminho, nome = dados.get("tipo"), dados.get("caminho") or "", os.path.basename(dados.get("nome") or "planilha.xlsx")
    if tipo not in ("sympla", "mailing") or not caminho or ".." in caminho:
        return (400, {"ok": False, "mensagem": "pedido de importação inválido"})
    url = nuvem._url() + "/storage/v1/object/importacoes/" + urllib.parse.quote(caminho)
    h = {"apikey": nuvem._chave(), "Authorization": "Bearer " + nuvem._chave()}
    conteudo = urllib.request.urlopen(urllib.request.Request(url, headers=h), timeout=120).read()
    try:
        if tipo == "sympla":
            r = {"itens": importar_planilhas.importar_envio(nome, conteudo)}
        else:
            r = {"itens": [importar_mailing.importar_envio(nome, conteudo)]}
        r["perfis"] = historico.recalcular_perfis(con)
    finally:
        try:
            urllib.request.urlopen(urllib.request.Request(url, headers=h, method="DELETE"), timeout=60).read()
        except Exception:
            pass
    return (200, {"ok": True, **r})
