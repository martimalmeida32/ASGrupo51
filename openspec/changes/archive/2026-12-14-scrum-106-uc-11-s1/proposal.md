# Proposal: SCRUM-106 — UC-11-S1 — Catálogo de viaturas adaptadas e disponibilidade

**Autor:** Tiago Truta

**Jira:** [SCRUM-106](https://ua-projeto-as.atlassian.net/browse/SCRUM-106)

## Why

O gestor de parceiro precisa de manter o catálogo da sua instituição atualizado para que o UC-02 só apresente viaturas adaptadas compatíveis com o perfil de mobilidade, a zona geográfica e a janela horária do pedido.

## What Changes

- Criar uma área autenticada do gestor de parceiro no Portal Web, limitada à frota da sua instituição.
- Permitir registar, consultar e editar matrícula, tipo de viatura, rampa, capacidade para cadeiras de rodas, compatibilidade com maca e oxigénio, zonas de serviço e janelas semanais.
- Persistir a frota e as disponibilidades em SQLite.
- Substituir a opção genérica de parceiro por opções concretas quando existe catálogo de viaturas, filtradas por compatibilidade, zona, horário e ocupação da viatura.
- Guardar o identificador da viatura em cada viagem atribuída e apresentar os serviços da frota ao gestor.

## Capabilities

### Added Capabilities

- `partner-fleet`: autenticação e gestão do catálogo de viaturas e respetivos serviços.

### Modified Capabilities

- `transport-selection`: disponibilização de viaturas parceiras concretas no nível 2 da cascata do UC-02.

## Impact

- API Express e esquema SQLite.
- Portal Web do parceiro em `/parceiro`.
- Seleção de transporte UC-02 e associação da viatura às viagens.
- Teste Playwright `TC-UC11-01`.
