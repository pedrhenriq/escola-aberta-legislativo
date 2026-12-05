/* Configuração da instituição que hospeda o portal.
   Os valores são placeholders. Troque-os pela escola que for usar o código.
   Neste snapshot, só a capa (index.html) lê estes campos: o nome, o título,
   o rodapé e a lista modulos (false esconde o cartão correspondente).
   O restante de portal-ep ainda é a implementação de referência da Escola
   do Parlamento da Câmara Municipal de São Paulo. O mapa do que falta
   generalizar está em docs/generalizacao.md.
   Mantenha este arquivo alinhado com config/instituicao.exemplo.json. */
(function () {
  var I = window.INSTITUICAO = {
    nome: "Escola Exemplo",
    sigla: "EE",
    orgao: "Câmara Exemplo",
    cidade: "Cidade Exemplo",
    endereco: "Rua Exemplo, 100",
    email: "contato@example.com",
    emailAtendimento: "atendimento@example.com",
    emailCertificados: "certificados@example.com",
    telefone: "(11) 0000-0000",
    cnpj: "00.000.000/0001-00",
    logo: "/ep-logo.svg",
    brasao: "/certificado/brasao.svg",
    sitePublico: "https://example.com",
    portalUrl: "http://localhost:8090",
    titulo: "Serviços da Escola Exemplo",
    rodape: "Escola Exemplo · Câmara Exemplo · Rua Exemplo, 100",
    modulos: {
      mutirao: true,
      videos: true,
      designer: true,
      mailing: true,
      participantes: true,
      credenciamento: true,
      certificado: true,
      documentos: true
    }
  };
  function aplicar() {
    document.querySelectorAll("[data-inst]").forEach(function (el) {
      var k = el.getAttribute("data-inst");
      if (I[k]) el.textContent = I[k];
    });
    document.querySelectorAll("[data-modulo]").forEach(function (el) {
      var k = el.getAttribute("data-modulo");
      if (I.modulos && I.modulos[k] === false) el.hidden = true;
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", aplicar);
  else aplicar();
})();
