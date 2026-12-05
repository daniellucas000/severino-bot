# Severino Bot

Bot utilitário para Discord, feito com NestJS, Necord e TypeScript. O projeto também serve para praticar um fluxo completo de engenharia de software.

## Estado atual

Em desenvolvimento. Disponível hoje:

- `/ping`: verifica se o bot está online.

## Planejado

- Gerenciamento de links (`/link`)
- Lembretes (`/lembrete`)
- Deploy na AWS, Docker e Terraform
- Música (etapa posterior)

## Pré-requisitos

- Node.js 24.17 ou superior
- Uma aplicação no [Discord Developer Portal](https://discord.com/developers/home), convidada para um servidor com os escopos `bot` e `applications.commands`

## Configuração

```bash
npm install
```

Copie `.env.example` para `.env` e preencha:

| Variável           | Descrição                |
| ------------------ | ------------------------ |
| `DISCORD_TOKEN`    | Token do bot             |
| `DISCORD_GUILD_ID` | ID do servidor de testes |

Nunca envie o arquivo `.env` ao repositório.

## Execução

```bash
npm run start:dev
```

## Fluxo de trabalho

- `main` guarda a versão estável.
- Cada tarefa tem sua própria branch (`feat/`, `fix/`, `docs/`, `chore/`).
- Commits seguem o padrão Conventional Commits.
- As mudanças entram na `main` por pull request.
