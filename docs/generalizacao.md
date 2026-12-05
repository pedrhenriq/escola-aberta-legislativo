# Generalizar o código de estudo para qualquer escola do legislativo

> Projeto pessoal e independente, sem vínculo institucional. Não representa nenhum órgão público e não é um sistema oficial.

`portal-ep/` é código de estudo de Pedro Henrique Campos. O texto descreve como separar o que está escrito no código (nomes, cargos, fluxos, integrações) em configuração, módulo ou adaptador, para que uma escola do legislativo possa adaptar as peças no seu próprio contexto, ao lado das ferramentas que já usa.

Os nomes de órgãos, endereços, redes e URLs que aparecem nas tabelas são strings ainda gravadas nesse código. O papel delas neste texto é marcar o que sai do núcleo.

Este texto inventaria essas strings, diz como cada parte vira configuração, módulo ou adaptador, e propõe a ordem da migração. Não descreve o que a visão do README espera no futuro como se já estivesse pronto.

A leitura do código foi estática. O aplicativo não foi executado contra Supabase, Postgres, Docker nem o Diário Oficial.

## O que a visão pede e o que o código tem

O README lista módulos previstos. A tabela diz o que existe neste snapshot.

| Módulo na visão | No código de `portal-ep/` | Estado |
|---|---|---|
| Espaços | Não há cadastro de salas nem detecção de conflito. A migração `banco/004_arquivos_equipe.sql` cria baldes de arquivo. Reservas de 2026 e a escala presencial estão em JSON legado (`banco/legado/mutirao/reservas-2026.json`, `escala-padrao.json`). A agenda do Mutirão tem campo de local. Nomes de salas de uma casa específica estão numa lista em `portal/site/mutirao/index.html` (`CAM_ROOMS`). | parcial, não é um módulo |
| Eventos e cursos | Não há sistema de gestão de curso. Uma atividade importada do Sympla vira o curso do certificado, com disciplinas e docentes (`banco/016_cert_programa.sql`, `portal/site/participantes/certificados.js`). A inscrição não nasce aqui: vem do Sympla ou de planilha. | construído como certificado e inscrição externa, não como plataforma de curso |
| Credenciamento | Há dois sentidos diferentes. O módulo `portal/site/credenciamento/` é o edital de profissionais: candidaturas, mérito, pauta da CAC, memorando e publicação. O check-in de quem chega a um evento está no portal de participantes (`portal/site/participantes/`), com QR no navegador. | o edital está construído; o check-in de evento também, noutro módulo |
| Diário Oficial | `servicos/diario-oficial/doc_camara.py` é um adaptador de exemplo. Por padrão lê um diário oficial municipal público; a URL, o filtro de órgão, o rótulo e a regex de processo vêm de variável de ambiente. A tela de importar o JSON fica no Mutirão. O script que gravaria direto no banco (`diario.py`) não está no repositório. Não há classificador de IA neste código. | parcial |
| Pessoas | Login fechado: só entra quem está em `mutirao_members` (`banco/001_nucleo_equipe.sql`). Participantes de atividade vêm do Sympla (`banco/005_participantes.sql`). Não há cadastro aberto de servidores, docentes e parceiros. | construído para uma equipe fechada e uma base de inscritos |
| Comunicação | Gerador de HTML de mailing (`portal/site/mailing/`). Não é a agenda pública do portal da casa. | construído como mailing interno |
| Relatórios | Não há módulo de indicadores de público, frequência e uso de salas. | só na visão |

Fora dessa tabela, o snapshot tem peças que a visão ainda não nomeia e que já têm tela ou rotina: Mutirão (tarefas, aprovações, agenda, importação do Asana), Designer, vídeos (pedido, autorização, operador), animação, avaliação pública, descadastro, fila de aprovação de artes e uma consulta de voz avulsa.

## O que já foi desacoplado neste snapshot

Pouco. Os nomes do exemplo continuam no código para este inventário poder ser conferido arquivo a arquivo.

