# Partner Fleet Specification

## Purpose

Permitir ao gestor de parceiro manter a frota adaptada da sua instituição e acompanhar os serviços atribuídos.

## ADDED Requirements

### Requirement: UC-11-REQ-01 — Catálogo institucional de viaturas

O sistema SHALL exigir uma sessão autenticada de gestor de parceiro e SHALL restringir as operações à frota da instituição associada à sessão. O gestor SHALL poder registar, consultar e editar matrícula, tipo, rampa, capacidade para cadeiras de rodas, compatibilidade com maca e oxigénio e zonas de serviço.

#### Scenario: TC-UC11-01 — Registo de viatura adaptada compatível e janela horária de disponibilidade

- **GIVEN** o gestor de parceiro da Santa Casa da Misericórdia de Aveiro está autenticado com credenciais institucionais no Portal Web
- **WHEN** regista a carrinha de matrícula «12-AB-34» com rampa elevatória, capacidade para 2 cadeiras de rodas e ponto de oxigénio e define disponibilidade nos dias úteis das 08:00 às 17:00
- **THEN** a viatura fica gravada no catálogo da instituição com estado «Disponível» e aparece como opção de nível 2 (Parceiro) na cascata do UC-02 para pedidos compatíveis na zona de Aveiro

### Requirement: UC-11-REQ-02 — Janelas semanais e serviços atribuídos

O sistema SHALL persistir janelas de disponibilidade por dia da semana e SHALL apresentar ao gestor os serviços associados às viaturas da sua instituição. O UC-02 SHALL considerar a compatibilidade, a zona, a janela horária e a ocupação da viatura antes de a apresentar.

#### Scenario: Consulta de serviços atribuídos à frota

- **GIVEN** existem viagens atribuídas a viaturas da instituição do gestor autenticado
- **WHEN** o gestor abre a área «Serviços atribuídos à frota»
- **THEN** o sistema apresenta as viagens, respetivas matrículas, destinos, horas e estados, sem expor serviços de outras instituições
