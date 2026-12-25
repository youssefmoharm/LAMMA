# LAMMA (لَمّة)

**Your Style. Your LAMMA.** An Egypt-first fashion discovery companion: follow brands, keep products from any store, and buy from the original merchant.

LAMMA has no checkout. Merchants handle payment and delivery.

## Status

Phases 1 (foundation), 2 (core shopping) and 3 (adding products) are built. Phases and what each one needs are in [docs/roadmap.md](docs/roadmap.md).

## Layout

| Path | Contents |
| --- | --- |
| `apps/web` | Next.js web app |
| `packages/core` | Brand geometry, validation rules and database types, shared with the future mobile app |
| `supabase` | Migrations, access tests, email templates, local configuration |
| `docs` | [Architecture](docs/architecture.md), [design system](docs/design-system.md), [roadmap](docs/roadmap.md) |

## Run it locally

You need Node 22 or later, pnpm 10 and Docker.

```sh
pnpm install
pnpm db:start                                  # local Supabase; prints its keys
cp apps/web/.env.example apps/web/.env.local   # paste the publishable key
pnpm dev                                       # http://localhost:3000
```

Emails sent locally, such as sign-up confirmation, appear at http://127.0.0.1:54324. The "Sample" brands and products and a local administrator (`admin@lamma.test`, password `local-admin-only`) come from `supabase/seed.sql`, which never runs on a hosted project.

## Checks

```sh
pnpm lint && pnpm typecheck && pnpm test   # static checks and unit tests
pnpm test:db                               # who can read and write what
pnpm build && pnpm test:e2e                # full journeys, in both languages
```

After changing a migration, run `pnpm db:reset && pnpm db:types`. After changing the logo geometry, run `pnpm brand:build`.

## Going live

1. Create a hosted Supabase project, then `supabase link` and `supabase db push`. Do not seed it.
2. In Supabase Auth, set the site URL, copy both email templates and their subjects, require email confirmation, set the minimum password length to 8, and add an SMTP provider. The built-in mailer is for testing only.
3. For Google sign-in, add its credentials in Supabase, allow `https://<domain>/auth/callback`, and set `NEXT_PUBLIC_GOOGLE_AUTH=true`.
4. Create a Vercel project with `apps/web` as its root and set the variables from `.env.example`.
5. Set up visitor address forwarding for sign-in limits. See the known limits in [docs/architecture.md](docs/architecture.md).
6. Sign up on the live site, then make yourself the first administrator in the Supabase SQL editor. After that, manage staff under Account, Open admin.

   ```sql
   insert into public.user_roles (user_id, role)
   select id, 'admin' from auth.users where email = 'you@example.com';
   ```
