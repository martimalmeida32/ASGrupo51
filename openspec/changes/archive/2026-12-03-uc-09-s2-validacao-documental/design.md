## Context

O UC-09-S2 dá continuidade à candidatura implementada
no UC-09-S1, permitindo a validação documental pela IPSS.

## Goals / Non-Goals

**Goals:**
- Validar a documentação dos candidatos.
- Verificar a validade do registo criminal e do seguro.
- Registar decisões e justificações.
- Notificar o candidato sobre documentos recusados.

**Non-Goals:**
- Formação inicial e ativação do voluntário (UC-09-S3).

## Decisions

- Utilizar React e TypeScript na interface.
- Criar operações REST para submissão e validação documental.
- Reutilizar as tabelas de candidaturas e documentos em SQLite.
- Registar as decisões numa tabela de auditoria.
- Validar as datas dos documentos no servidor.
- Simular notificações por e-mail e SMS.
- Respeitar os ADR-001 e ADR-002.

## Risks / Trade-offs

- Restringir o acesso à documentação pessoal.
- Garantir a coerência entre os estados dos documentos
  e das candidaturas.
- Utilizar exclusivamente dados fictícios nos testes.