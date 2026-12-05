# Escola Aberta do Legislativo

**Uma plataforma aberta e modular para a gestão de Escolas do Parlamento e Escolas do Legislativo.**

*An open, modular management platform for Brazil's legislative schools. English summary below.*

---

## Por que este projeto existe

No Brasil, Câmaras Municipais, Assembleias Legislativas e o Congresso mantêm Escolas do Legislativo. São centenas de instituições que fazem formação de servidores, educação para a cidadania e aproximação entre o Parlamento e a sociedade. Quase todas lidam com os mesmos problemas: espaços e auditórios disputados, eventos e cursos com inscrição e credenciamento, certificados, comunicação e acompanhamento do Diário Oficial. Cada uma resolve isso do seu jeito, em geral com planilhas, formulários soltos e sistemas que não conversam entre si.

A **Escola Aberta do Legislativo** propõe uma base comum, de código aberto, que qualquer escola possa adotar inteira ou em partes.

## Princípios

- **Modular:** cada módulo funciona sozinho ou integrado aos outros. A escola liga só o que precisa.
- **Gestão integrada:** quando os módulos estão juntos, compartilham pessoas, agenda e espaços. Um evento já reserva a sala, abre as inscrições e gera os certificados.
- **Aberto:** código aberto, documentação em português e pensado para ser reaproveitado por outras casas legislativas.
- **Público por natureza:** foco em transparência, acessibilidade e proteção de dados pessoais (LGPD).

## Módulos previstos

| Módulo | O que faz |
|---|---|
| **Espaços** | Cadastro de salas e auditórios, reservas, conflitos de agenda e regras de uso |
| **Eventos e cursos** | Criação de eventos, programação, palestrantes, inscrições e lista de espera |
| **Credenciamento** | Check-in na entrada (QR code), controle de presença e emissão de certificados |
| **Diário Oficial** | Acompanhamento automático de publicações de interesse da escola, com alertas |
| **Pessoas** | Cadastro único de participantes, servidores, docentes e parceiros |
| **Comunicação** | Divulgação dos eventos, agenda pública e integração com o portal da escola |
| **Relatórios** | Indicadores de público, frequência e uso dos espaços |

## Onde a IA entra

- Leitura e resumo das publicações do Diário Oficial, com classificação do que importa para a escola.
- Apoio à redação de programação, convites e relatórios de eventos.
- Atendimento ao público sobre cursos e inscrições.
- Análise dos dados de participação para planejar a oferta de formação.

## Situação atual

O projeto nasce da experiência da Escola do Parlamento da Câmara Municipal de São Paulo, onde já está em desenvolvimento um sistema interno de gestão. Este repositório reúne a visão, a arquitetura dos módulos e, aos poucos, os componentes que forem abertos.

## Código de referência

O sistema interno da Escola do Parlamento está em [`portal-ep/`](portal-ep/LEIA-ME.md), como snapshot sanitizado e sem o histórico do repositório original. É a implementação de referência daquela escola, não o produto genérico descrito acima: a maior parte das telas, dos textos e das integrações ainda assume a Câmara Municipal de São Paulo.

O que esse código realmente contém, o que ainda é plano, e como transformar marca, módulos e integrações em configuração está em [`docs/generalizacao.md`](docs/generalizacao.md). O exemplo de configuração da instituição está em [`portal-ep/config/instituicao.exemplo.json`](portal-ep/config/instituicao.exemplo.json).

## Roadmap

1. Documentar a arquitetura e o modelo de dados comum aos módulos.
2. Publicar os primeiros módulos: Espaços e Eventos.
3. Credenciamento e certificados.
4. Monitoramento do Diário Oficial com IA.
5. Convidar outras Escolas do Legislativo para testar e contribuir.

## Quem mantém

Pedro Henrique Campos, servidor da Escola do Parlamento da Câmara Municipal de São Paulo. Mestre em Administração Pública pela FGV-SP e doutorando em Ciência Política pela USP.

---

## English summary

Brazil's municipal, state and federal legislatures run hundreds of *Legislative Schools*. These institutions train public servants and offer civic education to citizens. They all face the same operational problems: room and auditorium booking, events and courses with registration and check-in, certificates, communications, and keeping track of the Official Gazette (*Diário Oficial*). Most of them handle this with spreadsheets and disconnected tools.

**Escola Aberta do Legislativo** is an open-source, modular platform for these schools. Each module (spaces, events, credentialing, Official Gazette monitoring, people, communications, reporting) works standalone or integrated with the others. AI is used to read and triage Official Gazette publications, help draft event materials, answer citizens' questions and analyze participation data.

The project grows out of an internal management system under development at the Escola do Parlamento of São Paulo's City Council. The goal is to make it reusable by any legislative school in Brazil.

A sanitized snapshot of that internal system is in `portal-ep/`, labeled as the reference implementation. It is not yet the generic product. See `docs/generalizacao.md`.
