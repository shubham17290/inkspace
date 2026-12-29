# Contributing to InkSpace

Thanks for your interest in contributing. This guide covers local setup,
the checks your change must pass, and how pull requests are reviewed.

## Local setup

Follow the [Quick start](README.md#quick-start) in the README, or
[`docs/development-setup.md`](docs/development-setup.md) for the full
fresh-environment runbook (Docker PostgreSQL on port 5433, `.env` from
`.env.example`, migrations, seed data).

## Before you open a pull request

Run the same gates CI runs:

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

If your change touches server actions, API routes, auth, or the database,
also run the integration suite against an isolated test database
(its name must contain `test`):

```bash
npm run test:integration
```

## Guidelines

- **Keep changes scoped.** One concern per pull request; unrelated refactors
  belong in their own PR.
- **No fake data or placeholder UI.** Every number, label, and state shown to
  users must come from real data or be clearly labelled as a sample.
- **Validate on the server.** Every write goes through Zod validation,
  ownership checks, and HTML sanitization — client-side checks are UX only.
- **Never commit secrets.** `.env*` is gitignored except `.env.example`,
  which must only ever contain placeholder values.
- **Add tests** for new domain logic (validation, slugs, tokens, formatting)
  in `tests/`, and integration tests for new server behaviour.
- **Conventional commits** are appreciated: `feat(editor): …`,
  `fix(auth): …`, `docs: …`, `chore(ci): …`.

## Pull requests

- Describe what changed and why, and how you verified it (commands run,
  pages checked).
- Link the issue it closes, if any (`Closes #123`).
- CI (lint, typecheck, unit, build, integration, live-auth) must be green
  before merge.

## Reporting bugs and requesting features

Use the issue templates. For security vulnerabilities, follow
[`SECURITY.md`](SECURITY.md) instead of opening a public issue.
