## Context

O UC-09-S1 introduz a submissão de candidaturas a voluntário
no portal público do MobiCare.

## Goals / Non-Goals

**Goals:**
- Disponibilizar o formulário de candidatura.
- Registar os dados e a documentação do candidato.
- Notificar o candidato e a coordenação da IPSS.
- Verificar o comportamento através do TC-UC09-01.

**Non-Goals:**
- Validação documental pela coordenação (UC-09-S2).
- Formação e ativação do voluntário (UC-09-S3).

## Decisions

- Utilizar React e TypeScript no frontend.
- Criar a operação POST /api/volunteer-applications.
- Persistir as candidaturas em SQLite.
- Validar os dados e ficheiros submetidos no servidor.
- Utilizar um adaptador simulado para notificações por e-mail.
- Respeitar a minimização de dados definida na BR-11.
- Aplicar os ADR-001 e ADR-002.

## Risks / Trade-offs

- Documentação pessoal sensível: restringir o acesso
  e utilizar dados fictícios nos testes.
- Falhas de comunicação: apresentar mensagem de erro
  sem criar candidaturas duplicadas.