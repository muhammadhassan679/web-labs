import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { AsyncLocalStorage } from 'async_hooks';
import { Pool, PoolClient, QueryResultRow } from 'pg';
import { Priority } from '../common/enums/priority.enum';
import { RequestStatus } from '../common/enums/request-status.enum';
import { Role } from '../common/enums/role.enum';
import {
  AssignmentRecord,
  CategoryRecord,
  FeedbackRecord,
  FixFlowStore,
  ServiceRequestRecord,
  StatusHistoryRecord,
  UserRecord,
} from './fixflow-store.interface';
import { buildSeedData } from './seed-data';

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL,
  supported_category_ids INTEGER[] NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS categories (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS service_requests (
  id SERIAL PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  category_id INTEGER NOT NULL REFERENCES categories(id),
  building TEXT NOT NULL,
  room TEXT NOT NULL,
  priority TEXT NOT NULL,
  status TEXT NOT NULL,
  requester_id INTEGER NOT NULL REFERENCES users(id),
  assigned_technician_id INTEGER REFERENCES users(id),
  resolved_by_technician_id INTEGER REFERENCES users(id),
  resolution_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS assignments (
  id SERIAL PRIMARY KEY,
  request_id INTEGER NOT NULL UNIQUE REFERENCES service_requests(id) ON DELETE CASCADE,
  technician_id INTEGER NOT NULL REFERENCES users(id),
  assigned_by_id INTEGER NOT NULL REFERENCES users(id),
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS status_history (
  id SERIAL PRIMARY KEY,
  request_id INTEGER NOT NULL REFERENCES service_requests(id) ON DELETE CASCADE,
  old_status TEXT,
  new_status TEXT NOT NULL,
  actor_id INTEGER NOT NULL REFERENCES users(id),
  timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  note TEXT
);

CREATE TABLE IF NOT EXISTS feedbacks (
  id SERIAL PRIMARY KEY,
  request_id INTEGER NOT NULL UNIQUE REFERENCES service_requests(id) ON DELETE CASCADE,
  requester_id INTEGER NOT NULL REFERENCES users(id),
  technician_id INTEGER NOT NULL REFERENCES users(id),
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
`;

@Injectable()
export class PostgresFixFlowStore
  implements FixFlowStore, OnModuleInit, OnModuleDestroy
{
  private readonly pool: Pool;
  private readonly txStorage = new AsyncLocalStorage<PoolClient>();

  constructor() {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
      throw new Error(
        'DATABASE_URL environment variable is required for PostgresFixFlowStore',
      );
    }

    const useSsl =
      process.env.DATABASE_SSL === 'true' ||
      connectionString.includes('supabase.co') ||
      connectionString.includes('supabase.com');

    this.pool = new Pool({
      connectionString,
      ssl: useSsl ? { rejectUnauthorized: false } : undefined,
    });
  }

  async onModuleInit(): Promise<void> {
    await this.pool.query(SCHEMA_SQL);
    const { rows } = await this.pool.query<{ count: string }>(
      'SELECT COUNT(*)::text AS count FROM users',
    );
    if (Number(rows[0]?.count ?? 0) === 0) {
      await this.resetWithSeed();
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.pool.end();
  }

  private get runner(): Pool | PoolClient {
    return this.txStorage.getStore() ?? this.pool;
  }

  async runExclusive<T>(work: () => Promise<T> | T): Promise<T> {
    if (this.txStorage.getStore()) {
      return work();
    }
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('SELECT pg_advisory_xact_lock(1)');
      const result = await this.txStorage.run(client, () => work());
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  // ---------------- Users ----------------

  async findUserById(id: number): Promise<UserRecord | null> {
    const { rows } = await this.runner.query(
      'SELECT * FROM users WHERE id = $1',
      [id],
    );
    return rows[0] ? this.mapUser(rows[0]) : null;
  }

  async findUserByEmail(normalizedEmail: string): Promise<UserRecord | null> {
    const { rows } = await this.runner.query(
      'SELECT * FROM users WHERE LOWER(email) = LOWER($1)',
      [normalizedEmail],
    );
    return rows[0] ? this.mapUser(rows[0]) : null;
  }

  async listUsers(): Promise<UserRecord[]> {
    const { rows } = await this.runner.query(
      'SELECT * FROM users ORDER BY id ASC',
    );
    return rows.map((row) => this.mapUser(row));
  }

  async createUser(
    data: Omit<UserRecord, 'id' | 'createdAt'>,
  ): Promise<UserRecord> {
    const { rows } = await this.runner.query(
      `INSERT INTO users (full_name, email, password_hash, role, supported_category_ids)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [
        data.fullName,
        data.email,
        data.passwordHash,
        data.role,
        data.supportedCategoryIds ?? [],
      ],
    );
    return this.mapUser(rows[0]);
  }

  // ---------------- Categories ----------------

  async listCategories(onlyActive = false): Promise<CategoryRecord[]> {
    const sql = onlyActive
      ? 'SELECT * FROM categories WHERE active = TRUE ORDER BY id ASC'
      : 'SELECT * FROM categories ORDER BY id ASC';
    const { rows } = await this.runner.query(sql);
    return rows.map((row) => this.mapCategory(row));
  }

  async findCategoryById(id: number): Promise<CategoryRecord | null> {
    const { rows } = await this.runner.query(
      'SELECT * FROM categories WHERE id = $1',
      [id],
    );
    return rows[0] ? this.mapCategory(rows[0]) : null;
  }

  async findCategoryByName(name: string): Promise<CategoryRecord | null> {
    const { rows } = await this.runner.query(
      'SELECT * FROM categories WHERE LOWER(name) = LOWER($1)',
      [name.trim()],
    );
    return rows[0] ? this.mapCategory(rows[0]) : null;
  }

  async createCategory(
    data: Omit<CategoryRecord, 'id' | 'createdAt' | 'updatedAt'>,
  ): Promise<CategoryRecord> {
    const { rows } = await this.runner.query(
      `INSERT INTO categories (name, description, active)
       VALUES ($1, $2, $3)
       RETURNING *`,
      [data.name, data.description, data.active],
    );
    return this.mapCategory(rows[0]);
  }

  async updateCategory(
    id: number,
    patch: Partial<Pick<CategoryRecord, 'name' | 'description' | 'active'>>,
  ): Promise<CategoryRecord | null> {
    const existing = await this.findCategoryById(id);
    if (!existing) return null;

    const { rows } = await this.runner.query(
      `UPDATE categories
       SET name = $2,
           description = $3,
           active = $4,
           updated_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [
        id,
        patch.name ?? existing.name,
        patch.description ?? existing.description,
        patch.active ?? existing.active,
      ],
    );
    return rows[0] ? this.mapCategory(rows[0]) : null;
  }

  // ---------------- Service Requests ----------------

  async listRequests(): Promise<ServiceRequestRecord[]> {
    const { rows } = await this.runner.query(
      'SELECT * FROM service_requests ORDER BY id ASC',
    );
    return rows.map((row) => this.mapRequest(row));
  }

  async findRequestById(id: number): Promise<ServiceRequestRecord | null> {
    const { rows } = await this.runner.query(
      'SELECT * FROM service_requests WHERE id = $1',
      [id],
    );
    return rows[0] ? this.mapRequest(rows[0]) : null;
  }

  async createRequest(
    data: Omit<ServiceRequestRecord, 'id' | 'createdAt' | 'updatedAt'>,
  ): Promise<ServiceRequestRecord> {
    const { rows } = await this.runner.query(
      `INSERT INTO service_requests (
         title, description, category_id, building, room, priority, status,
         requester_id, assigned_technician_id, resolved_by_technician_id, resolution_note
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
       RETURNING *`,
      [
        data.title,
        data.description,
        data.categoryId,
        data.building,
        data.room,
        data.priority,
        data.status,
        data.requesterId,
        data.assignedTechnicianId,
        data.resolvedByTechnicianId,
        data.resolutionNote,
      ],
    );
    return this.mapRequest(rows[0]);
  }

  async updateRequest(
    id: number,
    patch: Partial<
      Omit<ServiceRequestRecord, 'id' | 'requesterId' | 'createdAt'>
    >,
  ): Promise<ServiceRequestRecord | null> {
    const existing = await this.findRequestById(id);
    if (!existing) return null;

    const { rows } = await this.runner.query(
      `UPDATE service_requests
       SET title = $2,
           description = $3,
           category_id = $4,
           building = $5,
           room = $6,
           priority = $7,
           status = $8,
           assigned_technician_id = $9,
           resolved_by_technician_id = $10,
           resolution_note = $11,
           updated_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [
        id,
        patch.title ?? existing.title,
        patch.description ?? existing.description,
        patch.categoryId ?? existing.categoryId,
        patch.building ?? existing.building,
        patch.room ?? existing.room,
        patch.priority ?? existing.priority,
        patch.status ?? existing.status,
        patch.assignedTechnicianId !== undefined
          ? patch.assignedTechnicianId
          : existing.assignedTechnicianId,
        patch.resolvedByTechnicianId !== undefined
          ? patch.resolvedByTechnicianId
          : existing.resolvedByTechnicianId,
        patch.resolutionNote !== undefined
          ? patch.resolutionNote
          : existing.resolutionNote,
      ],
    );
    return rows[0] ? this.mapRequest(rows[0]) : null;
  }

  // ---------------- Assignments ----------------

  async findAssignmentByRequestId(
    requestId: number,
  ): Promise<AssignmentRecord | null> {
    const { rows } = await this.runner.query(
      'SELECT * FROM assignments WHERE request_id = $1',
      [requestId],
    );
    return rows[0] ? this.mapAssignment(rows[0]) : null;
  }

  async upsertAssignment(
    data: Omit<AssignmentRecord, 'id' | 'assignedAt'>,
  ): Promise<AssignmentRecord> {
    const { rows } = await this.runner.query(
      `INSERT INTO assignments (request_id, technician_id, assigned_by_id, assigned_at)
       VALUES ($1, $2, $3, NOW())
       ON CONFLICT (request_id) DO UPDATE
       SET technician_id = EXCLUDED.technician_id,
           assigned_by_id = EXCLUDED.assigned_by_id,
           assigned_at = NOW()
       RETURNING *`,
      [data.requestId, data.technicianId, data.assignedById],
    );
    return this.mapAssignment(rows[0]);
  }

  async clearAssignment(requestId: number): Promise<void> {
    await this.runner.query('DELETE FROM assignments WHERE request_id = $1', [
      requestId,
    ]);
  }

  // ---------------- Status History ----------------

  async listHistoryByRequestId(
    requestId: number,
  ): Promise<StatusHistoryRecord[]> {
    const { rows } = await this.runner.query(
      'SELECT * FROM status_history WHERE request_id = $1 ORDER BY timestamp ASC, id ASC',
      [requestId],
    );
    return rows.map((row) => this.mapHistory(row));
  }

  async addHistory(
    data: Omit<StatusHistoryRecord, 'id' | 'timestamp'>,
  ): Promise<StatusHistoryRecord> {
    const { rows } = await this.runner.query(
      `INSERT INTO status_history (request_id, old_status, new_status, actor_id, note)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [data.requestId, data.oldStatus, data.newStatus, data.actorId, data.note],
    );
    return this.mapHistory(rows[0]);
  }

  // ---------------- Feedback ----------------

  async findFeedbackByRequestId(
    requestId: number,
  ): Promise<FeedbackRecord | null> {
    const { rows } = await this.runner.query(
      'SELECT * FROM feedbacks WHERE request_id = $1',
      [requestId],
    );
    return rows[0] ? this.mapFeedback(rows[0]) : null;
  }

  async listFeedbacks(): Promise<FeedbackRecord[]> {
    const { rows } = await this.runner.query(
      'SELECT * FROM feedbacks ORDER BY id ASC',
    );
    return rows.map((row) => this.mapFeedback(row));
  }

  async createFeedback(
    data: Omit<FeedbackRecord, 'id' | 'createdAt'>,
  ): Promise<FeedbackRecord> {
    const { rows } = await this.runner.query(
      `INSERT INTO feedbacks (request_id, requester_id, technician_id, rating, comment)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [
        data.requestId,
        data.requesterId,
        data.technicianId,
        data.rating,
        data.comment,
      ],
    );
    return this.mapFeedback(rows[0]);
  }

  // ---------------- Seed Reset ----------------

  async resetWithSeed(): Promise<void> {
    const seed = buildSeedData();
    await this.runExclusive(async () => {
      await this.runner.query(
        'TRUNCATE TABLE feedbacks, status_history, assignments, service_requests, categories, users RESTART IDENTITY CASCADE',
      );

      for (const user of seed.users) {
        await this.runner.query(
          `INSERT INTO users (id, full_name, email, password_hash, role, supported_category_ids, created_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [
            user.id,
            user.fullName,
            user.email,
            user.passwordHash,
            user.role,
            user.supportedCategoryIds,
            user.createdAt,
          ],
        );
      }

      for (const cat of seed.categories) {
        await this.runner.query(
          `INSERT INTO categories (id, name, description, active, created_at, updated_at)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [
            cat.id,
            cat.name,
            cat.description,
            cat.active,
            cat.createdAt,
            cat.updatedAt,
          ],
        );
      }

      for (const req of seed.requests) {
        await this.runner.query(
          `INSERT INTO service_requests (
             id, title, description, category_id, building, room, priority, status,
             requester_id, assigned_technician_id, resolved_by_technician_id, resolution_note,
             created_at, updated_at
           )
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)`,
          [
            req.id,
            req.title,
            req.description,
            req.categoryId,
            req.building,
            req.room,
            req.priority,
            req.status,
            req.requesterId,
            req.assignedTechnicianId,
            req.resolvedByTechnicianId,
            req.resolutionNote,
            req.createdAt,
            req.updatedAt,
          ],
        );
      }

      for (const assignment of seed.assignments) {
        await this.runner.query(
          `INSERT INTO assignments (id, request_id, technician_id, assigned_by_id, assigned_at)
           VALUES ($1, $2, $3, $4, $5)`,
          [
            assignment.id,
            assignment.requestId,
            assignment.technicianId,
            assignment.assignedById,
            assignment.assignedAt,
          ],
        );
      }

      for (const hist of seed.histories) {
        await this.runner.query(
          `INSERT INTO status_history (id, request_id, old_status, new_status, actor_id, timestamp, note)
           VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [
            hist.id,
            hist.requestId,
            hist.oldStatus,
            hist.newStatus,
            hist.actorId,
            hist.timestamp,
            hist.note,
          ],
        );
      }

      for (const fb of seed.feedbacks) {
        await this.runner.query(
          `INSERT INTO feedbacks (id, request_id, requester_id, technician_id, rating, comment, created_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [
            fb.id,
            fb.requestId,
            fb.requesterId,
            fb.technicianId,
            fb.rating,
            fb.comment,
            fb.createdAt,
          ],
        );
      }

      await this.runner.query(
        `SELECT setval(pg_get_serial_sequence('users', 'id'), COALESCE((SELECT MAX(id) FROM users), 1), true)`,
      );
      await this.runner.query(
        `SELECT setval(pg_get_serial_sequence('categories', 'id'), COALESCE((SELECT MAX(id) FROM categories), 1), true)`,
      );
      await this.runner.query(
        `SELECT setval(pg_get_serial_sequence('service_requests', 'id'), COALESCE((SELECT MAX(id) FROM service_requests), 1), true)`,
      );
      await this.runner.query(
        `SELECT setval(pg_get_serial_sequence('assignments', 'id'), COALESCE((SELECT MAX(id) FROM assignments), 1), true)`,
      );
      await this.runner.query(
        `SELECT setval(pg_get_serial_sequence('status_history', 'id'), COALESCE((SELECT MAX(id) FROM status_history), 1), true)`,
      );
      await this.runner.query(
        `SELECT setval(pg_get_serial_sequence('feedbacks', 'id'), COALESCE((SELECT MAX(id) FROM feedbacks), 1), true)`,
      );
    });
  }

  // ---------------- Row Mappers ----------------

  private mapUser(row: QueryResultRow): UserRecord {
    return {
      id: Number(row.id),
      fullName: row.full_name,
      email: row.email,
      passwordHash: row.password_hash,
      role: row.role as Role,
      supportedCategoryIds: (row.supported_category_ids ?? []).map(Number),
      createdAt: new Date(row.created_at).toISOString(),
    };
  }

  private mapCategory(row: QueryResultRow): CategoryRecord {
    return {
      id: Number(row.id),
      name: row.name,
      description: row.description,
      active: Boolean(row.active),
      createdAt: new Date(row.created_at).toISOString(),
      updatedAt: new Date(row.updated_at).toISOString(),
    };
  }

  private mapRequest(row: QueryResultRow): ServiceRequestRecord {
    return {
      id: Number(row.id),
      title: row.title,
      description: row.description,
      categoryId: Number(row.category_id),
      building: row.building,
      room: row.room,
      priority: row.priority as Priority,
      status: row.status as RequestStatus,
      requesterId: Number(row.requester_id),
      assignedTechnicianId:
        row.assigned_technician_id !== null
          ? Number(row.assigned_technician_id)
          : null,
      resolvedByTechnicianId:
        row.resolved_by_technician_id !== null
          ? Number(row.resolved_by_technician_id)
          : null,
      resolutionNote: row.resolution_note ?? null,
      createdAt: new Date(row.created_at).toISOString(),
      updatedAt: new Date(row.updated_at).toISOString(),
    };
  }

  private mapAssignment(row: QueryResultRow): AssignmentRecord {
    return {
      id: Number(row.id),
      requestId: Number(row.request_id),
      technicianId: Number(row.technician_id),
      assignedById: Number(row.assigned_by_id),
      assignedAt: new Date(row.assigned_at).toISOString(),
    };
  }

  private mapHistory(row: QueryResultRow): StatusHistoryRecord {
    return {
      id: Number(row.id),
      requestId: Number(row.request_id),
      oldStatus: (row.old_status as RequestStatus) ?? null,
      newStatus: row.new_status as RequestStatus,
      actorId: Number(row.actor_id),
      timestamp: new Date(row.timestamp).toISOString(),
      note: row.note ?? null,
    };
  }

  private mapFeedback(row: QueryResultRow): FeedbackRecord {
    return {
      id: Number(row.id),
      requestId: Number(row.request_id),
      requesterId: Number(row.requester_id),
      technicianId: Number(row.technician_id),
      rating: Number(row.rating),
      comment: row.comment ?? null,
      createdAt: new Date(row.created_at).toISOString(),
    };
  }
}
