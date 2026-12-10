## ADDED Requirements

### Requirement: UC-07-REQ-04 — Atribuição direta com justificação

A coordenação SHALL poder atribuir diretamente um meio de nível 2 compatível e disponível quando o técnico selecionar a atribuição fora de cascata e indicar uma justificação. O sistema SHALL confirmar o pedido e registar a justificação e a identidade do técnico autenticado na auditoria.

#### Scenario: TC-UC07-02 — Alocação de contingência fora da cascata

- **GIVEN** o técnico decide recorrer diretamente a uma viatura institucional compatível e disponível para o pedido #PED-120
- **WHEN** seleciona «Atribuição direta fora de cascata», indica o motivo «Garantia de pontualidade em exame hospitalar crítico» e confirma
- **THEN** o pedido passa a «Confirmado» e a auditoria regista a justificação e a identidade do técnico

### Requirement: UC-07-REQ-05 — Conflito entre atribuições concorrentes

O servidor SHALL verificar a disponibilidade dentro da transação de atribuição. Se o meio tiver sido ocupado para a mesma janela, SHALL rejeitar a segunda atribuição e o painel SHALL informar o técnico e atualizar os meios disponíveis.

#### Scenario: TC-UC07-03 — Viatura entretanto atribuída a outro pedido

- **GIVEN** dois técnicos consultam pedidos para a mesma janela e o primeiro confirma a viatura adaptada
- **WHEN** o segundo tenta confirmar a mesma viatura para o outro pedido
- **THEN** a segunda atribuição é recusada, o painel apresenta «Viatura indisponível: já alocada a outro pedido» e atualiza a lista de alternativas
