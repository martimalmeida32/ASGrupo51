## ADDED Requirements

### Requirement: UC-02-REQ-03 — Disponibilidade e encaminhamento sem opção

The system SHALL list only compatible transport options with available capacity for the requested time window, in cascade order (BR-02, BR-04). If no option is available, it SHALL mark the request as «Sem opção», display the IPSS referral message, and place the request at the top of the UC-07 priority queue without creating trips.

#### Scenario: TC-UC02-05 — Encaminhamento automático para a IPSS quando não há meios disponíveis

- **GIVEN** o pedido #PED-112 exige «Cadeira de rodas + Oxigénio medicinal» e nenhum voluntário, parceiro ou operador compatível tem capacidade disponível na janela horária
- **WHEN** o sistema pesquisa opções compatíveis para o pedido
- **THEN** apresenta «Sem opção automática disponível — encaminhado para a coordenação da IPSS», muda o estado para «Sem opção», coloca o pedido no topo da fila prioritária do UC-07 e não cria viagens

### Requirement: UC-02-REQ-04 — Conflito de alocação na confirmação

The system SHALL recheck capacity when confirming the selected transport. If the option has become unavailable, it SHALL reject the allocation, inform the user, and refresh the available options. If the refreshed list is empty, it SHALL apply UC-02-REQ-03.

#### Scenario: O meio escolhido é atribuído entretanto a outro pedido

- **GIVEN** o utente selecionou um meio disponível e existe pelo menos uma alternativa compatível
- **WHEN** outro pedido ocupa a capacidade desse meio para a mesma janela antes da confirmação
- **THEN** o sistema informa o utente do conflito, atualiza a lista sem o meio ocupado e permite escolher uma alternativa, sem criar viagens para a seleção recusada
