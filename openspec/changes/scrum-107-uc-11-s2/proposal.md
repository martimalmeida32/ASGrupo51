## Why

Permitir à coordenação recuperar serviços de transporte afetados por uma avaria e impedir reservas durante bloqueios programados da frota parceira.

## What Changes

- Registar bloqueios temporários e avarias no portal do parceiro.
- Excluir viaturas indisponíveis e sinalizar as viagens da viatura avariada.
- Permitir a reafetação com validação da cascata e da disponibilidade.

## Capabilities

### Modified Capabilities

- `partner-fleet`: indisponibilidade programada e avarias.
- `coordination-panel`: alertas e reafetação de viagens.

## Impact

- SQLite e API dos portais de parceiro e coordenação.
- Seleção de transporte UC-02, regresso UC-04 e coordenação UC-07.
- Teste Playwright TC-UC11-02 e cenário de bloqueio programado.
