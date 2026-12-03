# volunteer-application Specification

## Purpose

Gerir a submissão, documentação, validação e integração de
candidatos a voluntário na rede MobiCare.

## Requirements

### Requirement: Submissão de candidatura a voluntário

O sistema SHALL permitir a submissão de candidaturas a voluntário
através do portal público, incluindo dados pessoais, contactos,
disponibilidade horária, concelhos, características da viatura
e documentação, respeitando BR-08 e BR-11.

#### Scenario: TC-UC09-01 — Submissão com sucesso de candidatura elegível

- **GIVEN** a candidata Beatriz Santos, CC 14589234, NIF 234567890,
  residente em Ílhavo, acede ao portal em 20/11/2026 às 11:00
- **WHEN** preenche os dados pessoais, seleciona disponibilidade
  às terças e quintas das 09:00 às 13:00 em Aveiro e Ílhavo,
  anexa carta de condução válida, declara ausência de antecedentes
  impeditivos e submete a candidatura
- **THEN** o sistema cria a candidatura #CAND-052 com o estado
  «Pendente de Validação Documental»
- **AND** envia um e-mail de confirmação com a checklist documental
- **AND** gera uma notificação de triagem para a coordenação da IPSS

### Requirement: Validação documental de candidatos

O sistema SHALL permitir à coordenação da IPSS validar
a documentação dos candidatos a voluntário, registar
irregularidades e solicitar correções, respeitando BR-01
e BR-08.

#### Scenario: TC-UC09-02 — Rejeição de certificado de registo criminal inválido

- **GIVEN** a candidata Beatriz Santos, com a candidatura
  #CAND-052, acede à área reservada em 20/11/2026
- **WHEN** submete um certificado de registo criminal
  emitido em 10/07/2026
- **THEN** o sistema rejeita o documento
- **AND** apresenta o aviso «Certificado inválido:
  a data de emissão tem de ser inferior a 90 dias»
- **AND** mantém o estado «Documentação Pendente»
- **AND** impede o agendamento da entrevista

#### Scenario: TC-UC09-03 — Rejeição de seguro automóvel caducado

- **GIVEN** o candidato João Pinho submeteu a documentação
  da candidatura #CAND-053
- **WHEN** o técnico verifica que o seguro expirou
  em 31/10/2026 e rejeita o documento
- **THEN** o documento passa ao estado «Recusado»
- **AND** a candidatura passa ao estado «Pendente de Correção»
- **AND** a justificação fica registada no histórico de auditoria
- **AND** o candidato recebe uma notificação por e-mail e SMS
  para apresentar uma nova apólice válida em 5 dias úteis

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
