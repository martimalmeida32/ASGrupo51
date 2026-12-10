## ADDED Requirements

### Requirement: UC-07-REQ-04 — Atribuição direta com justificação

A coordenação SHALL poder atribuir diretamente um meio de nível 2 compatível e disponível quando o técnico selecionar a atribuição fora de cascata e indicar uma justificação. O sistema SHALL confirmar o pedido e registar a justificação e a identidade do técnico autenticado na auditoria. O servidor SHALL impedir a atribuição manual de um operador profissional se existir um meio compatível e disponível de nível superior na cascata (BR-04).

#### Scenario: TC-UC07-02 — Alocação de contingência fora da cascata

- **GIVEN** o técnico decide recorrer diretamente a uma viatura institucional compatível e disponível para o pedido #PED-120
- **WHEN** seleciona «Atribuição direta fora de cascata», indica o motivo «Garantia de pontualidade em exame hospitalar crítico» e confirma
- **THEN** o pedido passa a «Confirmado» e a auditoria regista a justificação e a identidade do técnico

#### Scenario: Seleção de um operador profissional com um meio prioritário disponível

- **GIVEN** existe um operador profissional disponível e há pelo menos um meio compatível e disponível de nível superior
- **WHEN** o técnico tenta atribuir o operador profissional
- **THEN** o servidor recusa a atribuição e o pedido continua pendente sem viagens criadas

### Requirement: UC-07-REQ-05 — Conflito entre atribuições concorrentes

O servidor SHALL verificar a disponibilidade dentro da transação de atribuição. Se o meio tiver sido ocupado para a mesma janela, SHALL rejeitar a segunda atribuição e o painel SHALL informar o técnico e atualizar os meios disponíveis.

#### Scenario: TC-UC07-03 — Viatura entretanto atribuída a outro pedido

- **GIVEN** dois técnicos consultam pedidos para a mesma janela e o primeiro confirma a viatura adaptada
- **WHEN** o segundo tenta confirmar a mesma viatura para o outro pedido
- **THEN** a segunda atribuição é recusada, o painel apresenta «Viatura indisponível: já alocada a outro pedido» e atualiza a lista de alternativas
