# portal-ep — código experimental

> Projeto pessoal e independente, sem vínculo institucional. Não representa a Câmara Municipal de São Paulo nem a Escola do Parlamento, e não é um sistema oficial de nenhuma instituição.

Este diretório guarda código de estudo de Pedro Henrique Campos: telas, rotinas e notas para experimentar módulos de inscrição, certificado, credenciamento e fluxo de trabalho.

Nomes, cargos, fluxos, textos e integrações que ainda aparecem no código são de um exemplo concreto, à espera de virar configuração. A capa e o e-mail de certificado já leem placeholders (`portal/site/instituicao.js` e `config/instituicao.exemplo.json`). O restante está inventariado em [`docs/generalizacao.md`](../docs/generalizacao.md).

Antes da publicação, segredos e dados pessoais foram trocados por placeholders.

## Como ver o site neste computador

Na raiz deste repositório:

```sh
python3 portal-ep/portal/homologacao/servidor.py
```

Abre `http://localhost:8090` e serve `portal/site`. O login não completa sem um projeto Supabase: preencha `portal/site/mutirao/config.js` e `portal/site/credenciamento/config.js` com `SUPABASE_URL` e `SUPABASE_ANON_KEY` (veja `.env.example`). A guarda de login (`portal/netlify/edge-functions/guarda.ts`) só roda no Netlify.

## O que não sobe só com esse comando

- Banco: `sh portal-ep/banco/teste/rodar.sh` exige Postgres 16 e o usuário de sistema `postgres`.
- Ponte de inscrições: `portal-ep/servicos/participantes/iniciar.sh` exige Docker.
- Coletor de Diário Oficial de exemplo: `python3 portal-ep/servicos/diario-oficial/doc_camara.py desde`, com `beautifulsoup4`, `lxml` e `curl`.
- E-mail de certificado e operador de vídeo: variáveis em `.env.example`. Nenhum valor real está no snapshot.
