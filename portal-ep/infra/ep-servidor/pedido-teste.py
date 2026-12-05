#!/usr/bin/env python3
"""Cria um pedido de vídeo de TESTE no banco (já autorizado), para conferir o operador de ponta a ponta.
Uso na ep-servidor:  set -a; . ~/ep/erp-ep.env; set +a; python3 pedido-teste.py
Imprime o id. Aprovar a etapa atual (só no teste; na vida real quem aprova é a equipe pelo portal):
  python3 pedido-teste.py --aprovar <id>
Pedir ajuste (como a equipe faria no portal):  python3 pedido-teste.py --ajuste <id> "cena 2: ..."
Apagar depois:  python3 pedido-teste.py --apagar <id>
Estilo com motor (riso-dossie, riso-vozes) entra sozinho no modo enxuto (banco 015): roteiro → previa (rascunho) → voz → final.
"""
import json, os, sys, urllib.request
U, K = os.environ["SUPABASE_URL"].rstrip("/"), os.environ["SUPABASE_SECRET"]
H = {"apikey": K, "Authorization": "Bearer " + K, "Content-Type": "application/json", "Prefer": "return=representation"}
def req(m, path, body=None):
    r = urllib.request.Request(U + path, method=m, headers=H, data=json.dumps(body).encode() if body is not None else None)
    with urllib.request.urlopen(r) as f:
        t = f.read(); return json.loads(t) if t else None
ORDEM = {"animacao": ["logos", "roteiro", "direcao", "voz", "imagem", "previa", "final", "entregue"],
         "motor": ["logos", "roteiro", "previa", "voz", "final", "entregue"]}
if len(sys.argv) == 4 and sys.argv[1] == "--ajuste":
    p = req("GET", f"/rest/v1/video_pedidos?id=eq.{sys.argv[2]}&select=etapa,estado,ajustes")[0]
    if p["estado"] != "aprovar": sys.exit(f"etapa {p['etapa']} está em {p['estado']}, não em aprovar")
    req("PATCH", f"/rest/v1/video_pedidos?id=eq.{sys.argv[2]}", {"estado": "ajuste", "ajuste_texto": sys.argv[3], "ajustes": p["ajustes"] + 1})
    print(f"ajuste pedido em {p['etapa']}"); sys.exit()
if len(sys.argv) == 3 and sys.argv[1] == "--aprovar":
    p = req("GET", f"/rest/v1/video_pedidos?id=eq.{sys.argv[2]}&select=etapa,estado,fluxo")[0]
    if p["estado"] != "aprovar": sys.exit(f"etapa {p['etapa']} está em {p['estado']}, não em aprovar")
    o = ORDEM.get(p["fluxo"], ORDEM["animacao"]); prox = o[o.index(p["etapa"]) + 1]
    req("PATCH", f"/rest/v1/video_pedidos?id=eq.{sys.argv[2]}", {"etapa": prox, "estado": "feito" if prox == "entregue" else "fila"})
    print(f"aprovado {p['etapa']} -> {prox}"); sys.exit()
if len(sys.argv) == 3 and sys.argv[1] == "--apagar":
    req("DELETE", f"/rest/v1/video_pedidos?id=eq.{sys.argv[2]}"); print("apagado"); sys.exit()
p = req("POST", "/rest/v1/video_pedidos", {
    "titulo": "TESTE modo enxuto", "tipo": "divulgação", "estilo": sys.argv[1] if len(sys.argv) == 2 else "riso-dossie", "duracao": 30,
    "briefing": "Vídeo curto de teste: a Escola do Parlamento da Câmara Municipal de São Paulo oferece cursos gratuitos "
                "sobre o funcionamento do Legislativo, abertos a qualquer pessoa. Inscrições no site da Escola.",
    "solicitante": "teste do operador", "etapa": "roteiro", "estado": "fila", "autorizacao": "autorizado",
    "historico": [{"em": "", "quem": "sistema", "texto": "Pedido de teste criado na ep-servidor"}]})
print(p[0]["id"])
