# portal-ep — implementação de referência

Este diretório é um **snapshot sanitizado** do sistema interno da Escola do Parlamento da Câmara Municipal de São Paulo. A fonte foi o ramo `main` do repositório privado `escoladoparlamentosp/portal-ep`, commit `da523ca6778c54d42757c205ae9a8d5c958eb2ba`. Não há histórico git dessa origem aqui.

Não é o produto genérico da Escola Aberta do Legislativo. Nomes, cargos, fluxos, textos legais e integrações ainda descrevem aquela escola. A capa e o e-mail de certificado já leem placeholders de instituição (`portal/site/instituicao.js` e `config/instituicao.exemplo.json`). O restante está inventariado em [`docs/generalizacao.md`](../docs/generalizacao.md).

O que foi tirado ou trocado antes da publicação está em [`SANITIZACAO.md`](SANITIZACAO.md).

## Como ver o site neste computador

Na raiz deste repositório:

```sh
python3 portal-ep/portal/homologacao/servidor.py
```

Abre `http://localhost:8090` e serve `portal/site`. O login não completa sem um projeto Supabase: preencha `portal/site/mutirao/config.js` e `portal/site/credenciamento/config.js` com `SUPABASE_URL` e `SUPABASE_ANON_KEY` (veja `.env.example`). A guarda de login (`portal/netlify/edge-functions/guarda.ts`) só roda no Netlify.

## O que não sobe só com esse comando

- Banco: `sh portal-ep/banco/teste/rodar.sh` exige Postgres 16 e o usuário de sistema `postgres`.
- Ponte de inscrições: `portal-ep/servicos/participantes/iniciar.sh` exige Docker.
- Coletor do Diário Oficial: `python3 portal-ep/servicos/diario-oficial/doc_camara.py desde`, com `beautifulsoup4`, `lxml` e `curl`.
- E-mail de certificado e operador de vídeo: variáveis em `.env.example`. Nenhum valor real está no snapshot.
