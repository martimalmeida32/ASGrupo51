# ADR-002 — Estratégia de testes

## Estado
Aceite pelo Grupo 51. Aprovação confirmada em 16/12/2026.

## Contexto
A Iteração 5 exige a verificação automática dos dois incrementos
do MobiCare e a prevenção de regressões.

## Decisão
Utilizar Playwright Test em dois níveis:

- Testes de API: verificar regras de negócio e valores de fronteira.
- Testes end-to-end: verificar os fluxos principais pela interface.

Cada caso de teste da SRS terá pelo menos um teste automático
e cada slice terá pelo menos um teste end-to-end.

Os títulos dos testes começam pelo identificador do caso de teste
da SRS, por exemplo TC-UC01-01.

Os dados de teste serão isolados e repostos entre testes.
Os serviços externos, como o envio de SMS, serão simulados.

## Integração contínua
Utilizar GitHub Actions para executar a compilação, os testes
Playwright e a validação OpenSpec em cada Pull Request
e integração no ramo main.

## Consequências
- Maior rastreabilidade entre requisitos, implementação e testes.
- Deteção antecipada de regressões.
- Necessidade de manutenção dos testes e dados de teste.
