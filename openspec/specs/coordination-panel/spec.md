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
