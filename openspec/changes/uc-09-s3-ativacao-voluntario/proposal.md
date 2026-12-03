# Proposal

## Why

Após a validação documental, a coordenação da IPSS necessita
de registar a entrevista e a formação inicial do candidato,
permitindo a sua integração na rede de voluntários.

## What Changes

- Implementar o UC-09-S3 (SCRUM-95).
- Registar o parecer da entrevista.
- Registar a conclusão da formação inicial.
- Suportar a primeira viagem tutelada.
- Ativar o perfil do voluntário após verificação dos requisitos.
- Emitir uma credencial digital individual.
- Disponibilizar o voluntário para atribuição de viagens.
- Implementar o teste TC-UC09-04.

## Capabilities

### New Capabilities

Nenhuma.

### Modified Capabilities

- `volunteer-application`: formação e ativação de voluntários.

## Impact

- Novas operações na API.
- Persistência dos perfis de voluntários em SQLite.
- Interface de formação e ativação.
- Integração com a seleção de transporte.
- Testes Playwright.
- Aplicação dos ADR-001 e ADR-002.