- `portal/site/instituicao.js` e `config/instituicao.exemplo.json` guardam nome, órgão, endereço, rodapé e uma lista `modulos`. A capa (`portal/site/index.html`) usa o nome e esconde o cartão quando a chave do módulo é `false`. A rota continua existindo.
- `servicos/certificados/enviar.py` monta o remetente e o texto do e-mail com `CERT_REMETENTE_NOME`, `CERT_ORGAO` e `PORTAL_URL`. O padrão é “Escola Exemplo”.
- O workflow `.github/workflows/publicar-portal.yml` não publica a cada push. Só roda manualmente, com o site Netlify de quem estiver experimentando o código.

O miolo (Mutirão, credenciamento, parser do Diário, papéis `ep_e_equipe` / `ep_e_admin`, textos de certificado, estilos de vídeo) continua com esses nomes escritos nele.

## Inventário do que o código ainda deixa escrito

### Marca, endereço e texto legal

| Onde | O que está fixo | Destino |
|---|---|---|
| Dezenas de HTML, inclusive documentos em `portal/site/documentos/` | nome, órgão, endereço e salas de exemplo, ainda escritos na página | campos de `instituicao` |
| `portal/site/ep-logo.svg`, `portal/site/certificado/brasao.svg`, `servicos/videos/marcas/` | os arquivos de marca da Câmara e da Escola foram trocados por um retângulo “Escola Exemplo” / “MARCA”. As cores do tema e o texto do manual de identidade continuam | `instituicao.logo` e `instituicao.brasao`; cada casa troca o arquivo |
| `banco/legado/mutirao/base-conhecimento-importar.json` | verso do certificado traz um texto legal de exemplo. O CNPJ é o placeholder `00.000.000/0001-00` | `instituicao.cnpj` e texto legal configurável |
| `portal/site/documentos/estrategia-de-comunicacao/briefing-do-site.html` e páginas do Parlamento Jovem | e-mail, telefone e redes sociais são placeholders (`example.com`, um handle de exemplo) | `instituicao.email` e `instituicao.telefone` |
| `servicos/certificados/enviar.py` e `banco/003_mutirao_push.sql` | host de portal de exemplo | `portalUrl` |

### Organograma e papéis

Não há papéis genéricos. Há “é da equipe?” e “é admin?”, mais cargos escritos no texto.

| Onde | O que está fixo | Destino |
|---|---|---|
| `banco/001_nucleo_equipe.sql` | `mutirao_is_member`, `mutirao_is_admin`, e os apelidos `ep_e_equipe()` e `ep_e_admin()` | papéis com nome configurável; os apelidos `ep_` saem |
| `servicos/diario-oficial/termos.json` | Diretoria, Coordenação, Diretora-Presidente, Diretor Acadêmico, Diretora Executiva, Comissão de Avaliação e Credenciamento | cargos da instituição |
| `portal/site/participantes/certificados.js` e `banco/006_certificados.sql` | quem assina depende da presidência, da direção acadêmica e das férias da presidência | regra de assinatura configurável |
| `portal/site/credenciamento/index.html` | “Pauta da CAC”, cargo “Diretora Executiva” no memorando | módulo de credenciamento com papéis da casa |
| `portal/site/mutirao/index.html` | modelos de tarefa citam Deliberação da Diretoria, Memorando à SGA.1, Ato 1.388/2017, Lei 14.133/2021, QPLC-5 | modelos de fluxo da instituição, não do núcleo |
| `banco/PLANO-MIGRACOES.md` | `014_rh_permissoes.sql` (escala, férias, trocas) ainda não existe | módulo de RH, hoje só planejado |

### Vocabulário e programas de uma escola só

| Onde | O que está fixo | Destino |
|---|---|---|
| `portal/site/mutirao/` | “Mutirão” como nome do gerenciador | nome de módulo traduzível; o código pode continuar, o rótulo não |
| `portal/site/documentos/parlamento-jovem/` | programa Parlamento Jovem, edição 2026 | pacote opcional de programa |
| Designer e mailing | “Revista Parlamento e Sociedade” | conteúdo de exemplo, não do núcleo |
| `servicos/videos/estilos/` | estilos com o nome da casa (`zine-pj`, `boletim-escola`, `camara-numeros`, `orcamento-lapis` e outros) | plugins de estilo; vários textos assumem a Câmara |
| `CAM_ROOMS` no Mutirão | Sala Sérgio Vieira de Mello, Tiradentes, Salão Nobre, Oscar Pedroso Horta, Prestes Maia, Freitas Nobre, Plenário 1º de Maio | lista de espaços da instituição |

