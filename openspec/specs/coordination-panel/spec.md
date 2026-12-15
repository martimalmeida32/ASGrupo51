# coordination-panel Specification

## Purpose

Permitir que técnicos da IPSS autenticados consultem e filtrem pedidos de acompanhamento, priorizem os pedidos sem transporte e atribuam um meio compatível e disponível.

## Requirements

### Requirement: UC-07-REQ-01 — Consulta e filtragem de pedidos

O painel da IPSS SHALL listar os pedidos por estado, prioridade e hora e SHALL permitir a filtragem por concelho, hospital e estado. A fila «Sem opção» SHALL apresentar o encaminhamento mais recente no topo.

#### Scenario: Filtragem da fila da IPSS

- **GIVEN** existem pedidos de vários concelhos, hospitais e estados
- **WHEN** o técnico filtra pelo concelho «Aveiro» e pelo estado «Sem opção»
- **THEN** o painel apresenta apenas pedidos que satisfazem ambos os filtros, mantendo a ordem da fila

### Requirement: UC-07-REQ-02 — Atribuição manual de transporte compatível

A coordenação SHALL poder atribuir manualmente um meio compatível e disponível (BR-02, BR-04, BR-11). A atribuição SHALL confirmar o pedido, retirá-lo da fila «Sem opção» e notificar o executor e o utente ou a família.

#### Scenario: TC-UC07-01 — Filtragem e atribuição manual de pedido «Sem opção»

- **GIVEN** o pedido #PED-112 está em «Sem opção», no concelho de Aveiro, exige cadeira de rodas e existe uma viatura parceira adaptada disponível
- **WHEN** o técnico filtra por «Aveiro» e «Sem opção» e atribui a viatura ao pedido
- **THEN** o pedido passa a «Confirmado», o motorista parceiro e a família são notificados e o contador de pedidos «Sem opção» diminui de 1 para 0

### Requirement: UC-07-REQ-03 — Acesso autenticado à coordenação

O servidor SHALL exigir uma sessão de coordenação válida para consultar pedidos, consultar a fila prioritária ou atribuir meios de transporte. Sem sessão válida, SHALL devolver HTTP 401.

#### Scenario: As rotas da coordenação recusam acesso sem sessão

- **GIVEN** o utilizador não tem uma sessão válida da coordenação
- **WHEN** tenta consultar pedidos, a fila ou os meios disponíveis, ou tenta atribuir um meio
- **THEN** a API devolve HTTP 401 sem revelar pedidos nem criar uma atribuição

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

### Requirement: UC-11-REQ-04 — Reafetação urgente no painel de coordenação

O painel de coordenação SHALL destacar as viagens afetadas por avaria e emitir um aviso sonoro prioritário quando ativado. A reafetação SHALL respeitar a cascata, voltar a validar a disponibilidade, manter a referência da viagem e resolver o respetivo alerta.

#### Scenario: Reafetação para um meio alternativo

- **GIVEN** há duas viagens sinalizadas com «Reafetação urgente por avaria»
- **WHEN** a coordenação atribui um meio válido a uma das viagens
- **THEN** a viagem mantém a referência e o alerta dessa viagem é resolvido, enquanto o outro continua pendente

#### Scenario: Regresso por reafetar

- **GIVEN** uma viagem de regresso flexível está sinalizada por avaria
- **WHEN** chega o momento previsto de acionamento do regresso
- **THEN** o regresso aguarda a atribuição de um meio alternativo
