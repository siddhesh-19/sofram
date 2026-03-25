# Sofram

Sofram is a monorepo for an OpenTable-style reservation platform with:

- `server/`: TypeScript + Express + Prisma + PostgreSQL
- `ios/`: SwiftUI iOS app with diner, staff, and admin shells

## What Is Implemented

- Email/password auth with JWT access tokens and rotating refresh tokens
- Restaurant discovery, detail pages, availability, reservation create/cancel, waitlist, staff shift views, and admin approval flows
- Concurrency-safe booking with PostgreSQL-backed `inventory_slots` row locking
- Seed data for diner, staff, and admin roles
- Jest integration tests for auth and overbooking prevention
- SwiftUI simulator app with SwiftData caching and XCTest/XCUITest coverage

## Repo Layout

```text
.
├── compose.yaml
├── docs/
├── ios/
└── server/
```

## Local Run

### 1. Install dependencies

```bash
npm install
```

### 2. Start PostgreSQL

Preferred, if Docker Desktop is running:

```bash
docker-compose -f compose.yaml up -d db redis
```

Fallback used during development on this machine:

```bash
initdb -D .postgres --username=sofram --auth=trust
pg_ctl -D .postgres -l .postgres.log -o "-p 55432" start
createdb -h localhost -p 55432 -U sofram sofram
```

### 3. Run migrations and seed data

```bash
DATABASE_URL=postgresql://sofram@localhost:55432/sofram?schema=public npm run server:migrate
DATABASE_URL=postgresql://sofram@localhost:55432/sofram?schema=public \
JWT_ACCESS_SECRET=test-access-secret-123456 \
JWT_REFRESH_SECRET=test-refresh-secret-123456 \
CLIENT_BASE_URL=http://localhost:5173 \
npm run server:seed
```

### 4. Start the API

```bash
DATABASE_URL=postgresql://sofram@localhost:55432/sofram?schema=public \
JWT_ACCESS_SECRET=test-access-secret-123456 \
JWT_REFRESH_SECRET=test-refresh-secret-123456 \
CLIENT_BASE_URL=http://localhost:5173 \
npm run server:dev
```

The API will listen on `http://localhost:4000`.

### 5. Generate and run the iOS app

Generate the Xcode project:

```bash
npm run ios:generate
```

List simulators:

```bash
xcrun simctl list devices available
```

Build on the simulator available on this machine:

```bash
npm run ios:build
```

Run tests on the same simulator:

```bash
npm run ios:test
```

Open in Xcode:

```bash
open /Users/cb.sid.ag/Projects/sofram/ios/Sofram.xcodeproj
```

The app defaults to `http://localhost:4000`. You can change it from the Profile tab after logging in.

## Seed Accounts

- Diner: `diner@sofram.app / DinerPass123!`
- Staff: `host@sofram.app / StaffPass123!`
- Admin: `admin@sofram.app / AdminPass123!`

## Verification Commands Run

```bash
npm run server:test
xcodebuild -project ios/Sofram.xcodeproj -scheme Sofram -destination 'platform=iOS Simulator,name=iPhone 17 Pro,OS=26.3.1' build
xcodebuild -project ios/Sofram.xcodeproj -scheme Sofram -destination 'platform=iOS Simulator,name=iPhone 17 Pro,OS=26.3.1' test
```
