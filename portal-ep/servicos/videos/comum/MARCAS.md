# Marcas e assinatura final (valem para todo estilo)

Os PNG desta pasta, e a cópia em `motores/_comum/marcas/`, são um retângulo genérico. O brasão, a assinatura da Câmara, o logo da Escola e os logos de Prefeitura, Rede Câmara, Centro de Memória e CEMEL não estão neste repositório. Cada instituição coloca os seus arquivos nos mesmos nomes (`cmsp_cor.png`, `ep_cor.png` e os demais) ou aponta `logo` e `brasao` em `config/instituicao.exemplo.json`.



Regras do Manual de Identidade Visual da Câmara Municipal de São Paulo (resumo em `manual-cmsp-resumo.md`), mais as regras da Escola. Uma pessoa confere a assinatura de todo vídeo: assinatura malfeita reprova o filme.

## Arquivos (pasta `assets/`, todos PNG com fundo transparente, feitos a partir dos vetores oficiais)
- `*_cor.png`: versão positiva, para papel ou qualquer fundo claro. `*_neg.png`: versão negativa, para fundo escuro.
- `ep` = Escola do Parlamento · `cmsp` = Câmara Municipal de São Paulo, assinatura principal (vertical) · `cmsp_h` = assinatura alternativa (horizontal) · `rede_*` = Rede Câmara SP / TV Câmara.
- Logos de parceiros: só os de `assets/parceiros/parceiros.json` (ver abaixo).
- Nunca usar nada de `assets/_nao-usar/`.

## Composição
- Logos de parceiros em cima; Escola do Parlamento e Câmara juntas, na mesma linha, embaixo.
- A marca da Câmara é a referência de tamanho. Todo outro logo, inclusive o da Escola, tem no máximo 70% da largura E no máximo 70% da altura da marca da Câmara.
- Espaçamento: H = altura da linha "SÃO PAULO" na marca da Câmara, como desenhada. Pelo menos H de espaço vazio em volta da marca da Câmara e pelo menos H entre dois logos quaisquer. Nada entra nessa área: texto, carimbo, marca-texto, borda de folha, legenda.
- A assinatura principal (vertical) é a padrão; a horizontal entra quando o espaço é predominantemente horizontal ou compõe melhor.
- Legibilidade: a marca horizontal da Câmara com pelo menos 300 px de largura; a vertical com pelo menos 200 px. Nenhum logo maior que a largura em pixels do seu arquivo (fica borrado).

## Fundo
- Quem escolhe o fundo da assinatura é a equipe, em `pedido.md` (seção "Fundo da assinatura"). Claro: fundo claro liso, `cmsp_cor.png`, `ep_cor.png` e o `arquivo` de cada parceiro. Escuro: fundo escuro liso, `cmsp_neg.png`, `ep_neg.png` e o `arquivo_fundo_escuro` de cada parceiro. "O estilo decide": escolha o fundo em que mais logos de parceiros ficam legíveis sem caixa.
- Sempre com bom contraste. Em fundo claro: `cmsp_cor.png` ou `cmsp_h_cor.png`. Em fundo escuro: só `cmsp_neg.png` ou `cmsp_h_neg.png` (brasão colorido com filete branco e inscrição branca). O brasão não tem versão negativa: nunca brasão branco ou recolorido.
- Fundo com textura, retícula ou degradê que atrapalhe a leitura: uma área lisa (box) atrás do grupo de logos, com todas as partes de cada logo visíveis.
- Nenhum retângulo sobrando do arquivo de imagem atrás de um logo. Um box liso intencional atrás do grupo é permitido.

## Não alterar
- Sem esticar (manter a proporção), sem recolorir, sem reorganizar brasão e inscrição, sem redigitar "CÂMARA MUNICIPAL DE SÃO PAULO" em outra fonte, sem contorno ou sombra acrescentados.
- Desenhar os logos por cima de qualquer efeito de impressão, textura ou filtro do estilo (em geral, num canvas de sobreposição), para não tingir, deslocar ou borrar.

## Prefeitura de São Paulo (opcional, só por decisão da equipe)
- Só quando `pedido.md` (seção "Logo da Prefeitura de São Paulo") manda incluir; aí os arquivos `pmsp_*.png` estão em `assets/`. Sem isso, nunca.
- Fundo claro: `pmsp_cor.png` (vertical) ou `pmsp_h_cor.png` (horizontal). Fundo escuro: `pmsp_neg.png` ou `pmsp_h_neg.png` (brasão colorido, letras brancas). `pmsp_branco`/`pmsp_preto` só quando a composição pedir uma cor só. Nunca a versão de fundo claro sobre fundo escuro.
- Entra na linha de cima, dos parceiros, com as mesmas regras de 70% da marca da Câmara e de espaçamento.
- "Só a Prefeitura": a linha de cima tem só ela; as secretarias parceiras não aparecem na assinatura, nem logo nem nome por extenso.

## TV Câmara (Rede Câmara SP): várias cores, usar com cuidado
- Só quando a TV Câmara / Rede Câmara SP for produtora ou parceira citada no FACTS.
- Fundo claro: `rede_cor.png` (vermelho e preto, a principal); `rede_vermelha.png` ou `rede_preto.png` só quando a composição pedir uma cor só. Fundo escuro: só `rede_neg.png` (branca). Nunca a cinza.
- Mesmas regras de 70% e espaçamento. O vermelho dela não pode ficar colado a uma cor do estilo que o faça parecer recolorido.

## Parceiros
- `assets/parceiros/parceiros.json` foi preparado por `preparar_logos.py` e aprovado por uma pessoa. É a única fonte de logos de parceiros.
- Usar o arquivo só com status "usar" ou "usar pequeno", nunca maior que `largura_max_px`, no fundo indicado ("claro", "escuro" ou "box").
- Quando o item tem `arquivo_fundo_escuro`, essa é a versão oficial para fundo escuro: em fundo escuro (azul, preto, foto escura) use ela, sem caixa atrás e no máximo em `largura_max_px_escuro`. Em fundo claro, use `arquivo`. Caixa clara atrás de logo de parceiro só quando não há versão escura e o fundo é escuro.
- Logo que já traz o nome do parceiro escrito não ganha o nome por extenso ao lado nem embaixo: o logo basta. O nome por extenso fica para quem não tem logo.
- Status "escrever o nome" ou "não usar": o parceiro aparece escrito por extenso, na linha dos parceiros, com peso visual parecido com o dos logos ao lado.
- Nunca redesenhar, decalcar, recolorir ou inventar logo; nunca usar logo de parceiro encontrado em outro lugar.

## Conferência (o agente de imagem registra no NOTAS.md)
Largura e altura de cada logo como desenhado, o valor de H, e cada item acima com "passa" ou "não passa".
