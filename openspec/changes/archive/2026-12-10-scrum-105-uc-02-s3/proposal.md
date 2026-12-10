# Proposal: UC-02-S3 — Escalamento e conflito de alocação

## Why

O utente precisa de saber o que acontece quando não existe transporte disponível
ou quando o meio escolhido é atribuído entretanto a outro pedido.

## What Changes

- Filtrar as opções pela compatibilidade e pela capacidade disponível, mantendo
  a ordem da cascata das regras BR-02 e BR-04.
- Quando não houver opções, apresentar a mensagem de encaminhamento para a
  coordenação da IPSS, marcar o pedido como «Sem opção» e colocá-lo no topo da
  fila prioritária do UC-07. O pedido fica sem viagens associadas a esta tentativa.
- Voltar a verificar a disponibilidade do meio na confirmação. Em caso de
  conflito, atualizar a lista para o utente poder escolher de novo.
- Cobrir com testes o escalamento sem opção (TC-UC02-05) e o conflito na confirmação.

## Capabilities

### Modified Capabilities

- `transport-selection`: disponibilidade, escalamento para a IPSS e atualização
  das opções quando há um conflito de alocação.

## Impact

- API e ecrã de seleção de transporte.
- Fila prioritária da coordenação da IPSS no UC-07.
- Testes de seleção e confirmação de transporte.
