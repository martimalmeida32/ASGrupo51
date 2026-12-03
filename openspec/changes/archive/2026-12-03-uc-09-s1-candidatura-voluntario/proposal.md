# Proposal

## Why

O MobiCare necessita de permitir a candidatura de novos voluntários
através do portal público, centralizando os dados pessoais e a
documentação necessária para posterior validação pela IPSS.

## What Changes

- Implementar o slice UC-09-S1 (SCRUM-93).
- Disponibilizar um formulário de candidatura.
- Permitir o registo de contactos, disponibilidade e dados da viatura.
- Permitir o upload da documentação exigida.
- Registar a candidatura como Pendente de Validação Documental.
- Enviar confirmação ao candidato e notificar a coordenação.
- Implementar o caso de teste TC-UC09-01.
- Respeitar as regras BR-08 e BR-11.

## Capabilities

### New Capabilities

- `volunteer-application`: submissão e gestão de candidaturas
  a voluntário.

### Modified Capabilities

Nenhuma.

## Impact

- Nova interface de candidatura no frontend.
- Novas operações na API.
- Persistência das candidaturas em SQLite.
- Integração com o módulo de notificações.
- Testes automáticos Playwright.
- Respeito pelos ADR-001 e ADR-002.