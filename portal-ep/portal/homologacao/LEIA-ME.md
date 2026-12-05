# Homologação do portal (no seu computador)

Serve a pasta `site-ep-netlify` em http://localhost:8080, igual ao Netlify, sem gastar créditos de deploy.

## Abrir
- Dê dois cliques em **Abrir homologação.command**. Abre uma janela do Terminal e o navegador no portal.
- Se o Mac disser que não pode abrir o arquivo: clique nele com o botão direito › **Abrir** › **Abrir** (só na primeira vez).
- Para parar, feche a janela do Terminal.

## Usar
- Tudo o que muda na pasta `site-ep-netlify` aparece ao recarregar a página (não há cache).
- Os atalhos do arquivo `_redirects` e a página 404 funcionam como no ar.
- Credenciamento, Mutirão e Vídeos conversam com o **Supabase de verdade**: o que você grava aqui grava no banco real. Para testar sem mexer em dados reais, use contas e registros de teste.

## Mutirão em modo de teste
- http://localhost:8080/mutirao-teste/ abre o Mutirão com dados fictícios, sem login e sem banco. Os dados ficam só neste navegador.
- No topo, "Teste · ver como" troca a pessoa da equipe que você está simulando. No menu do espaço de trabalho, "Recomeçar dados de teste" volta ao início.
- Esse endereço só existe aqui na homologação: não vai para o Netlify.

## Publicar
Só depois de aprovar aqui: solte a pasta `site-ep-netlify` no Netlify. Cada deploy de produção gasta créditos do plano gratuito.
