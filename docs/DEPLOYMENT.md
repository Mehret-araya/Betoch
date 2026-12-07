# Production deployment guide

This guide deploys the existing MERN application: the Express API to Render, the Vite SPA to Vercel, and MongoDB to Atlas. No production deployment has been performed. Use separate production credentials and a production database; never paste secrets into Git, chat, or screenshots.

## 1. Prepare MongoDB Atlas

1. Create a production Atlas project and cluster. Keep production data separate from development and integration-test databases.
2. Create a dedicated database user for Betoch with read/write access only to the application database. Do not use your Atlas account login as the application user.
3. In Atlas **Network Access**, allow the outbound IP addresses/ranges shown for the Render API service. Recheck this if Render reports an outbound address change. Avoid a permanent `0.0.0.0/0` rule where a narrower allow-list is available.
4. Copy the Node.js connection string from Atlas and set it as Render's `MONGODB_URI`. URL-encode special characters in the database user's password. Keep the URI only in the Render secret/environment settings.
5. The API initializes Mongoose indexes at startup. Index creation requires the database user to have permission to create indexes. Existing documents are not reset or migrated by startup.

For recovery, enable the Atlas backup option available for the chosen tier and retention needs. Also keep scheduled encrypted database exports and test restoring them to a separate database. GridFS image files are stored in the same database (`propertyImages.files` and `propertyImages.chunks`) and must be included in backups. Never run a restore over production without a reviewed recovery plan.

## 2. Deploy the API to Render

The root `render.yaml` is the Blueprint configuration. In Render, create a Blueprint instance from the Betoch repository and review the service values before applying it. The API workspace is built from the repository root.

The configured commands are:

```text
Build:  npm ci && npm run build --workspace @betoch/api
Start:  npm run start --workspace @betoch/api
Health: /api/health
```

Set these environment variables in the Render service:

| Name | Required | Value |
| --- | --- | --- |
| `NODE_ENV` | Yes | `production` (set by `render.yaml`). |
| `MONGODB_URI` | Yes | Atlas application connection string; enter as a secret. |
| `JWT_SECRET` | Yes | Random secret of at least 32 characters. Render Blueprint generates a value; keep it private. Rotating it invalidates existing login tokens. |
| `CLIENT_ORIGIN` | Yes | Exact Vercel website origin, such as `https://your-project.vercel.app`; no path or trailing slash. Multiple exact origins may be comma-separated. |
| `PORT` | No | Render supplies this automatically; do not hard-code it. The server reads `process.env.PORT` and falls back to 4000 locally. |
| `JWT_EXPIRES_IN` | No | Optional token lifetime; defaults to `1d`. |

After deploy, copy the Render service's HTTPS origin (without `/api`) for the frontend configuration. The server reads Render's `PORT` and calls `app.listen(port)` without a host override; Node binds to an unspecified network address, as required for a public Render web service. Verify that Render reports the `/api/health` check as healthy. A 503 response means the process does not have a ready MongoDB connection; check Atlas network access, the database user, and `MONGODB_URI` in Render without sharing the value.

## 3. Deploy the frontend to Vercel

Import the same repository into Vercel. Keep the project root at the repository root so npm workspaces and the root lockfile are available. The checked-in `vercel.json` configures:

```text
Install: npm ci
Build:   npm run build --workspace @betoch/web
Output:  apps/web/dist
```

Add this Vercel environment variable for **Production** (and Preview only if Preview should call a safe non-production API):

| Name | Value |
| --- | --- |
| `VITE_API_URL` | Render API HTTPS origin followed by `/api`, for example `https://your-api.onrender.com/api`. |

Vite embeds `VITE_API_URL` during build. Redeploy after changing it. Do not set this to localhost in Vercel. The frontend falls back to relative `/api` when unset, which is suitable for local Vite proxy development but is not the Render API origin. The Vercel rewrite sends SPA routes to `index.html`.

