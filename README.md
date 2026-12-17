# Grupo 51 - Análise de Sistemas

## Elementos do Grupo

* Martim Almeida (NMec:126132)
* Afonso Cruz (NMec:125442)
* André Brandão (NMec:124896)
* Tiago Truta (NMec:125996)

## Recursos do Projeto

* **Jira / Ambiente de Gestão:** https://ua-projeto-as.atlassian.net/jira/software/projects/SCRUM/boards/1/backlog
* **Repositório Git:** https://github.com/martimalmeida32/ASGrupo51
* **Tag da Iteração 1:** `entrega-iter1`
* **Tag da Iteração 2:** `entrega-iter2`
* **Tag da Iteração 3:** `entrega-iter3`
* **Tag da Iteração 4:** `entrega-iter4`
* **Versão do primeiro incremento:** `v0.1`

## MobiCare

Plataforma de mobilidade assistida da Associação Acompanhar,
destinada à gestão de pedidos de transporte e acompanhamento
de pessoas seniores a consultas e exames médicos.

## Iteração 4 — Primeiro Incremento

O primeiro incremento abrange os oito slices do primeiro épico.

| Slice | Funcionalidade | Estado |
|---|---|---|
| UC-01-S1 | Registo de pedido | Concluído |
| UC-01-S2 | Recorrência e destino não listado | Concluído |
| UC-01-S3 | Triagem e sincronização offline | Concluído |
| UC-02-S1 | Filtragem em cascata e seleção de transporte | Concluído |
| UC-04-S1 | Acionamento automático do regresso | Concluído |
| UC-06-S1 | Registo telefónico e confirmação por SMS | Concluído |
| UC-06-S2 | Inscrição e exceção autorizada | Concluído |
| UC-06-S3 | Bloqueio de pedidos e urgência médica | Concluído |

## Iteração 5 — Segundo incremento

A [tag v0.2](https://github.com/martimalmeida32/ASGrupo51/tree/v0.2) identifica a versão testada. A verificação registada no E6 inclui 40 testes Playwright aprovados e 9 itens aprovados na validação estrita do OpenSpec.

- [E4b — Especificação de requisitos](assets/E4-SRS/E4b_SRS_MobiCare.md)
- [E5 — Desenho](docs/design/E5-Desenho.md)
- [E6 — Relatório de verificação](assets/E6-Relat%C3%B3riodeverifica%C3%A7%C3%A3o/E6%20Relat%C3%B3rio%20de%20verifica%C3%A7%C3%A3o.pdf)
- Lighthouse da v0.2 — [Portal do utente](docs/qa/v0.2-portal-utente-mobile.html) e [Painel de coordenação](docs/qa/v0.2-coordenacao-mobile.html)
- [Apresentação final da Iteração 5](docs/apresentacao/MobiCare-Iteracao5.pptx)

## Tecnologias

- Frontend: React, TypeScript e Vite.
- Backend: Node.js e Express.
- Base de dados: SQLite.
- Armazenamento offline: IndexedDB.
- Validação de dados: Zod.
- Testes automáticos: Playwright Test.
- Desenvolvimento orientado por especificações: OpenSpec CLI 2.0.0.
- Agente de IA: OpenCode — Build, modelo Big Pickle.

## Execução da aplicação

Requisitos de execução:

- Node.js 26 (versão usada na CI).
- npm.
- Google Chrome para os testes Playwright.
- OpenSpec CLI 2.0.0 para validação das especificações.

Instalar as dependências:

```bash
npm ci
```

Compilar a aplicação:

```bash
npm run build
```

Iniciar a aplicação:

```bash
npm start
```

Abrir no navegador: http://127.0.0.1:3001

- Portal do gestor de parceiro: http://127.0.0.1:3001/parceiro
- Painel de coordenação: http://127.0.0.1:3001/coordenacao

### Acesso local do gestor de parceiro

O acesso do parceiro é configurado por variáveis de ambiente e não usa credenciais
fixas no código. No PowerShell, antes de iniciar o servidor, define credenciais
com uma palavra-passe de pelo menos 12 caracteres:

```powershell
$env:PARCEIRO_USERNAME = "gestor-parceiro"
$env:PARCEIRO_PASSWORD = "define-uma-password-segura"
$env:PARCEIRO_ID = "santa-casa-aveiro"
npm start
```

A instituição de demonstração `santa-casa-aveiro` corresponde à Santa Casa da
Misericórdia de Aveiro. Em produção, as credenciais devem ser geridas pelo
ambiente de execução e a aplicação deve ser servida através de HTTPS.

## Validação e testes

Executar os testes automáticos:

```bash
npm run test:e2e
```

Validar as especificações:

```bash
openspec validate --all --strict
```

Consultar as especificações consolidadas:

```bash
openspec list --specs
```

### Resultados da Iteração 4

- 8 slices implementados e arquivados.
- 1 change complementar de suporte PWA implementada e arquivada.
- 17 testes automáticos aprovados.
- 13 requisitos consolidados em 5 especificações.
- Validação estrita do OpenSpec: 6 aprovados, 0 erros.
- Compilação concluída sem erros.
- Instalação manual da PWA validada.

## UC-11 — Gestão da frota parceira

O portal `/parceiro` permite gerir o catálogo da instituição, os horários semanais
e os serviços atribuídos.

Testes específicos:

```powershell
npm.cmd run test:e2e -- tc-uc11-01
```

## Documentação

- [E5 — Desenho](docs/design/E5-Desenho.md)
- [ADR-001 — Decisões de arquitetura](docs/adr/ADR-001-stack.md)
- [Especificações consolidadas](openspec/specs/)
- [Changes arquivadas](openspec/changes/archive/)
- [Configuração OpenSpec](openspec/config.yaml)
- [Arquitetura global do MobiCare](openspec/architecture.md)

## Demonstração do primeiro incremento — Iteração 4

A aplicação MobiCare foi validada através de testes manuais e de 17 testes automatizados com Playwright, todos aprovados.

### 1. Registo do pedido e seleção de transporte
![Registo do pedido](assets/Evidencias-Iter4/01-registo-pedido.png)

### 2. Criação das viagens de ida e regresso
![Criação de viagens](assets/Evidencias-Iter4/02-criacao-viagens.png)

### 3. Identificação do utente na consola telefónica
![Identificação do utente](assets/Evidencias-Iter4/03-identificacao-utente.png)

### 4. Confirmação do pedido telefónico e SMS simulado
![Confirmação por SMS](assets/Evidencias-Iter4/04-confirmacao-telefonica-sms.png)

### 5. Aplicação MobiCare instalada como PWA
![PWA instalada](assets/Evidencias-Iter4/05-pwa-instalada.png)