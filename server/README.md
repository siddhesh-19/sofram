# Sofram Server

## Environment

Copy the example env file and point `DATABASE_URL` at PostgreSQL:

```bash
cp .env.example .env
```

For local verification on this machine, the database used during development was:

```bash
postgresql://sofram@localhost:55432/sofram?schema=public
```

## Commands

Install dependencies from the repo root:

```bash
npm install
```

Apply migrations:

```bash
DATABASE_URL=postgresql://sofram@localhost:55432/sofram?schema=public npm run migrate
```

Seed baseline accounts and restaurants:

```bash
DATABASE_URL=postgresql://sofram@localhost:55432/sofram?schema=public \
JWT_ACCESS_SECRET=test-access-secret-123456 \
JWT_REFRESH_SECRET=test-refresh-secret-123456 \
CLIENT_BASE_URL=http://localhost:5173 \
npm run seed
```

Run the API:

```bash
DATABASE_URL=postgresql://sofram@localhost:55432/sofram?schema=public \
JWT_ACCESS_SECRET=test-access-secret-123456 \
JWT_REFRESH_SECRET=test-refresh-secret-123456 \
CLIENT_BASE_URL=http://localhost:5173 \
npm run dev
```

Run tests:

```bash
DATABASE_URL=postgresql://sofram@localhost:55432/sofram?schema=public \
JWT_ACCESS_SECRET=test-access-secret-123456 \
JWT_REFRESH_SECRET=test-refresh-secret-123456 \
CLIENT_BASE_URL=http://localhost:5173 \
npm run test
```

## Seeded Accounts

- `diner@sofram.app / DinerPass123!`
- `host@sofram.app / StaffPass123!`
- `admin@sofram.app / AdminPass123!`
