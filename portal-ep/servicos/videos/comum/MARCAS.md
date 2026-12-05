# Marcas e assinatura final (valem para todo estilo)

Os PNG desta pasta, e a cópia em `motores/_comum/marcas/`, são um retângulo genérico. Cada escola coloca os seus arquivos nos mesmos nomes (`camara_cor.png`, `ep_cor.png` e os demais) ou aponta `logo` e `brasao` em `config/instituicao.exemplo.json`.

Regras de uso estão resumidas em `manual-marca-resumo.md`. Uma pessoa confere a assinatura de todo vídeo: assinatura malfeita reprova o filme.

## Arquivos (PNG com fundo transparente)

- `*_cor.png`: versão para fundo claro. `*_neg.png`: versão para fundo escuro.
- `ep` = Escola Exemplo. `camara` = Câmara Exemplo, assinatura principal (vertical). `camara_h` = assinatura alternativa (horizontal). `rede_*` = canal parceiro, se a casa tiver um.
- Logos de parceiros: só os de `assets/parceiros/parceiros.json` (ver abaixo).
- Nunca usar nada de `assets/_nao-usar/`.

## Composição

- Logos de parceiros em cima; Escola Exemplo e Câmara Exemplo juntas, na mesma linha, embaixo.
- A marca da câmara é a referência de tamanho. Todo outro logo, inclusive o da escola, tem no máximo 70% da largura e no máximo 70% da altura da marca da câmara.
- Espaçamento: H = altura da linha principal da inscrição da câmara. Pelo menos H de espaço vazio em volta dessa marca e pelo menos H entre dois logos. Nada entra nessa área.
- A assinatura principal (vertical) é a padrão; a horizontal entra quando o espaço é predominantemente horizontal.
- Legibilidade: a marca horizontal com pelo menos 300 px de largura; a vertical com pelo menos 200 px. Nenhum logo maior que a largura em pixels do seu arquivo.

## Fundo

- Quem escolhe o fundo da assinatura é a equipe, em `pedido.md` (seção "Fundo da assinatura"). Claro: fundo claro liso, `camara_cor.png`, `ep_cor.png` e o `arquivo` de cada parceiro. Escuro: fundo escuro liso, `camara_neg.png`, `ep_neg.png` e o `arquivo_fundo_escuro` de cada parceiro. "O estilo decide": escolha o fundo em que mais logos de parceiros ficam legíveis sem caixa.
- Sempre com bom contraste. Em fundo claro: `camara_cor.png` ou `camara_h_cor.png`. Em fundo escuro: `camara_neg.png` ou `camara_h_neg.png`. Não recolorir o brasão à mão.
- Fundo com textura, retícula ou degradê que atrapalhe a leitura: uma área lisa atrás do grupo de logos.
- Nenhum retângulo sobrando do arquivo de imagem atrás de um logo. Um box liso intencional atrás do grupo é permitido.

## Não alterar

- Sem esticar (manter a proporção), sem recolorir, sem reorganizar brasão e inscrição, sem redigitar a inscrição em outra fonte, sem contorno ou sombra acrescentados.
- Desenhar os logos por cima de qualquer efeito de impressão, textura ou filtro do estilo, para não tingir, deslocar ou borrar.

## Marca de prefeitura (opcional)

- Só quando `pedido.md` pedir. Os arquivos `pmsp_*.png` são o espaço desse parceiro. Sem pedido, não entra.
- Fundo claro: `pmsp_cor.png` ou `pmsp_h_cor.png`. Fundo escuro: `pmsp_neg.png` ou `pmsp_h_neg.png`. `pmsp_branco` / `pmsp_preto` só quando a composição pedir uma cor só.
- Entra na linha de cima, dos parceiros, com as mesmas regras de 70% e de espaçamento.

## Canal parceiro

- Só quando o canal for produtor ou parceiro citado no FACTS.
- Fundo claro: `rede_cor.png`. Fundo escuro: `rede_neg.png`. As variantes de uma cor só só entram quando a composição pedir.
- Mesmas regras de 70% e espaçamento.

## Parceiros

- `assets/parceiros/parceiros.json` foi preparado por `preparar_logos.py` e aprovado por uma pessoa. É a única fonte de logos de parceiros.
- Usar o arquivo só com status "usar" ou "usar pequeno", nunca maior que `largura_max_px`, no fundo indicado ("claro", "escuro" ou "box").
- Quando o item tem `arquivo_fundo_escuro`, essa é a versão para fundo escuro: em fundo escuro use ela, sem caixa atrás e no máximo em `largura_max_px_escuro`. Em fundo claro, use `arquivo`.
- Logo que já traz o nome do parceiro escrito não ganha o nome por extenso ao lado. O nome por extenso fica para quem não tem logo.
- Status "escrever o nome" ou "não usar": o parceiro aparece escrito por extenso, na linha dos parceiros.
- Nunca redesenhar, decalcar, recolorir ou inventar logo.

## Conferência (o agente de imagem registra no NOTAS.md)

Largura e altura de cada logo como desenhado, o valor de H, e cada item acima com "passa" ou "não passa".
