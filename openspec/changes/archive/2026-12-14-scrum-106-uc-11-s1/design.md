# Design: SCRUM-106 — UC-11-S1

## Arquitetura e módulos afetados

- `server/index.mjs`: autenticação do gestor, persistência SQLite, filtragem de frota e serviços atribuídos.
- `src/PartnerPortal.tsx`: interface do gestor de parceiro.
- `src/App.tsx`: encaminhamento do portal `/parceiro`.
- `src/PainelCoordenacao.tsx`: seleção de identificadores concretos de viatura no UC-07.
- `shared/rules.js`: mantém a cascata atual; a API substitui a opção genérica por viaturas concretas quando existe catálogo.
- `tests/tc-uc11-01.spec.ts`: cenário de registo e disponibilidade.

## Persistência

- `partner_institutions` identifica a instituição proprietária.
- `partner_vehicles` guarda matrícula, tipo, equipamento, capacidade, zonas e estado.
- `vehicle_availability` guarda uma janela por dia da semana.
- `trips.partner_vehicle_id` liga cada viagem à viatura concreta.

As alterações ao esquema são aplicadas por migrações idempotentes ao iniciar o servidor. A autenticação usa credenciais configuradas no ambiente (`PARCEIRO_USERNAME`, `PARCEIRO_PASSWORD` e `PARCEIRO_ID`), sessão HTTP-only e validação de propriedade das viaturas.

## Seleção UC-02

A viatura tem de satisfazer as necessidades de cadeira de rodas/oxigénio, a zona do destino, o dia e a janela completa do serviço. As viaturas já ocupadas na janela são excluídas. Quando não há catálogo registado, mantém-se temporariamente a opção genérica para compatibilidade com os cenários anteriores do projeto.

A regra existente da SRS para pedidos que exigem maca ou cuidados especiais mantém a seleção exclusiva de operador profissional.

## Decisões

- Mantém-se a stack e os ADR existentes (React/TypeScript, Express, SQLite e Playwright).
- A sessão do parceiro fica separada da sessão da coordenação.
- O ID persistido da viatura é mantido em ambas as viagens criadas para o pedido, para suportar a gestão posterior de avarias.
