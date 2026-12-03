## Context

O UC-09-S3 conclui o processo de integração de voluntários,
após a submissão e validação documental.

## Goals / Non-Goals

**Goals:**
- Registar o parecer da entrevista.
- Registar a formação inicial e a respetiva duração.
- Gerir a primeira viagem tutelada.
- Ativar voluntários elegíveis.
- Emitir credenciais digitais individuais.
- Disponibilizar voluntários ativos para o UC-02.

**Non-Goals:**
- Gestão de viagens fora do âmbito deste slice.

## Decisions

- Utilizar React e TypeScript no frontend.
- Criar operações REST para formação e ativação.
- Persistir os perfis de voluntários em SQLite.
- Verificar os requisitos de ativação no servidor.
- Gerar credenciais digitais com identificadores únicos.
- Registar a ativação no histórico de auditoria.
- Respeitar os ADR-001 e ADR-002.

## Risks / Trade-offs

- Impedir a ativação de candidatos com documentação inválida.
- Evitar a criação de perfis duplicados.
- Proteger os dados pessoais dos voluntários.
- Utilizar dados fictícios durante os testes.