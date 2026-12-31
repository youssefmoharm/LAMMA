# LAMMA (لَمّة)

**Your Style. Your LAMMA.** An Egypt-first fashion discovery companion: follow brands, keep products from any store, and buy from the original merchant.

LAMMA has no checkout. Merchants handle payment and delivery.

## Status

Phases 1 (foundation), 2 (core shopping) and 3 (adding products) are built. Phases and what each one needs are in [docs/roadmap.md](docs/roadmap.md).

## Layout

| Path | Contents |
| --- | --- |
| `apps/web` | Next.js web app |
| `packages/core` | Brand geometry, and validation rules, shared with the future mobile app |
| `database` | Migrations, access tests, generated types, the local server and its commands |
| `docs` | [Architecture](docs/architecture.md), [design system](docs/design-system.md), [roadmap](docs/roadmap.md) |

## Run it locally

You need Node 22 or later, pnpm 10 and Docker.

```sh
pnpm install
pnpm db:start   # Postgres and a mailbox; writes apps/web/.env.local
pnpm dev        # http://localhost:3000
```

Emails sent locally, such as sign-up confirmation, appear at http://127.0.0.1:54324. The "Sample" brands and products and a local administrator (`admin@lamma.test`, password `local-admin-only`) come from `database/seed.sql`, which only runs on the local database.

## Checks

```sh
pnpm lint && pnpm typecheck && pnpm test   # static checks and unit tests
pnpm test:db                               # who can read and write what
pnpm build && pnpm test:e2e                # full journeys, in both languages
```

After changing a migration, run `pnpm db:reset && pnpm db:types`. After changing the logo geometry, run `pnpm brand:build`.

## Going live

Hosting is Neon for the database and Vercel for the site. Both have free plans that need no card. What the free plans allow is in [docs/architecture.md](docs/architecture.md#known-limits).

1. Create a Neon project on Postgres 18 in Frankfurt, with a database called `lamma` and an owner called `lamma_owner`. In a terminal, set `DATABASE_OWNER_URL` to its direct address, the one without `-pooler`. Keep that address out of the app and out of every file.
2. Run `pnpm db:migrate`, then `pnpm db:app-login`. The second gives the app its own limited login and prints the `DATABASE_URL` to use. Running it again replaces the password.
3. Create a Vercel project with `apps/web` as its root and set these:

   | Variable | Value |
   | --- | --- |
   | `DATABASE_URL` | What step 2 printed |
   | `AUTH_SECRET` | `openssl rand -base64 32`. Changing it signs everyone out |
   | `SMTP_URL` | A real mail sender. Nobody can confirm an account without one. For Gmail, `smtps://you@gmail.com:<app password>@smtp.gmail.com:465` |
   | `MAIL_FROM` | `LAMMA`, to send from the address in `SMTP_URL`, or `LAMMA <hello@your-domain>` |
   | `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` | `openssl rand -base64 32`. Pages opened before an update keep working after it |
   | `NEXT_PUBLIC_SITE_URL` | `https://<domain>`, without a trailing slash |
   | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Optional. In Google Cloud, allow the redirect address `https://<domain>/api/auth/callback/google` |

4. Sign up on the live site, then make yourself the first administrator in Neon's SQL editor. After that, manage staff under Account, Open admin.

   ```sql
   insert into public.user_roles (user_id, role)
   select id, 'admin' from accounts.users where email = 'you@example.com';
   ```

5. Switch on Web Analytics in the Vercel project. Put the site's address in `.github/workflows/watch.yml`, then run Watch under the repository's Actions with the test alert ticked, and check that GitHub's email arrives.

The sample shop is never added to a hosted database.
