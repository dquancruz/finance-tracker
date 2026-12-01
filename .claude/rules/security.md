---
description: Security rules for sensitive areas
paths: ["apps/api/src/**", "apps/web/src/lib/**", "apps/web/src/app/api/**", "apps/web/src/app/(auth)/**", "apps/web/src/middleware.ts", "apps/web/next.config.ts", "apps/web/public/sw.js", "apps/*/Dockerfile", "apps/*/.env.example", ".github/workflows/**"]
---
# Security Rules

- Never commit secrets, tokens, or credentials — use the gitignored `.env` / `.env.local` files and the hosting provider's variables.
- Auth: use `argon2id` or `bcrypt` for hashing; never MD5/SHA1 for passwords.
- JWT: validate signature, expiration, and audience on every request.
- NoSQL: parameterize queries — never interpolate user input into MongoDB filters.
- Scope every query by the authenticated user's id.
- Database credentials: least privilege (read/write on this app's database only).
- For changes in this area: invoke `security-expert` for a deep review.
