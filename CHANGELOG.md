# Changelog

All notable changes to InkSpace are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project
aims to follow [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added

- Professional repository documentation: rewritten README with banner and
  badges, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `SECURITY.md`, issue and
  pull-request templates, Dependabot configuration.
- MIT `LICENSE`.
- Brand favicon (`src/app/icon.svg`) and web app manifest.
- CI hardening: least-privilege permissions, concurrency cancellation, and
  per-job timeouts.

### Changed

- Deployment docs scrubbed of environment-specific identifiers and completed
  with the production-required Resend/Upstash variables.

## [1.0.0] - 2026-12-29

First complete release of the InkSpace blogging platform.

### Added

- Public reading experience: home, article pages with reading progress and
  table of contents, author profiles, search, category/tag filtering.
- Writer's desk: TipTap editor with autosave and offline recovery, draft /
  publish lifecycle, private preview links, media library, tags.
- Accounts: registration, email verification, password reset with session
  invalidation, rate limiting.
- Discovery: RSS feed, sitemap, Open Graph/Twitter metadata, Article JSON-LD.
- Production safeguards: boot-time env validation, structured logging,
  token-gated deep health check, security headers.
- Test suites: unit, PostgreSQL integration, and live HTTP auth tests in CI.
