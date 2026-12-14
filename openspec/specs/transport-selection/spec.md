# transport-selection Specification

## Purpose
Permitir a seleção de quem transporta o utente com base no perfil funcional e criar as viagens de ida e regresso.

## Requirements

### Requirement: UC-02-REQ-01 — Filtragem por Compatibilidade e Ordenação em Cascata

The system SHALL filter available transport means by user mobility requirements (BR-02), sort compatible options strictly by priority cascade (Voluntário, Viatura Adaptada, Operador Profissional, BR-04) within 3 seconds (RNF-03), and display costs. For partner vehicles, the system SHALL also verify the registered equipment, wheelchair capacity, service area and complete service time window before listing the vehicle. For stretcher or special care, it SHALL list only accredited professional operators with suitable equipment and trained staff (BR-03). For flagged requests, it SHALL show a prominent public-support notice before allocation (BR-10). After edits, it SHALL recalculate and reopen transport selection.

#### Scenario: TC-UC02-01 — Filtragem por compatibilidade e ordenação em cascata

- **GIVEN** existe o pedido #PED-104 («A escolher o meio») para 24/11/2026 às 10:30 com perfil «Bengala», existindo disponíveis 1 voluntário particular compatível, 1 viatura adaptada de parceiro e 1 operador profissional
- **WHEN** o utente acede ao ecrã «Quem o pode levar» para o pedido #PED-104
- **THEN** em menos de 3 segundos (RNF-03), o sistema apresenta as opções ordenadas rigorosamente pela cascata da regra BR-04: 1.º Voluntário (recomendado, custo 0,00 €), 2.º Viatura Adaptada de Parceiro e 3.º Operador Profissional

#### Scenario: TC-UC02-02 — Exclusividade de operador profissional para maca ou cuidados especiais

- **GIVEN** o pedido #PED-108 exige maca e existem voluntários com veículo ligeiro e operadores profissionais disponíveis
- **WHEN** o sistema filtra os meios de transporte para o pedido
- **THEN** a lista apresenta apenas operadores profissionais credenciados com maca e equipa com formação de suporte (BR-03)

#### Scenario: TC-UC02-04 — Aviso prévio de subsidiariedade TNUD / Táxi Municipal

- **GIVEN** o pedido #PED-110 está sinalizado como potencialmente elegível para apoio público
- **WHEN** o utente abre o ecrã de seleção de transporte
- **THEN** o sistema apresenta em destaque um aviso que recomenda recorrer primeiro ao transporte não urgente do SNS ou ao Táxi Saúde +65, antes da alocação de meios da rede MobiCare (BR-10)

#### Scenario: Recálculo após alteração dos dados do pedido

- **GIVEN** o utente está a escolher o transporte para um pedido com perfil «Bengala»
- **WHEN** volta aos dados do pedido, altera a necessidade de mobilidade para «Maca» e regressa à seleção
- **THEN** o sistema recalcula as opções e apresenta apenas os operadores profissionais elegíveis

### Requirement: UC-02-REQ-02 — Criação Independente de Viagens de Ida e Regresso

Upon confirmation of the chosen transport option, the system SHALL update the request state to «Confirmado» and SHALL create two independent trips (outbound and return) in the database (BR-05). When the selected option is a partner vehicle, the system SHALL persist the concrete vehicle identifier in both trips so that subsequent fleet and breakdown operations can identify the assigned vehicle.

#### Scenario: TC-UC02-03 — Criação independente das viagens de ida e de regresso após seleção

- **GIVEN** as opções de transporte compatíveis para o pedido #PED-104 são apresentadas ao utente
- **WHEN** o utente seleciona a opção recomendada (Voluntário Carlos Mendes) e confirma a marcação
- **THEN** o pedido #PED-104 transita para «Confirmado» e são criadas duas viagens autónomas na base de dados (BR-05): viagem de ida #VG-201 (recolha às 09:45) e viagem de regresso #VG-202 (em modo estafeta flexível), notificando o voluntário e a coordenação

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
