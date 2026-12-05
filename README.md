# Escola Aberta do Legislativo

**Estudo pessoal, de código aberto, sobre como a IA pode ajudar servidores públicos a resolver necessidades do próprio trabalho.**

*A personal, open-source study of how AI can help public servants meet needs in their own work. English summary below.*

> Projeto pessoal e independente, sem vínculo institucional. Não representa a Câmara Municipal de São Paulo nem a Escola do Parlamento, e não é um sistema oficial de nenhuma instituição.

---

## Por que este projeto existe

Pedro Henrique Campos mantém este repositório como iniciativa pessoal. O estudo observa como a inteligência artificial pode ajudar servidores públicos a resolver necessidades que aparecem no próprio trabalho, e experimenta formas de integrar e adaptar ferramentas de terceiros que escolas do legislativo já usam no dia a dia. Exemplos desse tipo de ferramenta são formulários como o Google Forms e plataformas de curso e evento como o Sympla.

A ideia é reunir essas experiências em peças modulares que qualquer escola do legislativo possa estudar e adaptar ao seu contexto: inscrições, certificados, credenciamento e fluxos de trabalho. O público imaginado são as escolas do legislativo, inclusive as que participam da ABEL. Cada casa continua com as ferramentas e os processos que já tem. Este código é material de estudo, para ser lido ao lado do que a área de tecnologia da casa já mantém.

O projeto é independente, não tem vínculo institucional e não representa nenhum órgão público.

## Princípios

- **Modular:** cada módulo pode ser lido sozinho ou ao lado dos outros. Quem for adaptar usa só o que fizer sentido no seu contexto.
- **Peças que se encontram:** quando os módulos estão juntos, o desenho prevê compartilhar pessoas, agenda e espaços. Um evento pode reservar a sala, abrir as inscrições e gerar os certificados.
- **Aberto:** código aberto, documentação em português e escrito para ser reaproveitado por quem trabalha em uma escola do legislativo.
- **Público por natureza:** o desenho leva em conta transparência, acessibilidade e proteção de dados pessoais (LGPD).

## Módulos em estudo

| Módulo | O que o estudo descreve |
|---|---|
| **Espaços** | Cadastro de salas e auditórios, reservas, conflitos de agenda e regras de uso |
| **Eventos e cursos** | Criação de eventos, programação, palestrantes, inscrições e lista de espera |
| **Credenciamento** | Check-in na entrada (QR code), controle de presença e emissão de certificados |
| **Diário Oficial** | Acompanhamento de publicações de interesse da escola, com alertas |
| **Pessoas** | Cadastro de participantes, servidores, docentes e parceiros |
| **Comunicação** | Divulgação dos eventos, agenda pública e um ponto de entrada no portal da escola |
| **Relatórios** | Indicadores de público, frequência e uso dos espaços |

Esses módulos são o mapa do estudo. O que já existe em código, e o que ainda é só desenho, está em [`docs/generalizacao.md`](docs/generalizacao.md).

## Onde a IA entra

- Leitura e resumo de publicações de Diário Oficial, com classificação do que importa para a escola.
- Apoio à redação de programação, convites e relatórios de eventos.
- Atendimento ao público sobre cursos e inscrições.
- Análise dos dados de participação para planejar a oferta de formação.

## Situação atual

O repositório reúne essa visão, notas de arquitetura e código experimental em [`portal-ep/`](portal-ep/LEIA-ME.md). Telas, textos e integrações ainda carregam nomes, cargos e fluxos de um exemplo concreto, como material para generalizar.

O inventário do que o código faz hoje, do que ainda é plano, e de como marca, módulos e integrações podem virar configuração está em [`docs/generalizacao.md`](docs/generalizacao.md). Um exemplo de configuração, com instituição fictícia, está em [`portal-ep/config/instituicao.exemplo.json`](portal-ep/config/instituicao.exemplo.json).

## Roteiro

1. Documentar a arquitetura e o modelo de dados comum aos módulos.
2. Publicar os primeiros módulos em forma reaproveitável: Espaços e Eventos.
3. Credenciamento e certificados.
4. Monitoramento do Diário Oficial com IA.
5. Conversar com outras escolas do legislativo que queiram ler o código, testar os módulos e contribuir.

## Quem mantém

Pedro Henrique Campos. Mestre em Administração Pública pela FGV-SP e doutorando em Ciência Política pela USP.

---

## English summary

Pedro Henrique Campos keeps this repository as a personal project. It studies how artificial intelligence can help public servants meet needs that come up in their own work, by trying ways to connect and adapt third-party tools that legislative schools already use (for example Google Forms, and course and event platforms such as Sympla).

The experiments are modular pieces any legislative school could study and adapt: registration, certificates, accreditation and everyday workflows. The intended readers are people who work in legislative schools, including those that take part in ABEL. Each school keeps the tools and processes it already has. This code is study material, meant to be read beside what an institution's technology team already maintains.

The project is independent. It has no institutional link and does not represent any public body.

> Personal, independent project, with no institutional link. It does not represent the São Paulo City Council (Câmara Municipal de São Paulo) or the Escola do Parlamento, and it is not an official system of any institution.

The modules under study are spaces, events and courses, check-in and certificates, Official Gazette monitoring, people, communications and reports. Each one can be read on its own or beside the others. AI, in this study, is a way to read and triage Official Gazette publications, help draft event materials, answer questions about courses and look at participation data.

The code under `portal-ep/` is study material. Screens, copy and integrations still carry names from one concrete example. See `docs/generalizacao.md`.

Roadmap: document the shared architecture and data model; publish reusable Spaces and Events modules; credentialing and certificates; Official Gazette monitoring with AI; talk with other legislative schools that want to read the code, try the modules and contribute.
