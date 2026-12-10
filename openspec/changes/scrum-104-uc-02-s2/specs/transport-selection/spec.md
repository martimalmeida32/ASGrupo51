## MODIFIED Requirements



### Requirement: UC-02-REQ-01 — Filtragem por Compatibilidade e Ordenação em Cascata

The system SHALL filter available transport means by user mobility requirements (BR-02), sort compatible options strictly by priority cascade (Voluntário, Viatura Adaptada, Operador Profissional, BR-04) within 3 seconds (RNF-03), and display costs.



For users requiring a stretcher or special care, the system SHALL present only accredited professional operators with suitable equipment and a trained support team (BR-03). For requests flagged as potentially eligible for public transport support, the system SHALL display a prominent subsidiarity notice before allocation (BR-10). After the user corrects the request details, the system SHALL recalculate the options and return to the transport selection screen.



#### Scenario: TC-UC02-01 — Filtragem por compatibilidade e ordenação em cascata

\- \*\*GIVEN\*\* existe o pedido #PED-104 («A escolher o meio») para 24/11/2026 às 10:30 com perfil «Bengala», existindo disponíveis 1 voluntário particular compatível, 1 viatura adaptada de parceiro e 1 operador profissional

\- \*\*WHEN\*\* o utente acede ao ecrã «Quem o pode levar» para o pedido #PED-104

\- \*\*THEN\*\* em menos de 3 segundos (RNF-03), o sistema apresenta as opções ordenadas rigorosamente pela cascata da regra BR-04: 1.º Voluntário (recomendado, custo 0,00 €), 2.º Viatura Adaptada de Parceiro e 3.º Operador Profissional



#### Scenario: TC-UC02-02 — Exclusividade de operador profissional para maca ou cuidados especiais

\- \*\*GIVEN\*\* o pedido #PED-108 exige maca e existem voluntários com veículo ligeiro e operadores profissionais disponíveis

\- \*\*WHEN\*\* o sistema filtra os meios de transporte para o pedido

\- \*\*THEN\*\* a lista apresenta apenas operadores profissionais credenciados com maca e equipa com formação de suporte (BR-03)



#### Scenario: TC-UC02-04 — Aviso prévio de subsidiariedade TNUD / Táxi Municipal

\- \*\*GIVEN\*\* o pedido #PED-110 está sinalizado como potencialmente elegível para apoio público

\- \*\*WHEN\*\* o utente abre o ecrã de seleção de transporte

\- \*\*THEN\*\* o sistema apresenta em destaque um aviso que recomenda recorrer primeiro ao transporte não urgente do SNS ou ao Táxi Saúde +65, antes da alocação de meios da rede MobiCare (BR-10)



#### Scenario: Recálculo após alteração dos dados do pedido

\- \*\*GIVEN\*\* o utente está a escolher o transporte para um pedido com perfil «Bengala»

\- \*\*WHEN\*\* volta aos dados do pedido, altera a necessidade de mobilidade para «Maca» e regressa à seleção

\- \*\*THEN\*\* o sistema recalcula as opções e apresenta apenas os operadores profissionais elegíveis
