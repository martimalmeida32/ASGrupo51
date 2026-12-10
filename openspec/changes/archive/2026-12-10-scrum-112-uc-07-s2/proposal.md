# Proposal: UC-07-S2 — Contingência e conflito de atribuição

## Why

O técnico da IPSS precisa de justificar exceções à ordem normal de atribuição
e receber um alerta quando outro técnico ocupa entretanto o meio escolhido.

## What Changes

- Permitir atribuição direta de nível 2 a um meio compatível e disponível,
  mediante justificação obrigatória.
- Registar na auditoria a justificação e a identidade da sessão da coordenação.
- Bloquear atribuições concorrentes para o mesmo meio e janela e atualizar
  as opções no painel.

## Capabilities

### Modified Capabilities

- `coordination-panel`: atribuição de contingência, auditoria e tratamento
  de conflitos.

## Impact

- Painel da IPSS, confirmação de transporte e registo de auditoria.
- Testes TC-UC07-02 e TC-UC07-03.
