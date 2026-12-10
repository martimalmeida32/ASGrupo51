## Why

Aplicar a decisão do CR-01 (SCRUM-134), registada em `docs/cr/CR-01.md`, para dar ao condutor mais cinco minutos para iniciar a deslocação.

## What Changes

- Acionar o transporte de regresso 30 minutos antes do fim previsto da consulta.
- Atualizar o cenário TC-UC04-01 e o respetivo teste Playwright.

## Capabilities

### Modified Capabilities

- `return-trip`: alterar a antecedência do acionamento automático do regresso de 25 para 30 minutos.

## Impact

- Regra BR-05 na SRS E4b.
- Constante `RETURN_TRIGGER_MS` em `shared/rules.js`.
- Teste Playwright `TC-UC04-01`.