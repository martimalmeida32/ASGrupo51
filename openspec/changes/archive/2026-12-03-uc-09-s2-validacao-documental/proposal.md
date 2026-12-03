# Proposal

## Why

A coordenação da IPSS necessita de verificar a documentação
dos candidatos a voluntário antes da sua aprovação,
garantindo o cumprimento dos requisitos legais.

## What Changes

- Implementar o UC-09-S2 (SCRUM-94).
- Disponibilizar uma interface de validação documental.
- Verificar a validade do certificado de registo criminal.
- Permitir a rejeição de documentos inválidos.
- Registar as justificações no histórico de auditoria.
- Notificar o candidato quando forem necessárias correções.
- Implementar os testes TC-UC09-02 e TC-UC09-03.

## Capabilities

### New Capabilities

Nenhuma.

### Modified Capabilities

- `volunteer-application`: acrescentar a validação documental
  ao processo de candidatura existente.

## Impact

- Novas operações na API.
- Atualização da persistência em SQLite.
- Interface de validação documental.
- Notificações simuladas por e-mail e SMS.
- Testes Playwright.
- Aplicação dos ADR-001 e ADR-002.