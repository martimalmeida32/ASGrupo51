# Proposal: UC-07-S1 — Painel da IPSS e atribuição manual

## Why

O técnico social precisa de localizar pedidos e atribuir um transporte
compatível quando o utente ainda não tem um meio confirmado.

## What Changes

- Listar pedidos no painel da IPSS, com a fila prioritária «Sem opção».
- Filtrar pedidos por concelho, hospital ou estado.
- Permitir atribuição manual de um meio compatível e disponível.
- Confirmar o pedido, atualizar a fila e notificar o executor e o utente
  ou a família.

## Capabilities

### New Capabilities

- `coordination-panel`: consulta, filtragem e atribuição manual de pedidos.

## Impact

- API e portal da coordenação da IPSS.
- Fila de pedidos «Sem opção» da SCRUM-105.
- Teste Playwright TC-UC07-01.
