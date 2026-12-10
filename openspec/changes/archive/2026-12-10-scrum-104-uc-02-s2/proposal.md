# Proposal

## Why

O UC-02-S2 detalha a seleção de transporte quando o perfil do utente
inclui maca ou cuidados especiais e quando se aplica o aviso de
subsidiariedade relativo a TNUD ou Táxi Municipal.

## What Changes

- Reservar a opção de transporte ao operador profissional quando o
  pedido exige maca ou cuidados especiais.
- Apresentar o aviso de TNUD ou Táxi Municipal nos pedidos elegíveis.
- Recalcular as opções de transporte quando forem alterados os dados
  do pedido que afetam a compatibilidade.
- Verificar os cenários TC-UC02-02 e TC-UC02-04 com Playwright.

## Capabilities

### New Capabilities

Nenhuma.

### Modified Capabilities

- `transport-selection`: atualizar o UC-02-REQ-01 com a exclusividade
  do operador profissional, o aviso de apoio público e o recálculo
  das opções, preservando a cascata geral.

## Impact

- Regras de compatibilidade e seleção de transporte.
- Apresentação das opções e do aviso ao utente.
- Testes de seleção de transporte.
- Rastreabilidade no Jira pelo SCRUM-104.