Once Vercel assigns the production domain, set that exact origin as Render's `CLIENT_ORIGIN`, then redeploy/restart the API. If using a custom domain, add its exact origin too. CORS does not use the API URL or a URL path.

## 4. Create the first production administrator

Public registration cannot create admins. After verifying the production API and database, run the existing one-time bootstrap command from the repository root on a secured machine, with `apps/api/.env` temporarily configured to the production `MONGODB_URI` and one-time `ADMIN_NAME`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD` values:

```powershell
npm ci
npm run admin:create --workspace @betoch/api
```

`ADMIN_PASSWORD` must be at least 12 characters. The command refuses to create another admin when one already exists. Remove the one-time `ADMIN_*` values and the temporary production URI from the local environment immediately afterward. Do not commit `.env`. If you cannot safely configure a trusted local environment, use an approved secure operations method instead; never send the credentials in chat.

## 5. Verify the deployment

1. Open `https://<render-service-host>/api/health`; expect HTTP 200 and `database: "connected"`.
2. Open the Vercel domain and test client-side navigation, refresh on a nested route, property search, and detail pages.
3. Verify CORS using the deployed Vercel origin. A browser CORS error usually means `CLIENT_ORIGIN` does not exactly match the website origin, including `https` and any custom domain.
4. Complete tenant and landlord registration/login with non-sensitive test accounts. Create a test listing, approve it as admin, search for it, and exercise a visit request and decision.
5. Upload and display a test image, then remove it through `DELETE /api/properties/:id/images/:imageId`. Confirm it is streamed through `GET /api/media/:id` and removed from GridFS. Archiving a property with `DELETE /api/properties/:id` does not remove its images.
6. Send a test contact message and verify it appears in the admin inbox.
7. Confirm production builds in the hosting logs. Run real-data integration checks only against an explicitly designated test database: the integration suite writes and removes uniquely named records.

Useful endpoints:

```text
API health:      https://<render-service-host>/api/health
API documentation: https://<render-service-host>/api/docs
OpenAPI JSON:    https://<render-service-host>/api/openapi.json
```

## Troubleshooting

- **Render health check is 503 / deployment exits:** confirm `MONGODB_URI` is set, Atlas allows the Render service's outbound addresses, the database user/password are correct, and the user can initialize indexes. Startup logs intentionally omit connection details.
- **API reports missing `JWT_SECRET`:** set a secret of at least 32 characters in Render and restart. Do not copy a real secret into source files.
- **Browser reports CORS rejection:** set `CLIENT_ORIGIN` to the exact deployed frontend origin(s), with no path or trailing slash, then restart the API.
- **Frontend calls the wrong API:** set Vercel `VITE_API_URL` to the Render HTTPS origin ending exactly in `/api`, then trigger a new production build/deployment.
- **A nested frontend URL returns 404:** confirm Vercel is using the repository-root `vercel.json` rewrite and the SPA output directory is `apps/web/dist`.
- **Images fail:** confirm the API is connected to the same Atlas database that stores the listing, the image route is reachable, and backups include both GridFS collections.

## Operational items before broad production use

- Choose a tested backup and restore schedule and a retention policy for contact messages.
- Add centralized monitoring and alerting that redact credentials and personal data.
- The current API rate limits are in-memory per instance; use a shared store before scaling the API horizontally.
- Set upload quotas and monitor database/GridFS growth. A listing can have at most 12 images total; each upload request accepts up to eight files, each limited to 5 MiB, for a maximum aggregate file payload of 40 MiB per request, excluding multipart framing. Multer buffers the files in memory.
- Review the authentication storage model (JWT in browser local storage), CSP policy, and account recovery/password-reset requirements for the intended threat model. Helmet sets CSP headers on API responses, with `unsafe-inline` directives; the Vercel frontend currently has no CSP headers configured in `vercel.json`.
- Complete live browser and API acceptance checks against the production domains. No Render/Vercel deployment or production-domain test has been run by this guide's author.
