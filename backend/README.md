# Career Copilot — Backend (Module 1: Foundation + Auth)

## What's in this module

```
backend/
├── src/
│   ├── config/
│   │   ├── env.ts          # zod-validated env config, fails fast on boot if misconfigured
│   │   └── db.ts           # MongoDB connection with retry/backoff + graceful shutdown
│   ├── middleware/
│   │   ├── auth.ts         # requireAuth, requireVerifiedEmail, requireRole (RBAC)
│   │   ├── validate.ts     # generic zod request validator
│   │   ├── rateLimit.ts    # global limiter + stricter auth-endpoint limiter
│   │   └── errorHandler.ts # centralized error formatting, 404 handler
│   ├── modules/
│   │   └── auth/
│   │       ├── models/
│   │       │   ├── User.model.ts
│   │       │   └── RefreshToken.model.ts
│   │       ├── auth.validation.ts   # zod schemas
│   │       ├── auth.service.ts      # business logic (no HTTP concerns)
│   │       ├── auth.controller.ts   # thin HTTP layer
│   │       ├── auth.serializer.ts   # strips sensitive fields from responses
│   │       ├── auth.routes.ts
│   │       └── __tests__/           # supertest + mongodb-memory-server integration tests
│   ├── utils/
│   │   ├── jwt.ts, password.ts, mailer.ts, logger.ts, AppError.ts
│   ├── app.ts     # express app assembly
│   └── server.ts  # entrypoint, graceful shutdown
├── Dockerfile
├── jest.config.js
└── .env.example
```

## Why this architecture

- **Service/Controller split**: `auth.service.ts` has zero Express types in it — it's pure business logic you can unit test or call from a script/CLI. `auth.controller.ts` only translates HTTP ↔ service calls. This is what lets you swap REST for GraphQL later without touching business logic.
- **Refresh token rotation with reuse detection**: every refresh issues a new token and revokes the old one. If a revoked token is replayed (stolen-token scenario), the *entire* session chain for that user is revoked, not just the one token. Tokens are stored as SHA-256 hashes, never raw, so a DB leak doesn't leak live sessions.
- **Fail-fast config**: `env.ts` validates all required environment variables with zod at process boot. A missing `JWT_ACCESS_SECRET` crashes the server immediately with a clear message instead of failing mysteriously on the first login attempt.
- **Path aliases** (`@config`, `@modules`, etc.) keep imports readable as the module count grows — this matters once you add `resume`, `interview`, `dashboard`, `admin` modules alongside `auth`.

## Setup

```bash
cd backend
cp .env.example .env        # then fill in JWT secrets (openssl rand -hex 32) and MONGO_URI
npm install
npm run dev                 # http://localhost:4000/health should return {"success":true}
```

Or via Docker Compose from the repo root:
```bash
docker compose up --build
```

## Testing

```bash
npm test
```

Tests spin up an in-memory MongoDB (`mongodb-memory-server`), so no real database is needed. Coverage includes: registration + duplicate-email + weak-password rejection, login success/failure, protected-route access control, refresh token rotation, and **replay-attack detection** on refresh tokens.

> Note: dependencies could not be installed/run in the sandbox this was generated in (no network access there), so `npm test` has not been executed by me — run it in your own environment to confirm, and tell me if anything fails so I can fix it directly.

## Extending this module

- Add a new module the same way: `src/modules/<name>/{model,service,controller,routes,validation}.ts`, then `app.use("/api/v1/<name>", <name>Routes)` in `app.ts`.
- To add a new OAuth provider, mirror `loginWithGoogle` in `auth.service.ts` and add a matching route.
- Admin-only routes: `router.get("/admin/x", requireAuth, requireRole("admin"), handler)`.
