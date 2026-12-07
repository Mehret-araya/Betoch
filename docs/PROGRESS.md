# Development progress

## Implemented

- Public property search/detail pages, neighborhood and rent filters, paginated results, monthly ETB pricing context, and responsive layout.
- Tenant registration/login, visit requests, visit tracking/cancellation, and automatic rejection of outstanding pending requests when a property is marked rented.
- Landlord listing CRUD/status management, visit request decisions, and aggregate property/visit statistics (overall counts and per-listing visit totals/statuses).
- Admin account activation, listing moderation, platform statistics and Mongo-backed reports by listing/visit/account/contact status, neighborhood/landmark setup, and contact-message inbox/status management.
- Public contact form with server-side validation, honeypot handling and rate limiting; messages are persisted in MongoDB for admin review.
- Express/Mongoose API with password hashing, JWT auth, role and ownership guards, validation, centralized errors, security headers, and OpenAPI/Swagger UI.
- MongoDB schemas and indexes for users, listings, neighborhoods, landmarks, visits, and contact messages. Listing image uploads use GridFS with validated image type/size and ownership checks.
- Render/Vercel configuration templates. Saved listings remain explicitly deferred in `PRODUCT.md`.

## Verification for this stage

- API TypeScript production build — passed.
- Frontend TypeScript/Vite production build — passed (Vite production bundle generated).
- Backend tests — 25 passed, 0 failed, including OpenAPI routes, redacted server-error logging, admin report authorization, contact validation/honeypot, Mongo URI scheme validation, landlord-stat aggregation formatting and ObjectId matching, API validation, price/geo utilities, and visit rules.
- Atlas-backed API integration workflow — passed for registration/login, duplicate email, role guards, profile updates, admin moderation/account status/reports, persisted search and pagination, price context from four database listings, visit approval/conflict/rented transitions, contact inbox persistence, and GridFS upload/read/delete. Temporary fixtures were removed after the test.
- Browser workflow checks — passed for mobile/desktop overflow, mobile navigation, search pagination, logout, contact submission, landlord registration/statistics, and admin reports/contact status workflow.
- axe-core browser checks — passed on home, property detail, contact, registration, landlord dashboard, and admin dashboard for WCAG 2.1 A/AA.
- `npm audit` — 0 vulnerabilities across 368 reported dependencies (150 production, 219 development, 79 optional).
- Production configuration review — Render uses the API workspace build/start commands and dynamic `PORT`; Vercel uses the workspace build, `apps/web/dist`, and an SPA rewrite. `VITE_API_URL` is build-time configuration and must point to the Render API in Vercel.
- Deployment instructions — [`docs/DEPLOYMENT.md`](DEPLOYMENT.md) documents Atlas permissions/network access, Render and Vercel environment setup, admin bootstrap, verification, backup recommendations, and troubleshooting.
- Live MongoDB Atlas connection, model/index initialization, database-ready health reporting, and data-backed workflows — verified locally on 2026-12-07. The API connected, initialized Mongoose models/indexes, returned HTTP 200 with database readiness, listened on port 4000, and completed the integration workflow.

The integration test is an explicit opt-in command because it writes uniquely named temporary records to the configured database and removes only those records after completion. Regular backend tests remain database-independent. Browser checks use API fixtures and require local Chrome or Microsoft Edge.

## MongoDB readiness

The API requires `MONGODB_URI` and a 32-character minimum `JWT_SECRET`. Startup connects with a 10-second server-selection timeout and awaits Mongoose model index initialization. `Property` has a `2dsphere` location index and compound search indexes; `VisitRequest` has partial unique indexes to prevent duplicate pending requests and overlapping approved visits by listing/day. References between listings, users, visits, landmarks, and neighborhoods use Mongoose ObjectIds. GridFS uses the `propertyImages` bucket in the same database.

See the root README for free Atlas setup, environment variables, local run commands, and deployment configuration. Database credentials must be supplied by the operator; none are stored in the repository.

## Remaining release work

1. Review operational concerns before production: contact retention/spam handling, backup restore drills, monitoring, shared rate-limit behavior across multiple API instances, upload storage/quotas, and the browser token-storage/CSP threat model. 5xx API logs now omit raw driver error details.
2. Configure production environment values and verify Render/Vercel origins, CORS, database access, image delivery, and role workflows. No production deployment has been performed.
3. Complete production live tests and the remaining acceptance checks after production origins and credentials are configured.

The API explicitly loads `apps/api/.env` relative to the server module so workspace startup does not depend on the shell's working directory. `.env` values are ignored by Git and remain untracked.
