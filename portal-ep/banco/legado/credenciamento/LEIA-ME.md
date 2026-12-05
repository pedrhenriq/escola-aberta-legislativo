# Credenciamento · Escola do Parlamento — instalação

Sistema de gestão de inscrições e avaliação dos editais de credenciamento.
O site fica no portal de serviços (Netlify); os dados ficam no projeto
`credenciamento-ep` do Supabase; os PDFs dos candidatos continuam no Google Drive.

## O que há neste pacote

- `credenciamento/` — a pasta do sistema. Vai dentro de `site-ep-netlify/`.
  - `index.html` — o sistema.
  - `ajuda/index.html` — o guia de uso, aberto pelo link Ajuda.
  - `modelos/memo-publicacao.docx` — molde do memorando (A4, cabeçalho e rodapé da Câmara) usado para gerar os .docx.
  - `vendor/jszip.min.js` — biblioteca que monta o .docx no navegador (versão 3.10.1).
  - `config.js` — endereço do projeto no Supabase e chave pública. Não coloque a chave secreta aqui.
  - `vendor/supabase.js` — biblioteca do Supabase (versão 2.117.3), incluída para não depender de outro site.
- `instalacao/banco.sql` — cria as tabelas e as regras de acesso. Não vai para o site.
- `instalacao/LEIA-ME.md` — este arquivo.

## Passo a passo

1. **Banco.** No Supabase, projeto `credenciamento-ep`, abra o SQL Editor, cole o conteúdo de `banco.sql` e rode. Pode rodar de novo sem perder dados.
2. **Fechar o cadastro público.** Em Authentication, nas configurações de entrada (Sign In / Providers), desligue a opção que permite novos cadastros ("Allow new users to sign up"). Só a Coordenação cria logins.
3. **Criar os logins.** Em Authentication → Users → Add user → Create new user: e-mail e uma senha provisória, com "Auto Confirm User" marcado. Um por pessoa.
4. **Primeira Coordenação.** Depois de criar o seu próprio login, rode no SQL Editor a linha do item 5 de `banco.sql`, trocando o e-mail. Isso só é preciso uma vez.
5. **Publicar.** Coloque a pasta `credenciamento/` dentro de `site-ep-netlify/`, acrescente o link na página inicial do portal e publique o portal como sempre.
6. **Perfis.** Entre no sistema, abra a aba Equipe e defina o nome e o perfil de cada pessoa (Avaliador, Membro da CAC ou Coordenação). Quem fica "Sem acesso" entra, mas não vê nenhum dado.
7. **Senhas.** Entregue a senha provisória a cada pessoa por um canal reservado e peça que troque no primeiro acesso (botão "Trocar senha").

## Ajuda e treino

- O menu do sistema tem o link **Ajuda**, que abre o guia de uso (`credenciamento/ajuda/`) em outra aba.
- Na aba **Edital**, a Coordenação pode **Criar edital de teste**: 24 candidatos fictícios com documentos simulados, para treinar. **Apagar este edital de teste** remove tudo ao fim do treino.

## Uso a cada edital

1. Aba **Edital** → Novo edital por pontos ou por dimensões: ajuste os blocos de documentos, critérios, subcritérios e cronograma.
2. Encerradas as inscrições, baixe a planilha de respostas do formulário em .csv e use a aba **Importar**.
3. Compartilhe a pasta de respostas do Google Drive, como leitor, com a conta Google de cada avaliador. Sem isso a janela de conferência não mostra os PDFs.
4. Aba **Distribuição**: distribua as candidaturas.
5. Ao fim de cada etapa, no **Painel**, baixe a cópia de segurança e guarde no SharePoint.

## Limites desta versão

- A aba Publicações gera o .docx (memorando + publicação) da habilitação e do resultado preliminar. Atas, recursos e convocação ainda são feitos fora do sistema.
- Sem tela de "esqueci a senha": a Coordenação redefine a senha no painel do Supabase.
- O plano gratuito do Supabase pausa o projeto após sete dias sem uso e não faz backup.

## Modo demonstração

Em `config.js`, `demo: true` faz o sistema abrir com dados fictícios, sem login e sem gravar nada. Serve para treinar a equipe.
