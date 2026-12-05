# Diário Oficial — adaptador de exemplo

Esta pasta guarda um adaptador de exemplo. Por padrão ele lê um diário oficial municipal público, separa o órgão configurado e marca o que interessa à escola de exemplo. A URL, o filtro de órgão, o rótulo e a regex de processo vêm de variáveis de ambiente (`DIARIO_URL`, `DIARIO_ORGAO`, `DIARIO_ORGAO_ROTULO`, `DIARIO_ROTULO`, `DIARIO_PROCESSO_RE`). Não é rotina oficial de nenhuma instituição.

## Como usar

1. Peça ao Claude: **“rode o diário da Câmara”**. Ele baixa as edições desde a última rodada e grava aqui um arquivo `camara-AAAA-MM-DD….json`.
2. No Mutirão, abra **Diário Oficial** (menu Escola) e use **Importar arquivo da rotina**. Importar o mesmo arquivo de novo não duplica nada.
3. Na tela, cada publicação pode ser:
   - ligada a uma iniciativa (aparece na seção Memória dela e entra no histórico);
   - transformada em tarefa;
   - marcada como vista.

## Relevância

- **Para a Escola:** cita a Escola Exemplo, o Parlamento Jovem, o credenciamento, a revista Parlamento e Sociedade ou a pós-graduação. Também entra o que cita um nome da equipe ou um processo acompanhado.
- **De interesse:** cursos, seminários, audiências públicas, educação, cooperação, cerimonial, Centro de Memória.
- **Geral:** o resto do que a Câmara publicou.

Para ajustar o que conta como relevante, acrescente termos em `termos.json`:
- nomes completos da equipe em `pessoas`;
- números de processo, como ORG-TIP-2026/00582, em `processos`.

Quando uma publicação traz um número de processo que aparece numa iniciativa do Mutirão (no nome, na descrição ou nos campos), o Mutirão sugere a ligação.

## Arquivos

- `doc_camara.py`: a rotina. Pode rodar no Mac com `python3 doc_camara.py desde`. Precisa de `pip install beautifulsoup4 lxml`.
- `termos.json`: termos acrescentados pela Escola.
- `estado.json`: o último dia buscado, para a próxima rodada começar dali.

## Formato original (30/11/2026)

Além do texto, cada publicação guarda `html`: o HTML do Diário limpo, só com parágrafos, quebras, negrito, itálico, sublinhado, listas, tabelas e alinhamento (função `html_limpo` em `doc_camara.py`; publicações acima de 120 mil caracteres ficam só com o texto). No Mutirão, "Ler o texto" mostra essa versão quando existe; o Mutirão passa o HTML de novo por uma lista de etiquetas permitidas antes de exibir. Os recortes de um ato da Escola continuam em texto; "Ver o bloco inteiro publicado" mostra o formato original. Importar de novo um arquivo completa o `html` das publicações antigas.
