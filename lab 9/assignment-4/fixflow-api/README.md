# FixFlow — Campus Maintenance and Service Dispatch System

**Course:** Full Stack Web Development (CS-301) — Fall 2026, Assignment 2  
**Student Name:** `<YOUR_FULL_NAME>`  
**Roll Number:** `<YOUR_ROLL_NUMBER>`  
**Tested Environment:** Node.js `v24.19.0`, npm `11.17.0`, NestJS `11.x`, TypeScript `5.7.x`

---

## 1. Installation & Configuration

```bash
npm install
```

Copy `.env.example` to `.env` and set your local values:

```bash
cp .env.example .env
```

`.env.example`:
```env
PORT=3000
JWT_SECRET=replace-with-a-long-random-secret-key
JWT_EXPIRES_IN=1h
```

---

## 2. Running, Seeding & Testing

| Command | Purpose |
| --- | --- |
| `npm run seed` | Runs the seed script and prints all seeded accounts, categories, and requests |
| `npm run start:dev` | Starts the API server in watch mode at `http://localhost:3000/api` |
| `npm run build` | Compiles TypeScript into `dist/` |
| `npm run start:prod` | Runs the compiled production build |
| `npm run test:e2e` | Executes all 11 acceptance scenarios in `test/app.e2e-spec.ts` |
| `npm run demo:fake-store` | Demonstrates swapping `FIXFLOW_STORE` with a fake implementation without editing services |

### Storage-Reset Behavior
`InMemoryFixFlowStore` seeds itself automatically on application startup (`OnModuleInit`). Because storage is in-memory, restarting the server resets all data back to the reproducible seed state.

---

## 3. Demonstration Accounts

All seeded accounts share the demo password: **`FixFlow123`**

| ID | Role | Email | Supported Categories |
| --- | --- | --- | --- |
| 1 | `DISPATCHER` | `dispatcher@fixflow.edu` | N/A |
| 2 | `REQUESTER` | `alice@fixflow.edu` | N/A |
| 3 | `REQUESTER` | `bob@fixflow.edu` | N/A |
| 4 | `TECHNICIAN` | `tech.elec@fixflow.edu` | `[1, 4]` (Electrical, Furniture) |
| 5 | `TECHNICIAN` | `tech.plumb@fixflow.edu` | `[2, 4]` (Plumbing, Furniture) |
| 6 | `TECHNICIAN` | `tech.it@fixflow.edu` | `[3, 1]` (IT Support, Electrical) |

Seeded Categories: `1: Electrical`, `2: Plumbing`, `3: IT Support`, `4: Furniture`.

---

## 4. API Endpoints (Prefix: `/api`)

All successful JSON responses are wrapped by `ResponseTransformInterceptor` as:
```json
{
  "success": true,
  "data": {},
  "requestId": "<uuid>"
}
```
Every response also includes the `X-Request-Id` header.

### Auth (Public)
- `POST /api/auth/register` (`201`) — Register a new `REQUESTER`. Rejects unknown fields (such as `role` or `userId`).
  - Sample: `{ "fullName": "Zara Ahmed", "email": "zara@fixflow.edu", "password": "Password1" }`
- `POST /api/auth/login` (`200`) — Authenticate and receive `{ accessToken, user }`.
  - Sample: `{ "email": "alice@fixflow.edu", "password": "FixFlow123" }`

### Categories (Authenticated)
- `GET /api/categories` (`200`) — List active categories (any authenticated user).
- `POST /api/categories` (`201`) — Create category (`DISPATCHER` only).
- `PATCH /api/categories/:id` (`200`) — Update or deactivate category (`DISPATCHER` only).

### Service Requests (Authenticated + Scoped)
- `POST /api/requests` (`201`) — Create request (`REQUESTER` only; max 5 active requests).
- `GET /api/requests` (`200`) — Search (`search`), filter (`categoryId`, `status`, `priority`), and paginate (`page`, `limit` 1–50). Scoped by role.
- `GET /api/requests/:id` (`200`) — Get request, current assignment, chronological status history, and feedback.
- `PATCH /api/requests/:id` (`200`) — Edit own `OPEN` request (`REQUESTER` only).
- `POST /api/requests/:id/cancel` (`200`) — Cancel own `OPEN` request (`REQUESTER` only).
- `POST /api/requests/:id/assign` (`200`) — Assign `OPEN` request to eligible technician (`DISPATCHER` only; max 3 active jobs).
- `POST /api/requests/:id/start` (`200`) — Start `ASSIGNED` work (assigned `TECHNICIAN` only).
- `POST /api/requests/:id/resolve` (`200`) — Complete `IN_PROGRESS` work with `resolutionNote` (assigned `TECHNICIAN` only).
- `POST /api/requests/:id/close` (`200`) — Confirm `RESOLVED` work (`REQUESTER` owner only).
- `POST /api/requests/:id/reopen` (`200`) — Reopen `RESOLVED` work with `reason`; clears assignment (`REQUESTER` owner only; subject to 5-active limit).
- `POST /api/requests/:id/feedback` (`201`) — Submit `rating` (1–5) and optional `comment` for own `CLOSED` request.

### Dashboard
- `GET /api/dashboard` (`200`) — Role-specific summary (requester counts, technician workload, dispatcher system-wide counts + technician ratings).

---

## 5. Known Limitations & Acknowledgments
- Data is stored in memory using `InMemoryFixFlowStore` behind the `FIXFLOW_STORE` token; data resets when the server restarts.
- No frontend UI is included (API-only assignment).
- AI assistance was used to scaffold and structure the NestJS modules, DTOs, and E2E tests; all code has been reviewed and tested locally.
