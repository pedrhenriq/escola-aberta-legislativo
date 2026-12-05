# Mutirão no portal de serviços — instalação

O pacote tem duas partes:

- `mutirao/` vai dentro de `site-ep-netlify/` e fica no ar em `escoladoparlamentosp.netlify.app/mutirao/`.
- `supabase.sql` é o script do banco. **Não vai para o Netlify.**

## 1. Banco (uma vez)

O Mutirão usa o mesmo projeto do credenciamento no Supabase (**credenciamento-ep**). As tabelas dele começam com `mutirao_` e não mexem nas do credenciamento. Com isso, cada pessoa usa o mesmo login nos dois sistemas, e o plano gratuito continua com dois projetos.

1. No Supabase, abra o projeto **credenciamento-ep** e vá em **SQL Editor › New query**.
2. Cole o conteúdo de `portal EP/mutirao-instalacao/banco.sql` e clique em **Run**. O seu e-mail já está no script como administrador.
3. Confira em **Authentication › Sign In / Providers** que **Allow new users to sign up** continua desligado.

## 2. Configuração

Já está feita: `mutirao/config.js` aponta para o projeto credenciamento-ep com a chave pública, a mesma do credenciamento.

## 3. Publicação

A pasta `site-ep-netlify` já tem o Mutirão em `mutirao/` e o cartão na página inicial. Solte a pasta no Netlify, como de costume.

## 4. Primeiro uso (você)

1. Entre com o seu e-mail e a sua senha do credenciamento.
2. Abra **Importar do Asana** e cole o seu token pessoal do Asana. Depois clique em **Carregar projetos** e marque o **02_EDUCA**.
3. **Para trazer só uma parte:**
   - **Tarefas concluídas** já vem desmarcado, então entram só as tarefas em aberto. As subtarefas concluídas também ficam de fora.
   - Para trazer só algumas seções, clique em **Escolher seções**, abaixo do projeto, e marque as que quer. Sem nenhuma marcada, vêm todas.
4. Clique em **Importar**. Se o navegador bloquear a conexão com o Asana, me avise: eu gero o arquivo de importação e você usa **Restaurar backup**.
5. No menu do espaço de trabalho (canto superior esquerdo), clique em **Configurar para a Escola do Parlamento** e escolha o 02_EDUCA.

## 5. Equipe: ligar cada pessoa às tarefas que eram dela no Asana

As tarefas importadas continuam com quem as tinha no Asana. Para cada pessoa da equipe:

1. Em **Convidar pessoas**, informe o e-mail que ela vai usar no Mutirão e escolha, ao lado, a **pessoa do Asana** correspondente. Depois clique em **Liberar**.
2. Se a pessoa ainda não tem login no credenciamento, crie o usuário no Supabase: **Authentication › Users › Add user › Create new user**, com o mesmo e-mail e uma senha provisória, e marque **Auto Confirm User**.
3. Mande para ela o endereço do portal, o e-mail e a senha. No primeiro login, o vínculo é feito sozinho e as tarefas antigas aparecem em **Minhas tarefas**. Ela troca a senha clicando no próprio nome.

A lista completa das pessoas do Asana fica no fim da página **Importar do Asana**. Lá dá para corrigir o e-mail de cada uma antes de ela entrar e, depois que ela entrar, vincular à mão quem ficou sem vínculo.

Quem faz login sem estar liberado vê uma tela dizendo que o acesso ainda não foi liberado, e não lê nada.

## 6. Celular

No celular, abra `escoladoparlamentosp.netlify.app/mutirao/`:

- **iPhone:** Compartilhar › Adicionar à Tela de Início.
- **Android:** menu › Instalar app.

O Mutirão passa a abrir como um aplicativo.

## 7. Backup

Uma vez por semana, use o menu do espaço de trabalho › **Baixar backup**. O plano gratuito do Supabase não faz backup. Guarde o arquivo na pasta CEE.

## 6. Regras de acesso, lixeira e histórico (20/11/2026)

Rode também o `seguranca.sql` (SQL Editor › New query › cole › Run), depois do `banco.sql`. Pode rodar de novo sem perder dados.

- **Lixeira:** tudo o que é apagado fica 90 dias guardado. O administrador vê e devolve em: menu do espaço de trabalho › **Lixeira e versões anteriores**.
- **Versões anteriores:** as 20 últimas versões das configurações (meta), projetos, equipes e modelos ficam guardadas, para desfazer uma alteração errada.
- **Autoria:** quem grava cada registro é anotado pelo próprio banco.
- **Regras por tipo:** a caixa de entrada de cada pessoa só é vista por ela (e por quem mandou o aviso); comentário só é editado por quem escreveu; o histórico das tarefas não pode ser editado. Tarefas, projetos, salas, agenda e o resto continuam abertos a toda a equipe, como antes.
