## ADDED Requirements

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
