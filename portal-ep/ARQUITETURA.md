# Arquitetura

Código de estudo. As peças abaixo podem funcionar juntas ou ser lidas separadas. Este desenho não é sistema oficial de nenhuma instituição.

## Como as peças se encontram

```
Repositório
   │
   ▼
Portal (site estático)  ◄──►  Banco (migrações SQL)  ◄──►  Serviços
 páginas por módulo            Postgres ou Supabase         ponte de inscrições (Sympla ou planilha)
                                                            adaptador de exemplo de Diário Oficial
                                                            operador de vídeos
```

Princípios:

- Um módulo é uma pasta do repositório, com o seu próprio texto de leitura.
- O Mutirão é o fluxo de trabalho interno de exemplo: outros módulos pedem aprovação e gravam histórico nas iniciativas dele.
- Um banco e um login. Nenhum módulo traz um banco próprio.
- Trabalho de fundo roda onde quem experimenta o código configurar.
- Chaves secretas ficam só no `.env`, fora do git.
- As páginas do portal são HTML e JS estáticos, sem etapa de build.

### Módulos

| Módulo | Pasta | Função |
|---|---|---|
| Portal | `portal/` | Páginas do site (uma subpasta por serviço) e núcleo comum |
| Banco | `banco/` | Migrações SQL numeradas e reexecutáveis |
| Participantes | `servicos/participantes/` | Ponte de inscrições (Sympla ou planilha) para o banco, limpeza e perfis |
| Vídeos | `servicos/videos/` | Estilos, agentes, ferramentas e operador |
| Diário Oficial | `servicos/diario-oficial/` | Adaptador de exemplo que lê um diário oficial público |
| Design | `design/` | Peças visuais curtas, ao lado do editor de peças do portal |
| Infra | `infra/` | Notas de instalação, backup e serviços agendados |

## O que este desenho não fixa

Nome, órgão, endereço, marca, lista de salas e termos do diário vêm de configuração (`config/instituicao.exemplo.json` e os arquivos de `servicos/diario-oficial/`). O adaptador de diário aponta, por padrão, para um portal público e pode ser trocado por variáveis de ambiente.
