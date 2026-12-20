# FixFlow — Architecture, Lifecycle & Viva Guide

## 1. Module Architecture & Dependency Injection

FixFlow is organized into six cohesive NestJS modules:
- **`StorageModule`**: Defines the `FIXFLOW_STORE` injection token (`Symbol('FIXFLOW_STORE')`) and the `FixFlowStore` TypeScript interface. Registers `InMemoryFixFlowStore` under `FIXFLOW_STORE` and exports it.
- **`UsersModule`**: Wraps user lookups and strips `passwordHash` via `toPublicUser()`.
- **`AuthModule`**: Handles `POST /api/auth/register` (always creates `REQUESTER`, normalizes email, hashes password with `bcryptjs`) and `POST /api/auth/login` (issues signed JWT).
- **`CategoriesModule`**: Manages service categories (`GET`, `POST`, `PATCH`).
- **`RequestsModule`**: Implements the full request lifecycle (`OPEN -> ASSIGNED -> IN_PROGRESS -> RESOLVED -> CLOSED` / `CANCELLED`), ownership checks, capacity limits, audit history, and feedback.
- **`ReportsModule`**: Implements `GET /api/dashboard` with role-specific counts, technician workload, and average ratings.

### Swapping `FIXFLOW_STORE` Without Editing Services
Because `AuthService`, `UsersService`, `CategoriesService`, `RequestsService`, and `ReportsService` all inject `@Inject(FIXFLOW_STORE) private readonly store: FixFlowStore`, replacing the storage layer requires zero edits to business services.  
Run `npm run demo:fake-store` (`src/demo-fake-store.ts`), which uses `.overrideProvider(FIXFLOW_STORE).useValue(fakeStore)` to swap in a minimal fake store and call `CategoriesService` and `RequestsService` directly.

---

## 2. Concurrency Strategy (`runExclusive`)

All check-and-update operations (such as checking the 5-active-request limit before creating/reopening, checking the 3-job technician limit before assigning, or transitioning status) run inside `store.runExclusive(async () => { ... })`.  
`InMemoryFixFlowStore` maintains a promise-chain mutex (`mutexChain`) so that even if 5 `POST /api/requests` calls arrive concurrently via `Promise.all`, each check-and-update executes indivisibly one after another. Failed operations throw before mutating any map or appending audit history.

---

## 3. Request Lifecycle Evidence (`POST /api/requests`)

`POST /api/requests` is instrumented with `RequestLoggingMiddleware`, `JwtAuthGuard`, `RolesGuard`, `LifecycleTraceInterceptor`, global `ValidationPipe`, `RequestsController.create`, and global `ResponseTransformInterceptor`:

1. **Successful Request (`201 Created`)**:
   - `RequestLoggingMiddleware` generates `requestId` and sets `X-Request-Id`.
   - `JwtAuthGuard` verifies the Bearer token and sets `req.user`.
   - `RolesGuard` verifies `req.user.role === 'REQUESTER'`.
   - `LifecycleTraceInterceptor` logs `[Interceptor:Entry]`.
   - Global `ValidationPipe` trims and validates `CreateRequestDto`.
   - `RequestsController.create` -> `RequestsService.create` executes.
   - `LifecycleTraceInterceptor` logs `[Interceptor:Return]`; `ResponseTransformInterceptor` wraps `{ success: true, data, requestId }`.
   - `RequestLoggingMiddleware` `finish` listener logs `status=201` and `durationMs`.

2. **Authentication Failure (`401 Unauthorized`)**:
   - `RequestLoggingMiddleware` assigns `requestId` and sets `X-Request-Id`.
   - `JwtAuthGuard` rejects missing/invalid/expired token and throws `UnauthorizedException`.
   - **Skipped stages**: `RolesGuard`, `LifecycleTraceInterceptor`, `ValidationPipe`, `RequestsController`, `RequestsService`, and `ResponseTransformInterceptor`.
   - `RequestLoggingMiddleware` `finish` listener still logs `status=401` and `durationMs`.

3. **Validation Failure (`400 Bad Request`)**:
   - `RequestLoggingMiddleware` -> `JwtAuthGuard` -> `RolesGuard` pass.
   - `LifecycleTraceInterceptor` logs `[Interceptor:Entry]`.
   - Global `ValidationPipe` rejects short description / unknown field and throws `BadRequestException`.
   - **Skipped stages**: `RequestsController.create` and `RequestsService.create`.
   - `LifecycleTraceInterceptor` logs `[Interceptor:Error]` (does not convert error to 200).
   - `RequestLoggingMiddleware` `finish` listener logs `status=400` and `durationMs`.

---

## 4. Beginner Viva Quick-Reference
- **Why `@Inject(FIXFLOW_STORE)`?** TypeScript interfaces disappear at runtime, so NestJS needs a token (`Symbol('FIXFLOW_STORE')`) to know which concrete class (`InMemoryFixFlowStore`) to inject.
- **Why `Guards` before `Pipes`?** Guards decide *who* is allowed (401/403) before Pipes spend time transforming/validating the payload (400).
- **Why `whitelist: true` and `forbidNonWhitelisted: true`?** Automatically strips and rejects unexpected fields like `role: "DISPATCHER"` on registration or `status: "CLOSED"` on edit.
- **Why `PositiveIntPipe`?** Validates route `:id` before the controller runs, rejecting `abc`, `0`, `-1`, or `1.5` with `400 Bad Request`.
- **How is feedback attributed after reopen?** `RequestsService.resolve` saves `resolvedByTechnicianId = user.sub`, so feedback always credits the technician who completed the final successful repair.
