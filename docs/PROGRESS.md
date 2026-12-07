# Development progress

## Implemented

- Public property search/detail pages, neighborhood and rent filters, monthly ETB pricing context, and responsive layout.
- Tenant registration/login, visit requests, visit tracking/cancellation.
- Landlord listing CRUD/status management, visit request decisions, and aggregate property/visit statistics (overall counts and per-listing visit totals/statuses).
- Admin account activation, listing moderation, platform statistics, neighborhood/landmark setup, and contact-message inbox/status management.
- Public contact form with server-side validation, honeypot handling and rate limiting; messages are persisted in MongoDB for admin review.
- Express/Mongoose API with password hashing, JWT auth, role and ownership guards, validation, centralized errors, security headers, and OpenAPI/Swagger UI.
- MongoDB schemas and indexes for users, listings, neighborhoods, landmarks, visits, and contact messages. Listing image uploads use GridFS with validated image type/size and ownership checks.
- Render/Vercel configuration templates. Saved listings remain explicitly deferred in `PRODUCT.md`.

## Verification for this stage

- API TypeScript production build — passed.
- Frontend TypeScript/Vite production build — passed (Vite production bundle generated).
- Backend tests — 22 passed, 0 failed, including OpenAPI routes, contact validation/honeypot, Mongo URI scheme validation, landlord-stat aggregation formatting and ObjectId matching, auth guards, API validation, price/geo utilities, and visit rules.
- Browser workflow checks — passed for mobile/desktop overflow, mobile navigation, contact submission, landlord registration/statistics rendering, and admin contact status workflow.
- axe-core browser checks — passed on home, contact, and registration pages for WCAG 2.1 A/AA.
- `npm audit` — 0 vulnerabilities across 368 reported dependencies (150 production, 219 development, 79 optional).
- Live MongoDB Atlas connection and startup index initialization — verified locally on 2026-12-07. The API connected, initialized Mongoose models/indexes, listened on port 4000, and returned a successful health response. Data-changing persistence workflows and GridFS reads/writes have not yet been exercised end to end.

Browser tests use API route fixtures for frontend checks. Backend tests exercise pure logic and request validation/auth guards without claiming a MongoDB connection. Browser checks need a local Chrome or Microsoft Edge installation.

## MongoDB readiness

The API requires `MONGODB_URI` and a 32-character minimum `JWT_SECRET`. Startup connects with a 10-second server-selection timeout and awaits Mongoose model index initialization. `Property` has a `2dsphere` location index and compound search indexes; `VisitRequest` has partial unique indexes to prevent duplicate pending requests and overlapping approved visits by listing/day. References between listings, users, visits, landmarks, and neighborhoods use Mongoose ObjectIds. GridFS uses the `propertyImages` bucket in the same database.

See the root README for free Atlas setup, environment variables, local run commands, and deployment configuration. Database credentials must be supplied by the operator; none are stored in the repository.

## Remaining release work

1. Run real persistence, auth/ownership, visit-conflict, contact-inbox, and GridFS integration checks against the configured Atlas database.
2. Review operational concerns before production: contact retention/spam handling, backups, logging/monitoring, rate-limit behavior across multiple API instances, and upload storage/quotas.
3. Configure production environment values and verify Render/Vercel origins, CORS, database access, image delivery, and role workflows. No production deployment has been performed.

The API explicitly loads `apps/api/.env` relative to the server module so workspace startup does not depend on the shell's working directory. `.env` values are ignored by Git and remain untracked.
