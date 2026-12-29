# Security Policy

## Reporting a vulnerability

Please **do not open a public issue** for security vulnerabilities.

Instead, report them privately to the maintainer through GitHub's private
vulnerability reporting (**Security → Report a vulnerability** on this
repository), or by email to the address on the maintainer's GitHub profile.

Please include:

- A description of the issue and its impact
- Steps to reproduce (a proof of concept helps)
- The affected route, action, or file, if known

You can expect an acknowledgement within a few days. Once a fix is ready,
it will be released and credited (unless you prefer to stay anonymous).

## Scope notes

InkSpace already applies, among other measures: hashed single-use recovery
tokens, session invalidation on password reset, rate limiting on auth and
upload endpoints, server-side validation and HTML sanitization, magic-byte
upload verification, strict security headers, and production environment
validation at boot. Reports that bypass any of these are especially welcome.

Out of scope: demo/seed accounts in local development, and findings that
require already-compromised credentials or physical access.
