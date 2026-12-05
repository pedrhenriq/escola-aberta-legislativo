# Código de estudo em portal-ep

Peças experimentais de inscrição, certificado, credenciamento e fluxo de trabalho. Fazem parte de um projeto pessoal de Pedro Henrique Campos.

> Projeto pessoal e independente, sem vínculo institucional. Não representa a Câmara Municipal de São Paulo nem a Escola do Parlamento, e não é um sistema oficial de nenhuma instituição.

O enquadramento do repositório está no [README da raiz](../README.md). Como as pastas se encontram está em [`ARQUITETURA.md`](ARQUITETURA.md). O que ainda é exemplo e o que já é configuração está em [`docs/generalizacao.md`](../docs/generalizacao.md).

| Pasta | Módulo |
|---|---|
| `portal/` | Site estático: fluxo de trabalho, participantes, certificados, mailing, peças visuais, credenciamento, vídeos |
| `banco/` | Banco (Supabase). `legado/` guarda os SQL antigos até virarem migrações numeradas |
| `servicos/participantes/` | Ponte de inscrições (Sympla ou planilha) para o banco |
| `servicos/videos/` | Motor de vídeos e operador |
| `servicos/diario-oficial/` | Rotina de exemplo que lê um Diário Oficial municipal |
| `design/` | Ferramentas de design (peças curtas sem IA) |
| `infra/` | Ferramentas de instalação, backup e manutenção |
