# Estilos de vídeo

Cada pasta aqui é **um estilo fixo** que aparece como opção no portal de vídeos. Todos os estilos têm o mesmo formato de pasta, então as etapas (roteiro, voz, imagem, prévia, final) funcionam com qualquer um deles sem mudar nada no processo. A única coisa que muda é a pasta que o montador copia para `estilo/` dentro do projeto.

## O que tem dentro de um estilo

| Arquivo | Para quê | Quem lê |
|---|---|---|
| `estilo.json` | Ficha do estilo: nome, descrição curta, quando usar e quando evitar, formatos, duração, fontes, cores, assinatura, status | O **portal** (para mostrar a opção) e o montador |
| `miniatura.jpg` | Quadro de amostra mostrado no portal | Portal |
| `STYLE.md` | A "bíblia" visual: paleta, tipografia, composição, movimento, o que é proibido | Agente de imagem (e roteiro, para saber o tom) |
| `MOTOR.md` | Os arquivos do motor (`base/`) e as regras técnicas só deste estilo | Agente de imagem |
| `som.json` | Receita da trilha e dos efeitos: instrumento, andamento, acordes, ganho de cada efeito, quanto a música abaixa sob a voz | `trilha.py` (sem custo de IA) |
| `base/` | O motor: `index.html`, scripts de desenho e `fonts/`. Copiados para a raiz do projeto | Navegador que renderiza |
| `referencia/` | Um tratamento de exemplo e 3 a 5 quadros aprovados | Agentes (como referência, não para copiar) |
| `voz.json` (opcional) | Voz e tom sugeridos para o estilo (ID da voz, etiquetas preferidas) | Agente de direção de voz |
| `CHANGES.md` (opcional) | Histórico de mudanças do estilo | Pessoas |

## Regras que não mudam entre estilos

Ficam em `../comum/` e valem para todos: regras editoriais (`EDITORIAL.md`), marcas e assinatura da Câmara (`MARCAS.md`, `manual-cmsp-resumo.md`), vocabulário de eventos de som (`SOM.md`) e o contrato da página (`CONTRATO-PAGINA.md`: `window.DUR`, `window.render(t)`, `window.EV`, `window.READY`…).

Um estilo **pode** escolher cores, fontes, fundo e música. Um estilo **não pode** mudar as regras das marcas, as regras editoriais nem os nomes dos eventos de som (pode, sim, decidir como cada evento soa no `som.json`).

## Como criar um estilo novo (a partir das "mixagens de estilo")

1. Copie `_modelo/` para uma pasta com o nome curto do estilo (`estilos/cordel-xilo/`, por exemplo).
2. Preencha `estilo.json` com `"status": "rascunho"`.
3. Escreva `STYLE.md` a partir da mixagem decidida na outra conversa (a lista de "o que manter / o que evitar" vira as regras).
4. Coloque o motor em `base/` (ou parta de um estilo da biblioteca Lemo, citado em `lemo_base`).
5. Ajuste `som.json` (dá para testar só a trilha com `trilha.py` em um projeto já pronto).
6. Faça um vídeo de teste completo, guarde 3 a 5 quadros em `referencia/` e um deles como `miniatura.jpg`.
7. Quando aprovado, troque para `"status": "aprovado"`. O portal só mostra estilos aprovados.

## Como o portal usa isto

O portal (ou o operador, ao publicar a lista) lê todos os `estilos/*/estilo.json` com `status: aprovado` e mostra, para cada um: `nome`, `miniatura`, `descricao_curta`, `bom_para`, `evitar_para` e `duracao_s`. O estagiário escolhe um estilo, e o pedido sai com `estilo: <slug>`. O operador monta o projeto com `montar_projeto.py --estilo <slug>`.

Para publicar a lista no site sem expor as pastas inteiras, rode `python3 ferramentas/listar_estilos.py > estilos.json` e envie esse arquivo (e as miniaturas) para o site.

## Painel de estilos (atualização de 14/11)

Os 20 estilos da aba "Mixagens" do painel de estilos estão aqui. Os campos do painel (`codigo_painel`, `familia`, `formula`, `essencia`, `uso`, `dna`, `lbl`, `frames`, `maturidade`) ficam no `estilo.json` de cada um, e os textos comuns (DNA da Escola, "Fora da caixa") em `_painel/painel.json`. A página de estilos do portal é gerada a partir disso por `ferramentas/publicar_estilos.py`.

`maturidade`: `testado` (já rendeu vídeo) ou `novo`. Depois do primeiro vídeo bom num estilo novo, troque para `testado`, guarde 3 quadros em `referencia/` e reveja o `STYLE.md` com o que funcionou.