### Diário Oficial: uma fonte, um parser, termos de um exemplo

Tudo está em `servicos/diario-oficial/doc_camara.py` e `termos.json`.

- A URL padrão é a de um diário oficial municipal público. `DIARIO_URL` troca o endereço.
- O HTML esperado tem `h2.orgao`, `h3.unidade`, `article.publicacao` e o select `#selectEdicoes`. A edição é pedida com POST `hdnIdEdicao`.
- Entra o órgão cujo nome normalizado contém o filtro (`DIARIO_ORGAO`; o padrão casa um órgão municipal).
- Cada ato é recortado por uma regex (`PORTARIA`, `DESPACHO`, `EDITAL` e outras).
- A relevância alta procura o nome de exemplo da escola, programas de exemplo e palavras como credenciamento e pós-graduação. A média procura curso, capacitação e cooperação.
- `termos.json` acrescenta atos e uma lista de interesse de exemplo (órgãos e parceiros).
- O número de processo usa uma regex genérica (`DIARIO_PROCESSO_RE`) e liga a publicação à iniciativa.
- `estado.json` guarda a data da última coleta desta instalação.

Uma segunda casa quebra nesse desenho se o diário for de outro município ou de um estado, se o órgão não se chamar Câmara Municipal, ou se o HTML do portal for outro.

### Integrações com nome fixo

| Onde | O que está fixo | Destino |
|---|---|---|
| `servicos/participantes/ponte/config.py` | API do Sympla como fonte de inscrição | adaptador de inscrições (Sympla, planilha, formulário próprio) |
| `docker-compose.yml` e `ponte/chatwoot.py` | Chatwoot em localhost. O exemplo deixa a integração desligada; o código continua | módulo opcional, candidato a sair do núcleo |
| `servicos/certificados/enviar.py` | Brevo em `api.brevo.com` | adaptador de e-mail |
| `servicos/videos/ferramentas/voz.py` | ElevenLabs; a guia de vídeos cita a voz “Mariana” | adaptador de voz (ElevenLabs, Piper ou nenhum) |
| `servicos/videos/ferramentas/envios.py` | Object Storage da Oracle em `sa-saopaulo-1` | adaptador de armazenamento |
| `portal/site/ep-pecas.js` | biblioteca de arquivos no SharePoint (o host já é placeholder) | adaptador de arquivos |
| `portal/site/mutirao/index.html` | importação do Asana | carga inicial, não o funcionamento do dia a dia |
| `portal/site/consultas/voz/` | formulário Netlify sobre a voz das divulgações da Escola | peça avulsa, desligável |

## Arquitetura sugerida

Quatro camadas. Uma escola liga a primeira e escolhe o resto.

1. **Instituição.** Um arquivo só (o JSON de exemplo já esboça os campos): nome, sigla, órgão, endereço, contatos, URL pública, logo, cores, texto legal do certificado, lista de espaços, cargos e modelos de documento. Sem isso, nenhuma tela escreve “Escola Exemplo”.
2. **Núcleo, sempre presente.** Login, pessoas da equipe, papéis, agenda mínima e armazenamento de arquivo. Os nomes de função deixam de ser `ep_` e `mutirao_`. O papel deixa de ser um booleano “admin” e passa a ser uma lista (equipe, coordenação, quem assina certificado, quem autoriza vídeo).
3. **Módulos, cada um com liga/desliga.** Mutirão (trabalho interno), participantes e inscrições, certificados, mailing, credenciamento de profissionais, vídeos, designer, animação, documentos. `modulos` na configuração já esconde o cartão da capa. O passo seguinte é a rota e o menu de cada módulo consultarem a mesma chave, e o banco não exigir a tabela de um módulo desligado.
4. **Adaptadores, atrás de uma interface pequena.**
   - Inscrições: `listarAtividades()`, `listarInscritos(atividade)`. Sympla é o primeiro. Planilha é o segundo.
   - Diário Oficial: `edicoes(data)`, `publicacoes(edicao)`, `relevancia(texto, termos)`. O coletor da Prefeitura de São Paulo é o primeiro. Outro município implementa o mesmo contrato. Os termos de relevância vêm da instituição, não do código.
   - Arquivos: salvar, abrir link, pasta da iniciativa. Supabase, disco, SharePoint ou Oracle são implementações.
   - E-mail e voz: o mesmo critério. Se a escola não emite certificado por e-mail, o adaptador não é configurado e a fila não roda.

