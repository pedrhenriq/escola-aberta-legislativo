> **Atualização 30/11/2026:** no portal 2.0 o banco dos vídeos vem de `banco/011_videos.sql` + `banco/013_videos_login_e_autorizacao.sql` (login único do Mutirão, sem código de acesso, cada pedido autorizado pelo responsável no Mutirão). Os passos abaixo valem só para o serviço antigo.

# Instalação do serviço de vídeos (primeira vez)

São quatro partes: o banco (Supabase), o site (Netlify), o Claude Code e o operador (no Mac). Faça na ordem.

## 1. Banco no Supabase da EP (5 min)

1. Entre no Supabase e abra o projeto da EP (o do Parlamento Jovem).
2. Abra o arquivo `banco.sql` desta pasta e troque `TROQUE-ESTE-CODIGO` (linha do código de acesso) pela palavra que a equipe vai usar para entrar.
3. No Supabase, vá em **SQL Editor**, cole o arquivo inteiro e clique em **Run**. Deve terminar sem erro. Nada do banco do PJ é alterado: tudo começa com `video_`.
4. Vá em **Project Settings → API Keys** e anote:
   - a URL do projeto (`https://….supabase.co`);
   - a chave **publishable** (`sb_publishable_…`): vai para o site;
   - a chave **secret** (`sb_secret_…`): fica só no Mac. Não cole no site nem no chat.

## 2. Site (Netlify)

1. A pasta `videos/` já está dentro de `portal EP/site-ep-netlify/`, e a home ganhou o cartão "Vídeos".
2. Abra `site-ep-netlify/videos/config.js` e cole a URL e a chave publishable nos dois lugares indicados.
3. Suba o site no Netlify como de costume. O endereço do serviço fica `/videos/`.

## 3. Claude Code no Mac (uma vez)

No Terminal:

```
curl -fsSL https://claude.ai/install.sh | bash
claude
```

Na primeira vez o `claude` abre o login: escolha entrar com a conta Claude (assinatura Pro/Max), não com chave de API. Depois de logado, digite `/exit`.
Confira que **não** existe `ANTHROPIC_API_KEY` no Terminal (`echo $ANTHROPIC_API_KEY` deve sair vazio); se existir, o Claude Code cobra pela API em vez da assinatura.

## 4. Operador (cada vez que for ligar o serviço)

No Terminal:

```
cd ~/escola-legado/videos-ep
export SUPABASE_URL="https://….supabase.co"
export SUPABASE_SECRET="sb_secret_…"
export ELEVENLABS_API_KEY="…"
python3 ferramentas/operador.py
```

Deixe a janela aberta: enquanto ela estiver rodando (e o Mac ligado e sem dormir), o portal mostra "operador ligado". Para parar, Ctrl+C. O registro fica em `projetos/operador.log`, e cada pedido ganha uma pasta em `projetos/<id>/`.

Para o Mac não dormir enquanto o operador roda, use `caffeinate -i python3 ferramentas/operador.py` no lugar do último comando.

## Quem faz o quê

- **Estagiário:** envia o pedido em `/videos/` com o código de acesso.
- **Equipe (revisor):** aprova logos, fatos e locução, direção de voz, voz e prévia, ou pede ajuste.
- **Operador (o Mac):** roda cada etapa e devolve o resultado. Nas etapas com IA usa o Claude Code com o Sonnet.

Nesta versão qualquer pessoa com o código pode aprovar. Se precisar separar quem pede de quem aprova, o próximo passo é login individual, como no credenciamento.

## Atualização de 14/11: links de 24 h e 20 estilos

1. **Banco:** rode `banco-v2-links.sql` no SQL Editor do Supabase (uma vez). Ele cria o pedido de "gerar os links de novo" e começa a contar o prazo dos pedidos já feitos.
2. **Operador:** reinicie o `operador.py`. A cada 10 minutos ele apaga do servidor os arquivos dos pedidos parados há mais de 24 horas (as cópias ficam em `projetos/<id>/`) e atende os pedidos de "gerar os links de novo". Logos e anexos enviados pelos estagiários saem do servidor assim que o operador os baixa.
3. **Estilos no site:** depois de mudar qualquer estilo em `estilos/`, rode `python3 ferramentas/publicar_estilos.py "../portal EP/site-ep-netlify/videos"` e suba o site de novo. Ele gera `videos/estilos.js` e copia as imagens; não mexe no `config.js`.

## Atualização de 16/11: voltar etapas, refazer o vídeo e trocar logos

1. **Banco:** rode, na ordem, `banco-v3-voltar.sql` e `banco-v4-logos.sql` no SQL Editor do Supabase. Podem rodar de novo sem problema.
2. **Operador:** reinicie o `operador.py`. A etapa de imagem passa a usar o Opus (`--modelo-imagem`).
3. **Trocar logo:** na página do pedido, "Trocar ou acrescentar logo de parceiro" aceita um logo para fundo claro e outro para fundo escuro. Até a imagem, o operador só prepara o logo de novo; da prévia em diante, a IA troca só os logos no vídeo e sai uma prévia nova. Os arquivos antigos ficam em `projetos/<id>/parceiros/_anteriores/`.
4. **Fundo da assinatura:** rode também `banco-v5-assinatura.sql`. O pedido passa a ter a escolha do fundo da régua de logos (claro, escuro ou "o estilo decide"); o operador escreve a escolha no `pedido.md` e o relatório de logos avisa quando falta a versão do logo para o fundo escolhido.
5. **Prefeitura de São Paulo (opcional):** rode `banco-v6-prefeitura.sql`. Os logos ficam em `marcas/opcionais/prefeitura/` e só são copiados para o projeto quando a equipe escolhe "Incluir junto com os parceiros" ou "Só a Prefeitura" no portal.

## Atualização de 19/11: edição de vídeo gravado

1. **Banco:** rode `banco-v7-edicao.sql` no SQL Editor do Supabase. Cria o tipo de pedido "edição", as etapas dele e a lista de pastas do SharePoint. Pode rodar de novo sem problema.
2. **SharePoint:** escolha (ou crie) uma pasta da biblioteca da Escola para os vídeos, por exemplo `Vídeos EP`, com duas subpastas: `brutos` e `entregas`. Sincronize essa pasta no Mac do operador (no SharePoint, botão **Sincronizar** ou **Adicionar atalho a Meus arquivos**; ela aparece em `~/Library/CloudStorage/OneDrive-…`). Cada projeto é uma pasta dentro de `brutos`, com os vídeos do jeito que saíram do celular.
3. **Motor de edição no Mac:** no Terminal, `sh instalacao/edicao-mac.sh` (uns 15 minutos na primeira vez; baixa o Whisper e o DeepFilterNet).
4. **operador.env:** acrescente `EDICAO_PY`, `EDICAO_DF_PY` e `SHAREPOINT_VIDEOS` (o caminho da pasta sincronizada; o script do passo 3 mostra os dois primeiros). Opcional: `SHAREPOINT_WEB`, o endereço web da mesma pasta.
5. **Operador:** reinicie. No começo do registro aparece "edição de vídeo gravado: SharePoint em …". A cada 5 minutos ele publica no portal a lista das pastas de `brutos`.
6. **Estilos no site:** `python3 ferramentas/publicar_estilos.py "../portal EP/site-ep-netlify/videos"` (o Escola-Vox Riso entra só no formulário de edição) e suba o site.

Arquivos pesados não passam pelo Supabase: a prévia (540×960, uns 12 MB) e a cópia leve do vídeo final sobem com o prazo de 24 h de sempre; o original fica no SharePoint, em `entregas/<projeto>/`.
