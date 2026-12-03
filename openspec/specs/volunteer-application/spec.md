# volunteer-application Specification

## Purpose

Gerir a submissão, documentação, validação e integração de
candidatos a voluntário na rede MobiCare.

## Requirements

### Requirement: Submissão de candidatura a voluntário

O sistema SHALL permitir a submissão de candidaturas a voluntário
através do portal público, incluindo dados pessoais, contactos,
disponibilidade horária, concelhos, características da viatura
e documentação, respeitando BR-08 e BR-11.

#### Scenario: TC-UC09-01 — Submissão com sucesso de candidatura elegível

- **GIVEN** a candidata Beatriz Santos, CC 14589234, NIF 234567890,
  residente em Ílhavo, acede ao portal em 20/11/2026 às 11:00
- **WHEN** preenche os dados pessoais, seleciona disponibilidade
  às terças e quintas das 09:00 às 13:00 em Aveiro e Ílhavo,
  anexa carta de condução válida, declara ausência de antecedentes
  impeditivos e submete a candidatura
- **THEN** o sistema cria a candidatura #CAND-052 com o estado
  «Pendente de Validação Documental»
- **AND** envia um e-mail de confirmação com a checklist documental
- **AND** gera uma notificação de triagem para a coordenação da IPSS
