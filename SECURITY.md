# Security Policy

## Supported Versions

| Version | Supported |
|---|---|
| 0.x (pre-alpha) | :white_check_mark: (development only) |
| 1.x | :white_check_mark: (after release) |

## Reporting a Vulnerability

Do **not** open a public GitHub Issue for security issues.

Report privately to the maintainers:

- Open a private security advisory in the repository (GitHub Security tab), or
- Contact IT老吴 directly.

Include:

- Affected version/commit
- Steps to reproduce
- Impact
- Suggested fix (if any)

We will acknowledge within 2 business days and aim to fix critical issues
within 7 days.

## Scope

In scope:

- Authentication / session handling
- Permission bypass (member seeing unrelated nodes, editing others)
- Deletion state machine bypass
- Invite link privilege escalation
- SQL injection, XSS, CSRF
- Sensitive data exposure (phone numbers, audit logs)
- File upload vulnerabilities

Out of scope:

- Missing SMS verification (known, documented)
- Link forwarding (known, documented; links are bound to creator)
- Rate limiting on test environments
- Self-XSS

## Handling Secrets

- Never commit API keys, tokens, passwords, `.env` files, `pb_data/`, or backups
- Use `.env.example` only for placeholders
- If a secret leaks, rotate it immediately and purge history

## Data Protection

This app stores real member names, phone numbers, and referral relationships.
Production data must not be used in development or tests.
