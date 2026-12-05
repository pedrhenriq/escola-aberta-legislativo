# Mutirão: colocar a versão de homologação no ar

Roteiro para sair da homologação local e publicar em `escoladoparlamentosp.netlify.app/mutirao/`.
Faça na ordem. Os passos 1 a 3 são no Supabase (projeto **credenciamento-ep**).

## 1. Conferir o banco

O `banco.sql` já foi executado e não precisa rodar de novo. As telas criadas depois (Base de conhecimento, cofre, NUCE, virada de ano, modelos) usam a mesma tabela `mutirao_docs` e **não exigem nenhuma alteração no banco**.

## 2. Cadastrar a equipe

1. **SQL Editor › New query**, cole o conteúdo de `usuarios.sql` e clique em **Run**.
2. O resultado é uma tabela com nome, e-mail e **senha provisória** de cada pessoa. Copie ou exporte **antes de fechar a aba**: as senhas não aparecem de novo.
3. Quem já tinha login (você, e quem usa o credenciamento) aparece como "já tinha login" e continua com a senha atual.
4. **Teste antes de distribuir:** numa janela anônima, entre no Mutirão com uma das contas novas. Deve aparecer a tela "Crie a sua senha". Se o login for recusado, não distribua as senhas e me avise.

Se uma senha se perder, ou alguém esquecer a sua: `usuarios-nova-senha.sql` (troque o e-mail na linha marcada).

## 3. Conferir as configurações de login

Em **Authentication › Sign In / Providers**:

- **Allow new users to sign up:** desligado.
- **Confirm email:** indiferente (as contas já nascem confirmadas).
- **Minimum password length:** 10, para combinar com a tela do Mutirão.

## 4. Publicar

1. Guarde a versão que está no ar: copie `site-ep-netlify` para um zip em `_arquivos/versoes-do-site/`.
2. Solte a pasta `site-ep-netlify` no Netlify, como de costume.
3. Abra `escoladoparlamentosp.netlify.app/mutirao/`, entre com a sua conta e recarregue com Ctrl/Cmd+Shift+R (o aplicativo guarda a versão antiga no navegador).

## 5. Primeiros ajustes dentro do Mutirão (você)

1. **Importar do Asana:** 02_EDUCA, só tarefas em aberto.
2. **Vincular as pessoas do Asana:** quem tem o mesmo e-mail se liga sozinho. Contas de exemplo que não casam pelo e-mail precisam de vínculo à mão no fim da página Importar do Asana (nomes fictícios: Maria Exemplo, Diego Exemplo e Tiago Exemplo).
3. **Escala presencial › Equipe:** vínculo de cada pessoa (diretoria, coordenação, servidor, comissionado, estagiário) e quem coordena o RH.
4. **Cargas iniciais:** `reservas-2026.json` em Controle de salas › Importar reservas; `escala-padrao.json` em Escala presencial › Importar escala-padrão; `base-conhecimento-importar.json` em Base de conhecimento › Importar (JSON).
5. **NUCE:** definir a coordenação e criar o projeto do núcleo. **Base de conhecimento › Cofre:** criar a frase-mestra.
6. **Modelos e processos › Modelos prontos:** adicionar os que for usar.
7. **Baixar backup** ao final do primeiro dia.

## 6. Entregar os acessos

Para cada pessoa: endereço do Mutirão, e-mail e senha provisória. No primeiro acesso ela cria a própria senha. Depois de entregar, apague o arquivo ou a anotação com as senhas provisórias.

## O que fica para depois

- **Permissões do RH no banco.** Hoje a separação do RH (férias, escala, pedidos de troca) é feita pela tela; qualquer pessoa da equipe com conhecimento técnico conseguiria gravar nessas coleções. Não é impedimento para publicar para as 17 pessoas, mas convém fechar. Exige teste com duas contas no banco real.
- **Assinatura do calendário no Outlook.** Continua por arquivo `.ics` baixado.