Idioma: a interface está em português do Brasil e não tem catálogo de strings. O primeiro ganho não é traduzir para outra língua. É tirar do código as frases que nomeiam uma casa (“avise o responsável”, “Pauta da CAC”, “Vídeos EP”) e deixá-las em arquivos de texto por módulo. Outra língua fica para quando uma escola de fora do Brasil pedir.

Programas como Parlamento Jovem, Revista e visitas do CCI não são módulos da plataforma. São conteúdo. Entram como exemplos em `exemplos/`, não no núcleo.

## Plano de migração

Cada passo deixa o snapshot anterior ainda executável. Nenhum passo apaga esse snapshot antes de o núcleo novo cobrir o mesmo caso.

1. **Instituição na capa e no certificado.** Feito neste snapshot, nos dois pontos citados acima. Conferir se o placeholder aparece em `http://localhost:8090` e se um `modulos.videos: false` esconde só o cartão.
2. **Espaços como dado.** Tirar `CAM_ROOMS` do Mutirão e ler a lista que está na configuração. O JSON de reservas de 2026 permanece como exemplo de importação, com nomes de pessoas já trocados.
3. **Textos legais e de contato.** Verso do certificado, rodapé das páginas públicas e briefing passam a ler a instituição. As páginas do Parlamento Jovem saem do menu padrão e vão para um exemplo.
4. **Papéis.** Criar a tabela de papéis e fazer `ep_e_equipe` / `ep_e_admin` virarem consultas a ela. A assinatura do certificado e a autorização de vídeo usam papel, não o prenome de um cargo.
5. **Bandeira de módulo de ponta a ponta.** Cada pasta em `portal/site/` e cada grupo de migrações declara o módulo. A capa, o menu e um script de migração só sobem o que está ligado. Credenciamento (CAC, edital) e vídeos são os primeiros a precisar disso, porque uma escola pequena pode não ter nenhum dos dois.
6. **Adaptador do Diário.** O arquivo atual já lê URL, filtro de órgão, rótulo e regex de processo do ambiente, e continua sendo o adaptador de exemplo. O passo seguinte é extrair o contrato (edição, publicação, termo) e deixar este arquivo como uma implementação. Os termos do exemplo saem de `termos.json` e vão para o exemplo da instituição. Sem `diario.py` no repositório, a importação continua sendo o JSON na tela do Mutirão até alguém escrever o gravador em cima do contrato novo.
7. **Adaptador de inscrições.** A ponte Sympla implementa o contrato. O portal de participantes deixa de mencionar Sympla no fluxo principal. Chatwoot sai do caminho padrão.
8. **Adaptadores de arquivo, e-mail e voz.** Oracle, SharePoint, Brevo e ElevenLabs viram opções. O padrão de desenvolvimento é disco local e nenhum e-mail.
9. **Estilos de vídeo e designer.** Os estilos com texto de uma casa específica viram um pacote de exemplo. Um estilo vazio prova que um motor novo não precisa desse texto.
10. **Teste de fumaça com a instituição de exemplo.** O `banco/teste/rodar.sh` já existe e imita o Supabase. O critério de pronto da generalização é esse script mais a capa com todos os módulos desligáveis, sem a string “Escola Exemplo” no núcleo. Ela pode continuar nos exemplos.

## O que este plano não faz

Não reescreve o Mutirão agora. Não promete que Espaços, relatórios ou a leitura do Diário por IA já existam. Não junta o credenciamento de profissionais com o check-in de evento: são módulos diferentes e a visão do README usa a mesma palavra para os dois. Quem for escrever um post público deve usar a tabela do começo deste arquivo, não a lista de módulos previstos, para dizer o que já está construído.
