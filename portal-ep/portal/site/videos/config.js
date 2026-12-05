// Configuração do serviço de vídeos.
// Desde 30/11/2026 os vídeos usam o login único do portal (a conta do Mutirão, ep-auth.js + /mutirao/config.js):
// não há mais endereço de banco nem código de acesso aqui. Cada pedido só roda depois de autorizado no Mutirão.
window.VIDEOS_CONFIG = {
  // gerado por videos-ep/ferramentas/listar_estilos.py (estilos com status "aprovado")
  estilos: [
    {
      "slug": "riso-dossie",
      "nome": "Riso-Dossiê",
      "descricao_curta": "Folhas de um dossiê sobre a mesa: três tintas, lei com marca-texto, carimbos e anotações à mão. Bom para explicar regras, instituições e documentos públicos.",
      "bom_para": [
        "explicar uma lei ou regra",
        "contar um fato histórico com documentos",
        "divulgar evento com dados e agenda"
      ],
      "evitar_para": [
        "depoimentos de pessoas",
        "temas que pedem fotos ou vídeo real"
      ],
      "duracao_s": {
        "min": 25,
        "max": 150,
        "recomendada": 40
      },
      "miniatura": "estilos/riso-dossie.jpg"
    },
    {
      "slug": "zine-pj",
      "nome": "Zine do Parlamento Jovem",
      "descricao_curta": "Um zine em quadrinhos impresso em riso: estudantes na tribuna, linhas de velocidade, onomatopeias em coral e a informação prática em legendas grandes, que funcionam sem som.",
      "bom_para": [
        "chamadas do Parlamento Jovem",
        "divulgação nas escolas",
        "recortes curtos para Reels e Stories"
      ],
      "evitar_para": [
        "temas graves ou de luto",
        "explicação longa de texto legal",
        "público só institucional"
      ],
      "duracao_s": {
        "min": 15,
        "max": 75,
        "recomendada": 30
      },
      "miniatura": "estilos/zine-pj.jpg"
    },
    {
      "slug": "cordel",
      "nome": "Cordel da Democracia",
      "descricao_curta": "Xilogravura de cordel que se entalha na tela: preto sobre papel pardo, uma cor só (ocre) para o que importa, quadros entalhados e cartelas de intertítulo, como um folheto lido em voz alta.",
      "bom_para": [
        "explicar princípios constitucionais",
        "abrir eventos",
        "falar com públicos fora da bolha institucional"
      ],
      "evitar_para": [
        "listas de datas e dados",
        "temas técnicos com muitos números",
        "pedidos que não aceitam narração rimada"
      ],
      "duracao_s": {
        "min": 25,
        "max": 120,
        "recomendada": 45
      },
      "miniatura": "estilos/cordel.jpg"
    }
  ]
};
