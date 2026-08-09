# MySQL Setup

This repository is still backed by MongoDB in the existing application code,
but the MySQL foundation is now scaffolded for a Laravel-style migration path.

## Added

- `DATABASE_URL` and `MYSQL_*` env vars in `.env.example`
- `mysql2` runtime support in `src/lib/mysql.ts`
- `knex` migration scaffolding in `knexfile.cjs`
- MySQL migration/seed folders under `database/`

## Available scripts

- `pnpm db:mysql:migrate`
- `pnpm db:mysql:rollback`
- `pnpm db:mysql:make <name>`
- `pnpm db:mysql:seed`

## Local env example

```env
DATABASE_URL=mysql://user:password@127.0.0.1:3306/propertypro
MYSQL_HOST=127.0.0.1
MYSQL_PORT=3306
MYSQL_USER=root
MYSQL_PASSWORD=
MYSQL_DATABASE=propertypro
```

## Important

The current app logic still imports MongoDB/Mongoose models heavily. The next
phase is the actual data-layer migration from `src/models/*` and the API routes
that depend on them.
