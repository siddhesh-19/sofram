# Security Notes

## Secrets

- Do not commit `.env` files, payment secrets, webhook signing secrets, or App Store credentials.
- Use `server/.env.example` as the template for local development.
- In CI, inject `DATABASE_URL`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, and any provider secrets through repository or environment secrets.

## Webhooks

- Stripe, Twilio, and SendGrid endpoints are implemented as idempotent receivers and persist raw payloads/events.
- Before production use, add provider signing-secret validation in front of each webhook route.
- Reject unsigned or stale webhook events in production.

## Auth

- Passwords are hashed with Argon2id.
- Access tokens are short-lived JWTs.
- Refresh tokens are opaque, rotated, and stored server-side as hashes.

## API Hardening

- Keep PostgreSQL private to the application network.
- Terminate TLS in front of the API in non-local environments.
- Rotate JWT and webhook secrets regularly.
- Rate limiting is enabled, but production deployments should also use edge throttling and centralized logging.
