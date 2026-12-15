## ADDED Requirements

### Requirement: UC-11-REQ-03 — Indisponibilidade da frota

O gestor de parceiro SHALL poder registar bloqueios programados e marcar viaturas da sua instituição como inoperacionais por avaria. O sistema SHALL excluir viaturas inoperacionais ou bloqueadas durante a janela do serviço e SHALL alertar a coordenação sobre as viagens afetadas por avaria.

#### Scenario: Bloqueio programado intersecta a janela da viagem

- **GIVEN** uma viatura parceira compatível tem um bloqueio programado
- **WHEN** o sistema consulta os meios disponíveis para pedidos dentro e fora desse período
- **THEN** a viatura é excluída apenas quando a janela do serviço intersecta o bloqueio

#### Scenario: TC-UC11-02 — Avaria de viatura com serviços atribuídos

- **GIVEN** uma viatura parceira tem serviços agendados
- **WHEN** o gestor a marca como inoperacional por avaria
- **THEN** deixa de ser oferecida para futuras reservas e é criado um alerta por cada viagem afetada que ainda esteja por concluir
