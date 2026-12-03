## ADDED Requirements

### Requirement: Formação e ativação de voluntários

O sistema SHALL permitir à coordenação da IPSS registar
a entrevista, a formação inicial e a primeira viagem
tutelada do candidato, respeitando BR-08.

A ativação do voluntário exige a validação prévia
dos requisitos aplicáveis.

#### Scenario: TC-UC09-04 — Aprovação de candidatura após entrevista, formação e ativação

- **GIVEN** a candidata Beatriz Santos, com a candidatura
  #CAND-052, possui os documentos validados e concluiu
  quatro horas de formação em 25/11/2026
- **WHEN** o coordenador regista o parecer favorável
  da entrevista, assinala a formação como concluída
  e seleciona «Ativar Voluntário»
- **THEN** o sistema cria o perfil #VOL-055
- **AND** atribui o estado «Ativo»
- **AND** emite uma credencial digital individual
  com QR Code de segurança
- **AND** disponibiliza o voluntário para participar
  na seleção de transporte do UC-02