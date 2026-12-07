# Betoch

Betoch is an Addis Ababa house rental and property finder. It connects tenants and landlords, with administration tools for listing and account review. The application uses React, Vite, Express, TypeScript, MongoDB, and Mongoose.

## Workspace

- `apps/web` — responsive React frontend.
- `apps/api` — Express REST API and Mongoose models.
- `docs/PRODUCT.md` — product scope and workflows.
- `docs/PROGRESS.md` — implemented features, verification, and remaining release work.

## Requirements

- Node.js 20 or newer and npm.
- MongoDB 7+ locally, or a MongoDB Atlas database. The API requires a reachable database to start.

## Local setup

1. Install dependencies from the repository root: `npm ci`.
2. Copy `apps/api/.env.example` to `apps/api/.env` and configure `MONGODB_URI` and a random `JWT_SECRET` of at least 32 characters. The API loads this workspace-specific file relative to its server module, independent of the terminal's working directory. The recognized database key is `MONGODB_URI` (`MONGO_URI` is not read).
3. Copy `apps/web/.env.example` to `apps/web/.env`. Leave `VITE_API_URL` blank for local use; Vite proxies `/api` to `http://localhost:4000`.
4. Start the API in one terminal: `npm run dev:api`.
5. Start the frontend in another terminal: `npm run dev:web`.
6. Open the URL Vite prints (normally `http://localhost:5173`). The API health endpoint is `http://localhost:4000/api/health`; interactive API docs are at `http://localhost:4000/api/docs`.

Register as a tenant or landlord through the site. Admin is not a public registration role. To create the first admin, set `ADMIN_NAME`, `ADMIN_EMAIL`, and a unique `ADMIN_PASSWORD` (at least 12 characters) in `apps/api/.env`, then run `npm run admin:create --workspace @betoch/api` from the repository root. The command refuses to run if an admin already exists.

## MongoDB Atlas free database setup

1. Create/sign in to a MongoDB Atlas account and create a project.
2. Create an **M0 Free** cluster (Atlas may label free deployments as an M0 cluster), choose a region near the API, and wait for provisioning.
3. In **Database Access**, create a database user with a strong unique password. This is separate from your Atlas account login. Grant only the database access the app needs.
4. In **Network Access**, add the current development machine's public IP. Avoid `0.0.0.0/0` for a lasting allow-list entry; it permits connections from any IP.
5. Open the cluster's **Connect** flow and copy the Node.js driver connection string. Replace the username, password, and database name with your values, URL-encode special characters in the password, and set it as `MONGODB_URI` in `apps/api/.env`, for example: `mongodb+srv://<db-user>:<url-encoded-password>@<cluster-host>/betoch?retryWrites=true&w=majority`.
6. Restart the API. It connects to MongoDB and initializes Mongoose indexes at startup. `GET /api/health` returns HTTP 200 only while the database connection is ready; use the integration-test command below to verify persisted workflows.

Never paste credentials into source files, chat, or Git. `.env` files are ignored by Git; keep backups and access restricted. Atlas free-tier limits apply and can change; check Atlas before production use. GridFS images are stored in the same database under the `propertyImages` bucket.

## Environment variables

| Variable | App | Purpose |
| --- | --- | --- |
| `NODE_ENV` | API | Runtime mode. |
| `PORT` | API | HTTP port (default `4000`). |
| `MONGODB_URI` | API | MongoDB connection string; required. |
| `JWT_SECRET` | API | Signing secret; required, minimum 32 characters. Use a cryptographically random value. |
| `JWT_EXPIRES_IN` | API | Token lifetime (default `1d`). |
| `CLIENT_ORIGIN` | API | Allowed browser origin for CORS (default local Vite origin). |
| `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` | API | One-time admin bootstrap inputs; keep blank except while provisioning. |
| `VITE_API_URL` | Web | API base URL including `/api`; blank locally, e.g. `https://api.example.com/api` in deployment. |

Templates: `apps/api/.env.example` and `apps/web/.env.example`. Do not commit real `.env` files.

## Build and verification

- `npm run build` — API TypeScript output and frontend production bundle.
- `npm test` — backend unit/API tests and browser workflow checks. Browser checks require a locally installed Chrome or Microsoft Edge executable.
- `npm run test:integration --workspace @betoch/api` — runs the Atlas-backed workflow suite using `apps/api/.env`. It creates uniquely named temporary records and deletes only those records when the test finishes.
- `npm run test:a11y` — browser-based axe WCAG 2.1 A/AA checks and responsive/workflow checks.
- `npm audit` — dependency vulnerability report.

Database-independent tests use API fixtures. The explicit integration suite connects to the configured MongoDB database and verifies real persistence and GridFS using temporary records.

## Deployment

`render.yaml` defines the API service and health check. `vercel.json` configures the Vite SPA. Before launch, configure Atlas networking and database user, `MONGODB_URI`, `JWT_SECRET`, `CLIENT_ORIGIN` (the exact production web origin), and `VITE_API_URL` (the API origin ending in `/api`) in the hosting providers. Configure `PORT` only if the host requires it. Bootstrap the admin after the production database is configured. Verify CORS, database connectivity, image upload/read, account workflows, and production builds using the real deployment environment. No deployment has been performed.
