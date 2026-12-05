// Configuração do sistema de credenciamento da Escola do Parlamento.
// url e key identificam o banco único ERP EP no Supabase. A chave abaixo é a
// chave PÚBLICA (publishable): pode ficar no site, porque sozinha não dá acesso a nenhum
// dado. O acesso depende do login de cada pessoa e das regras do banco.
// NUNCA coloque aqui a chave secreta (sb_secret_...).
// demo: true faz o sistema rodar com dados fictícios, sem banco e sem login (para treino).
window.CRED_CONFIG = {
  demo: false,
  // SUPABASE_URL / SUPABASE_ANON_KEY — placeholder
  url: "https://project-ref.supabase.co",
  key: "sb_publishable_CHANGEME"
};
