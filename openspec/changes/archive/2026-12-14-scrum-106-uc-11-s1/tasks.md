## 1. Catálogo e autenticação

- [x] 1.1 Criar tabelas SQLite para instituições, viaturas e janelas semanais, com migração de `trips.partner_vehicle_id`.
- [x] 1.2 Criar sessão autenticada de gestor de parceiro e restringir leitura/escrita à instituição da sessão.
- [x] 1.3 Criar interface para registar, consultar e editar viaturas e horários.
- [x] 1.4 Apresentar os serviços atribuídos à frota do parceiro.

## 2. Integração no UC-02

- [x] 2.1 Filtrar viaturas por equipamento, capacidade, zona, disponibilidade temporal e ocupação.
- [x] 2.2 Guardar a viatura concreta nas viagens de ida e regresso.

## 3. Testes e validação

- [x] 3.1 Criar o teste Playwright `TC-UC11-01` com a carrinha `12-AB-34`.
- [ ] 3.2 Executar `npm run test:e2e -- tc-uc11-01` e confirmar a opção de parceiro em Aveiro.
- [ ] 3.3 Executar a suite completa, build e `openspec validate --all --strict`.
