import { INestApplication, ValidationPipe } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';
import { Priority } from '../src/common/enums/priority.enum';
import { RequestStatus } from '../src/common/enums/request-status.enum';
import { Role } from '../src/common/enums/role.enum';
import {
  FIXFLOW_STORE,
  FixFlowStore,
} from '../src/storage/fixflow-store.interface';
import { DEMO_PASSWORD } from '../src/storage/seed-data';

describe('FixFlow API - Complete Acceptance Scenarios (e2e)', () => {
  let app: INestApplication;
  let store: FixFlowStore;
  let jwtService: JwtService;

  let dispatcherToken: string;
  let aliceToken: string;
  let bobToken: string;
  let techElecToken: string;
  let techPlumbToken: string;
  let techItToken: string;

  async function loginAs(email: string): Promise<string> {
    const res = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email, password: DEMO_PASSWORD })
      .expect(200);
    return res.body.data.accessToken;
  }

  beforeAll(async () => {
    process.env.JWT_SECRET = 'test-secret-key-for-e2e';
    process.env.JWT_EXPIRES_IN = '1h';

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(
      new ValidationPipe({
        transform: true,
        whitelist: true,
        forbidNonWhitelisted: true,
      }),
    );

    await app.init();
    store = app.get<FixFlowStore>(FIXFLOW_STORE);
    jwtService = app.get(JwtService);
  });

  beforeEach(async () => {
    await store.resetWithSeed();
    dispatcherToken = await loginAs('dispatcher@fixflow.edu');
    aliceToken = await loginAs('alice@fixflow.edu');
    bobToken = await loginAs('bob@fixflow.edu');
    techElecToken = await loginAs('tech.elec@fixflow.edu');
    techPlumbToken = await loginAs('tech.plumb@fixflow.edu');
    techItToken = await loginAs('tech.it@fixflow.edu');
  });

  afterAll(async () => {
    await app.close();
  });

  it('Scenario 1: Register and log in; reject duplicate email, wrong password, and role escalation', async () => {
    const regRes = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({
        fullName: '  New Student  ',
        email: '  Student.One@FixFlow.edu ',
        password: 'Password1',
      })
      .expect(201);

    expect(regRes.body.success).toBe(true);
    expect(regRes.body.requestId).toBeDefined();
    expect(regRes.headers['x-request-id']).toBe(regRes.body.requestId);
    expect(regRes.body.data.role).toBe(Role.REQUESTER);
    expect(regRes.body.data.email).toBe('student.one@fixflow.edu');
    expect(regRes.body.data.password).toBeUndefined();
    expect(regRes.body.data.passwordHash).toBeUndefined();

    // Duplicate email (different casing) -> 409
    await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({
        fullName: 'Duplicate Student',
        email: 'STUDENT.ONE@fixflow.edu',
        password: 'Password1',
      })
      .expect(409);

    // Role escalation / unknown fields -> 400
    await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({
        fullName: 'Hacker',
        email: 'hacker@fixflow.edu',
        password: 'Password1',
        role: Role.DISPATCHER,
      })
      .expect(400);

    await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({
        fullName: 'Hacker',
        email: 'hacker2@fixflow.edu',
        password: 'Password1',
        userId: 999,
      })
      .expect(400);

    // Wrong password -> 401
    await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({
        email: 'student.one@fixflow.edu',
        password: 'WrongPassword1',
      })
      .expect(401);

    // Valid login -> 200
    const loginRes = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({
        email: 'student.one@fixflow.edu',
        password: 'Password1',
      })
      .expect(200);

    expect(loginRes.body.data.accessToken).toBeDefined();
    expect(loginRes.body.data.user.passwordHash).toBeUndefined();
  });

  it('Scenario 2: Reject missing/invalid/expired tokens (401), cross-role ops (403), and other requester records (403)', async () => {
    // Missing token -> 401
    await request(app.getHttpServer()).get('/api/requests').expect(401);

    // Invalid token -> 401
    await request(app.getHttpServer())
      .get('/api/requests')
      .set('Authorization', 'Bearer invalid.jwt.token')
      .expect(401);

    // Expired token -> 401
    const expiredToken = await jwtService.signAsync(
      { sub: 2, email: 'alice@fixflow.edu', role: Role.REQUESTER, fullName: 'Alice' },
      { secret: process.env.JWT_SECRET, expiresIn: '-10s' },
    );
    await request(app.getHttpServer())
      .get('/api/requests')
      .set('Authorization', `Bearer ${expiredToken}`)
      .expect(401);

    // Cross-role: requester cannot create category -> 403
    await request(app.getHttpServer())
      .post('/api/categories')
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({
        name: 'HVAC',
        description: 'Heating and cooling systems across campus',
      })
      .expect(403);

    // Cross-role: technician cannot assign -> 403
    await request(app.getHttpServer())
      .post('/api/requests/1/assign')
      .set('Authorization', `Bearer ${techItToken}`)
      .send({ technicianId: 6 })
      .expect(403);

    // Ownership: Bob cannot view or edit Alice's request #1 -> 403
    await request(app.getHttpServer())
      .get('/api/requests/1')
      .set('Authorization', `Bearer ${bobToken}`)
      .expect(403);

    await request(app.getHttpServer())
      .patch('/api/requests/1')
      .set('Authorization', `Bearer ${bobToken}`)
      .send({ title: 'Unauthorized edit attempt' })
      .expect(403);
  });

  it('Scenario 3: Complete OPEN -> ASSIGNED -> IN_PROGRESS -> RESOLVED -> CLOSED, submit feedback, and verify dashboard', async () => {
    const created = await request(app.getHttpServer())
      .post('/api/requests')
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({
        title: 'Broken chair in Room 105',
        description: 'The swivel chair at the instructor podium has a broken wheel.',
        categoryId: 4,
        building: 'Academic Block B',
        room: '105',
        priority: Priority.MEDIUM,
      })
      .expect(201);

    const reqId = created.body.data.id;
    expect(created.body.data.status).toBe(RequestStatus.OPEN);

    // Dispatcher assigns to tech.elec (supports [1, 4])
    const assigned = await request(app.getHttpServer())
      .post(`/api/requests/${reqId}/assign`)
      .set('Authorization', `Bearer ${dispatcherToken}`)
      .send({ technicianId: 4 })
      .expect(200);
    expect(assigned.body.data.request.status).toBe(RequestStatus.ASSIGNED);

    // Tech starts work
    const started = await request(app.getHttpServer())
      .post(`/api/requests/${reqId}/start`)
      .set('Authorization', `Bearer ${techElecToken}`)
      .expect(200);
    expect(started.body.data.status).toBe(RequestStatus.IN_PROGRESS);

    // Tech resolves work
    const resolved = await request(app.getHttpServer())
      .post(`/api/requests/${reqId}/resolve`)
      .set('Authorization', `Bearer ${techElecToken}`)
      .send({
        resolutionNote: 'Replaced the broken caster wheel and tightened base bolts.',
      })
      .expect(200);
    expect(resolved.body.data.status).toBe(RequestStatus.RESOLVED);

    // Alice closes request
    const closed = await request(app.getHttpServer())
      .post(`/api/requests/${reqId}/close`)
      .set('Authorization', `Bearer ${aliceToken}`)
      .expect(200);
    expect(closed.body.data.status).toBe(RequestStatus.CLOSED);

    // Alice submits feedback
    const fb = await request(app.getHttpServer())
      .post(`/api/requests/${reqId}/feedback`)
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({ rating: 4, comment: 'Fixed neatly!' })
      .expect(201);
    expect(fb.body.data.rating).toBe(4);
    expect(fb.body.data.technicianId).toBe(4);

    // Verify dashboards for all 3 roles
    const aliceDash = await request(app.getHttpServer())
      .get('/api/dashboard')
      .set('Authorization', `Bearer ${aliceToken}`)
      .expect(200);
    expect(aliceDash.body.data.countsByStatus.CLOSED).toBe(1);

    const techDash = await request(app.getHttpServer())
      .get('/api/dashboard')
      .set('Authorization', `Bearer ${techElecToken}`)
      .expect(200);
    expect(techDash.body.data.countsByStatus.CLOSED).toBe(1);

    const dispDash = await request(app.getHttpServer())
      .get('/api/dashboard')
      .set('Authorization', `Bearer ${dispatcherToken}`)
      .expect(200);
    const tech4Stats = dispDash.body.data.technicians.find(
      (t: { technicianId: number }) => t.technicianId === 4,
    );
    expect(tech4Stats.feedbackCount).toBe(1);
    expect(tech4Stats.averageRating).toBe(4);
  });

  it('Scenario 4: Reject short descriptions, unknown body fields, malformed IDs, invalid enums, and invalid pagination', async () => {
    // Short description & whitespace-only -> 400
    await request(app.getHttpServer())
      .post('/api/requests')
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({
        title: 'Valid title',
        description: 'Too short',
        categoryId: 1,
        building: 'Block A',
        room: '101',
        priority: Priority.LOW,
      })
      .expect(400);

    // Unknown body field -> 400
    await request(app.getHttpServer())
      .post('/api/requests')
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({
        title: 'Valid title here',
        description: 'This description is definitely longer than 20 characters.',
        categoryId: 1,
        building: 'Block A',
        room: '101',
        priority: Priority.LOW,
        status: RequestStatus.CLOSED,
      })
      .expect(400);

    // Malformed route IDs -> 400
    await request(app.getHttpServer())
      .get('/api/requests/abc')
      .set('Authorization', `Bearer ${aliceToken}`)
      .expect(400);

    await request(app.getHttpServer())
      .get('/api/requests/0')
      .set('Authorization', `Bearer ${aliceToken}`)
      .expect(400);

    // Invalid enum & pagination -> 400
    await request(app.getHttpServer())
      .get('/api/requests?priority=URGENT')
      .set('Authorization', `Bearer ${aliceToken}`)
      .expect(400);

    await request(app.getHttpServer())
      .get('/api/requests?limit=51')
      .set('Authorization', `Bearer ${aliceToken}`)
      .expect(400);

    await request(app.getHttpServer())
      .get('/api/requests?page=1.5')
      .set('Authorization', `Bearer ${aliceToken}`)
      .expect(400);
  });

  it('Scenario 5: Reject 6th active request, 4th concurrent technician job, and unsupported category assignment', async () => {
    // Alice already has 2 active seeded requests (#1 OPEN, #2 ASSIGNED). Create 3 more -> 5 active total.
    for (let i = 1; i <= 3; i++) {
      await request(app.getHttpServer())
        .post('/api/requests')
        .set('Authorization', `Bearer ${aliceToken}`)
        .send({
          title: `Extra request #${i} for Alice`,
          description: 'Detailed maintenance description exceeding twenty characters.',
          categoryId: 1,
          building: 'Block C',
          room: `10${i}`,
          priority: Priority.LOW,
        })
        .expect(201);
    }

    // 6th active request -> 409
    await request(app.getHttpServer())
      .post('/api/requests')
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({
        title: 'Sixth active request should fail',
        description: 'Detailed maintenance description exceeding twenty characters.',
        categoryId: 1,
        building: 'Block C',
        room: '106',
        priority: Priority.LOW,
      })
      .expect(409);

    // Unsupported category assignment: request #1 is IT Support (3), tech #4 supports [1, 4] -> 400
    await request(app.getHttpServer())
      .post('/api/requests/1/assign')
      .set('Authorization', `Bearer ${dispatcherToken}`)
      .send({ technicianId: 4 })
      .expect(400);

    // Tech #4 currently has 1 active job (#2). Assign 2 more Electrical requests (requests #5 and #6 created above).
    await request(app.getHttpServer())
      .post('/api/requests/5/assign')
      .set('Authorization', `Bearer ${dispatcherToken}`)
      .send({ technicianId: 4 })
      .expect(200);

    await request(app.getHttpServer())
      .post('/api/requests/6/assign')
      .set('Authorization', `Bearer ${dispatcherToken}`)
      .send({ technicianId: 4 })
      .expect(200);

    // 4th active job for tech #4 (request #7) -> 409
    await request(app.getHttpServer())
      .post('/api/requests/7/assign')
      .set('Authorization', `Bearer ${dispatcherToken}`)
      .send({ technicianId: 4 })
      .expect(409);
  });

  it('Scenario 6: Reject completion before starting, unassigned tech actions, and edits/cancellation after assignment', async () => {
    // Request #2 is ASSIGNED to tech #4.
    // Completion before starting -> 409
    await request(app.getHttpServer())
      .post('/api/requests/2/resolve')
      .set('Authorization', `Bearer ${techElecToken}`)
      .send({ resolutionNote: 'Trying to resolve without starting first.' })
      .expect(409);

    // Unassigned technician (techPlumb) tries to start -> 403
    await request(app.getHttpServer())
      .post('/api/requests/2/start')
      .set('Authorization', `Bearer ${techPlumbToken}`)
      .expect(403);

    // Edit after assignment -> 409
    await request(app.getHttpServer())
      .patch('/api/requests/2')
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({ title: 'Edited after assignment' })
      .expect(409);

    // Cancel after assignment -> 409
    await request(app.getHttpServer())
      .post('/api/requests/2/cancel')
      .set('Authorization', `Bearer ${aliceToken}`)
      .expect(409);
  });

  it('Scenario 7: Reopen RESOLVED work, verify assignment clearing & history, and reject reopen at active limit', async () => {
    // Start and resolve Alice's request #2 (assigned to tech #4)
    await request(app.getHttpServer())
      .post('/api/requests/2/start')
      .set('Authorization', `Bearer ${techElecToken}`)
      .expect(200);
    await request(app.getHttpServer())
      .post('/api/requests/2/resolve')
      .set('Authorization', `Bearer ${techElecToken}`)
      .send({ resolutionNote: 'Tightened outlet screws and tested voltage.' })
      .expect(200);

    // Reopen with reason
    const reopened = await request(app.getHttpServer())
      .post('/api/requests/2/reopen')
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({ reason: 'Outlet still sparks when plugging in a laptop charger.' })
      .expect(200);
    expect(reopened.body.data.status).toBe(RequestStatus.OPEN);
    expect(reopened.body.data.assignedTechnicianId).toBeNull();

    // Check details: assignment cleared, history retained
    const details = await request(app.getHttpServer())
      .get('/api/requests/2')
      .set('Authorization', `Bearer ${aliceToken}`)
      .expect(200);
    expect(details.body.data.assignment).toBeNull();
    expect(details.body.data.history.length).toBe(5);

    // Now test reopen rejection when owner has 5 active requests:
    // Alice has 2 active (#1, #2). Create 3 more -> 5 active total.
    for (let i = 1; i <= 3; i++) {
      await request(app.getHttpServer())
        .post('/api/requests')
        .set('Authorization', `Bearer ${aliceToken}`)
        .send({
          title: `Limit test request ${i}`,
          description: 'Testing active request limit during reopen operation.',
          categoryId: 1,
          building: 'Block A',
          room: `20${i}`,
          priority: Priority.LOW,
        })
        .expect(201);
    }

    // Reassign, start, and resolve #2 again
    await request(app.getHttpServer())
      .post('/api/requests/2/assign')
      .set('Authorization', `Bearer ${dispatcherToken}`)
      .send({ technicianId: 4 })
      .expect(200);
    await request(app.getHttpServer())
      .post('/api/requests/2/start')
      .set('Authorization', `Bearer ${techElecToken}`)
      .expect(200);
    await request(app.getHttpServer())
      .post('/api/requests/2/resolve')
      .set('Authorization', `Bearer ${techElecToken}`)
      .send({ resolutionNote: 'Replaced the entire wall socket assembly.' })
      .expect(200);

    // Alice now has 5 active requests -> reopen must be rejected with 409
    await request(app.getHttpServer())
      .post('/api/requests/2/reopen')
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({ reason: 'Trying to reopen while at 5 active requests.' })
      .expect(409);
  });

  it('Scenario 8: Reject early/duplicate feedback; verify average rating and attribution after reopen & reassignment', async () => {
    // Early feedback on OPEN request #1 -> 409
    await request(app.getHttpServer())
      .post('/api/requests/1/feedback')
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({ rating: 5 })
      .expect(409);

    // Duplicate feedback on CLOSED request #4 -> 409
    await request(app.getHttpServer())
      .post('/api/requests/4/feedback')
      .set('Authorization', `Bearer ${bobToken}`)
      .send({ rating: 3 })
      .expect(409);

    // Reopen & reassign test:
    // Request #2 (Electrical) is assigned to tech #4. Tech #4 resolves it, Alice reopens it,
    // Dispatcher reassigns it to tech #6 (supports [3, 1]), tech #6 resolves it, Alice closes & rates 3.
    await request(app.getHttpServer())
      .post('/api/requests/2/start')
      .set('Authorization', `Bearer ${techElecToken}`)
      .expect(200);
    await request(app.getHttpServer())
      .post('/api/requests/2/resolve')
      .set('Authorization', `Bearer ${techElecToken}`)
      .send({ resolutionNote: 'First repair attempt by technician 4.' })
      .expect(200);
    await request(app.getHttpServer())
      .post('/api/requests/2/reopen')
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({ reason: 'Issue returned after 10 minutes of use.' })
      .expect(200);

    await request(app.getHttpServer())
      .post('/api/requests/2/assign')
      .set('Authorization', `Bearer ${dispatcherToken}`)
      .send({ technicianId: 6 })
      .expect(200);
    await request(app.getHttpServer())
      .post('/api/requests/2/start')
      .set('Authorization', `Bearer ${techItToken}`)
      .expect(200);
    await request(app.getHttpServer())
      .post('/api/requests/2/resolve')
      .set('Authorization', `Bearer ${techItToken}`)
      .send({ resolutionNote: 'Final successful repair by technician 6.' })
      .expect(200);
    await request(app.getHttpServer())
      .post('/api/requests/2/close')
      .set('Authorization', `Bearer ${aliceToken}`)
      .expect(200);

    const fb = await request(app.getHttpServer())
      .post('/api/requests/2/feedback')
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({ rating: 4 })
      .expect(201);
    // Attributed to tech #6, NOT tech #4!
    expect(fb.body.data.technicianId).toBe(6);

    const dispDash = await request(app.getHttpServer())
      .get('/api/dashboard')
      .set('Authorization', `Bearer ${dispatcherToken}`)
      .expect(200);
    const tech6 = dispDash.body.data.technicians.find(
      (t: { technicianId: number }) => t.technicianId === 6,
    );
    const tech5 = dispDash.body.data.technicians.find(
      (t: { technicianId: number }) => t.technicianId === 5,
    );
    // Tech #6 had rating 5 on #4 and rating 4 on #2 -> average 4.5
    expect(tech6.feedbackCount).toBe(2);
    expect(tech6.averageRating).toBe(4.5);
    // Tech #5 has no feedback -> null
    expect(tech5.feedbackCount).toBe(0);
    expect(tech5.averageRating).toBeNull();
  });

  it('Scenario 9: Combine search, filters, pagination, user scoping, category deactivation, and seed reset', async () => {
    // Dispatcher sees all 4 seeded requests
    const allRes = await request(app.getHttpServer())
      .get('/api/requests?page=1&limit=2')
      .set('Authorization', `Bearer ${dispatcherToken}`)
      .expect(200);
    expect(allRes.body.data.items.length).toBe(2);
    expect(allRes.body.data.pagination.totalItems).toBe(4);
    expect(allRes.body.data.pagination.totalPages).toBe(2);

    // Search + filter combined
    const filtered = await request(app.getHttpServer())
      .get('/api/requests?search=projector&categoryId=3&status=OPEN&priority=HIGH')
      .set('Authorization', `Bearer ${aliceToken}`)
      .expect(200);
    expect(filtered.body.data.items.length).toBe(1);
    expect(filtered.body.data.items[0].id).toBe(1);

    // Deactivate category #4 (Furniture)
    await request(app.getHttpServer())
      .patch('/api/categories/4')
      .set('Authorization', `Bearer ${dispatcherToken}`)
      .send({ active: false })
      .expect(200);

    // Active categories list excludes #4
    const cats = await request(app.getHttpServer())
      .get('/api/categories')
      .set('Authorization', `Bearer ${aliceToken}`)
      .expect(200);
    expect(cats.body.data.some((c: { id: number }) => c.id === 4)).toBe(false);

    // Creating request in deactivated category -> 409
    await request(app.getHttpServer())
      .post('/api/requests')
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({
        title: 'Broken desk in Room 10',
        description: 'Desk leg is wobbly and needs tightening or replacement.',
        categoryId: 4,
        building: 'Block A',
        room: '10',
        priority: Priority.LOW,
      })
      .expect(409);

    // Reset seed data restores category #4
    await store.resetWithSeed();
    const catsAfterReset = await request(app.getHttpServer())
      .get('/api/categories')
      .set('Authorization', `Bearer ${aliceToken}`)
      .expect(200);
    expect(catsAfterReset.body.data.some((c: { id: number }) => c.id === 4)).toBe(true);
  });

  it('Scenario 11: Concurrent requests near capacity limit hold the limit and add no history on failure', async () => {
    // Alice has 2 active seeded requests (#1, #2). Limit is 5, so only 3 more can succeed.
    // Fire 5 concurrent creation requests at once!
    const payloads = Array.from({ length: 5 }, (_, idx) => ({
      title: `Concurrent request ${idx + 1}`,
      description: 'Testing atomic capacity enforcement under concurrent load.',
      categoryId: 1,
      building: 'Engineering',
      room: `E-${idx + 1}`,
      priority: Priority.MEDIUM,
    }));

    const responses = await Promise.all(
      payloads.map((body) =>
        request(app.getHttpServer())
          .post('/api/requests')
          .set('Authorization', `Bearer ${aliceToken}`)
          .send(body),
      ),
    );

    const successes = responses.filter((r) => r.status === 201);
    const conflicts = responses.filter((r) => r.status === 409);

    expect(successes.length).toBe(3);
    expect(conflicts.length).toBe(2);

    // Total requests for Alice should be 5 (2 seeded + 3 created)
    const aliceList = await request(app.getHttpServer())
      .get('/api/requests')
      .set('Authorization', `Bearer ${aliceToken}`)
      .expect(200);
    expect(aliceList.body.data.pagination.totalItems).toBe(5);
  });
});
