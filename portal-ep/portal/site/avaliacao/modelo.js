// Formulário padronizado de avaliação das atividades da Escola do Parlamento (modelo de 2026).
// Usado pela página pública /avaliacao/ e pelos resultados no portal de participantes.
// Mudar uma pergunta: crie um modelo novo (ex.: "padrao-2027") em vez de editar este, para os resultados antigos continuarem comparáveis.
window.AVAL_MODELOS = {
  "padrao-2026": [
    { k: "geral", tipo: "escala", texto: "No geral, como você avalia a atividade?", obrig: true },
    { k: "conteudo", tipo: "escala", texto: "Quanto o conteúdo foi relevante para você?", escala: ["Nada relevante", "Pouco relevante", "Mais ou menos", "Relevante", "Muito relevante"] },
    { k: "docentes", tipo: "escala", texto: "Como você avalia quem conduziu (docentes, palestrantes, mediação): clareza e domínio do tema?" },
    { k: "organizacao", tipo: "escala", texto: "Como você avalia a organização: inscrição, horários, local ou plataforma on-line?" },
    { k: "aplicacao", tipo: "escala", texto: "Você vai usar o que viu aqui no trabalho, nos estudos ou na sua comunidade?", escala: ["Com certeza não", "Provavelmente não", "Talvez", "Provavelmente sim", "Com certeza sim"] },
    { k: "nps", tipo: "nps", texto: "De 0 a 10, quanto você recomendaria as atividades da Escola do Parlamento a alguém?" },
    { k: "canal", tipo: "escolha", texto: "Como você ficou sabendo da atividade?", opcoes: ["Instagram", "E-mail da Escola", "WhatsApp", "Site da Câmara ou da Escola", "Indicação de alguém", "Trabalho ou escola onde atuo", "Outro"] },
    { k: "gostou", tipo: "texto", texto: "O que foi mais importante para você?" },
    { k: "melhorar", tipo: "texto", texto: "O que podemos melhorar?" },
    { k: "temas", tipo: "texto", texto: "Que temas você gostaria de ver nas próximas atividades?" }
  ]
};
// escala padrão (de 1 a 5); uma pergunta pode ter a sua própria, no campo "escala" (sempre 5 opções, da pior para a melhor)
window.AVAL_ESCALA = ["Muito ruim", "Ruim", "Regular", "Bom", "Muito bom"];
