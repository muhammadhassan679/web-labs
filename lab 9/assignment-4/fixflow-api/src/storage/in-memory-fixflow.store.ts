import { Injectable, OnModuleInit } from '@nestjs/common';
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

/**
 * In-memory implementation of FixFlowStore.
 * Uses a promise-chain mutex (runExclusive) so check-and-update operations
 * are indivisible in a single-process Node.js server.
 */
@Injectable()
export class InMemoryFixFlowStore implements FixFlowStore, OnModuleInit {
  private users = new Map<number, UserRecord>();
  private categories = new Map<number, CategoryRecord>();
  private requests = new Map<number, ServiceRequestRecord>();
  private assignments = new Map<number, AssignmentRecord>();
  private histories: StatusHistoryRecord[] = [];
  private feedbacks = new Map<number, FeedbackRecord>();

  private nextUserId = 1;
  private nextCategoryId = 1;
  private nextRequestId = 1;
  private nextAssignmentId = 1;
  private nextHistoryId = 1;
  private nextFeedbackId = 1;

  // Simple promise queue used as an async mutex for indivisible operations
  private mutexChain: Promise<void> = Promise.resolve();

  async onModuleInit(): Promise<void> {
    await this.resetWithSeed();
  }

  async runExclusive<T>(work: () => Promise<T> | T): Promise<T> {
    let release!: () => void;
    const previous = this.mutexChain;
    this.mutexChain = new Promise<void>((resolve) => {
      release = resolve;
    });

    await previous;
    try {
      return await work();
    } finally {
      release();
    }
  }

  async resetWithSeed(): Promise<void> {
    const seed = buildSeedData();

    this.users = new Map(seed.users.map((u) => [u.id, { ...u }]));
    this.categories = new Map(seed.categories.map((c) => [c.id, { ...c }]));
    this.requests = new Map(seed.requests.map((r) => [r.id, { ...r }]));
    this.assignments = new Map(
      seed.assignments.map((a) => [a.requestId, { ...a }]),
    );
    this.histories = seed.histories.map((h) => ({ ...h }));
    this.feedbacks = new Map(
      seed.feedbacks.map((f) => [f.requestId, { ...f }]),
    );

    this.nextUserId = Math.max(0, ...seed.users.map((u) => u.id)) + 1;
    this.nextCategoryId = Math.max(0, ...seed.categories.map((c) => c.id)) + 1;
    this.nextRequestId = Math.max(0, ...seed.requests.map((r) => r.id)) + 1;
    this.nextAssignmentId =
      Math.max(0, ...seed.assignments.map((a) => a.id)) + 1;
    this.nextHistoryId = Math.max(0, ...seed.histories.map((h) => h.id)) + 1;
    this.nextFeedbackId = Math.max(0, ...seed.feedbacks.map((f) => f.id)) + 1;
  }

  // --- Users ---

  async findUserById(id: number): Promise<UserRecord | null> {
    const user = this.users.get(id);
    return user ? { ...user, supportedCategoryIds: [...user.supportedCategoryIds] } : null;
  }

  async findUserByEmail(normalizedEmail: string): Promise<UserRecord | null> {
    for (const user of this.users.values()) {
      if (user.email === normalizedEmail) {
        return { ...user, supportedCategoryIds: [...user.supportedCategoryIds] };
      }
    }
    return null;
  }

  async listUsers(): Promise<UserRecord[]> {
    return Array.from(this.users.values()).map((u) => ({
      ...u,
      supportedCategoryIds: [...u.supportedCategoryIds],
    }));
  }

  async createUser(
    data: Omit<UserRecord, 'id' | 'createdAt'>,
  ): Promise<UserRecord> {
    const user: UserRecord = {
      ...data,
      supportedCategoryIds: [...data.supportedCategoryIds],
      id: this.nextUserId++,
      createdAt: new Date().toISOString(),
    };
    this.users.set(user.id, user);
    return { ...user, supportedCategoryIds: [...user.supportedCategoryIds] };
  }

  // --- Categories ---

  async listCategories(onlyActive = false): Promise<CategoryRecord[]> {
    const all = Array.from(this.categories.values());
    const filtered = onlyActive ? all.filter((c) => c.active) : all;
    return filtered.map((c) => ({ ...c }));
  }

  async findCategoryById(id: number): Promise<CategoryRecord | null> {
    const cat = this.categories.get(id);
    return cat ? { ...cat } : null;
  }

  async findCategoryByName(name: string): Promise<CategoryRecord | null> {
    const normalized = name.trim().toLowerCase();
    for (const cat of this.categories.values()) {
      if (cat.name.trim().toLowerCase() === normalized) {
        return { ...cat };
      }
    }
    return null;
  }

  async createCategory(
    data: Omit<CategoryRecord, 'id' | 'createdAt' | 'updatedAt'>,
  ): Promise<CategoryRecord> {
    const now = new Date().toISOString();
    const category: CategoryRecord = {
      ...data,
      id: this.nextCategoryId++,
      createdAt: now,
      updatedAt: now,
    };
    this.categories.set(category.id, category);
    return { ...category };
  }

  async updateCategory(
    id: number,
    patch: Partial<Pick<CategoryRecord, 'name' | 'description' | 'active'>>,
  ): Promise<CategoryRecord | null> {
    const existing = this.categories.get(id);
    if (!existing) {
      return null;
    }
    const updated: CategoryRecord = {
      ...existing,
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    this.categories.set(id, updated);
    return { ...updated };
  }

  // --- Service Requests ---

  async listRequests(): Promise<ServiceRequestRecord[]> {
    return Array.from(this.requests.values()).map((r) => ({ ...r }));
  }

  async findRequestById(id: number): Promise<ServiceRequestRecord | null> {
    const req = this.requests.get(id);
    return req ? { ...req } : null;
  }

  async createRequest(
    data: Omit<ServiceRequestRecord, 'id' | 'createdAt' | 'updatedAt'>,
  ): Promise<ServiceRequestRecord> {
    const now = new Date().toISOString();
    const record: ServiceRequestRecord = {
      ...data,
      id: this.nextRequestId++,
      createdAt: now,
      updatedAt: now,
    };
    this.requests.set(record.id, record);
    return { ...record };
  }

  async updateRequest(
    id: number,
    patch: Partial<
      Omit<ServiceRequestRecord, 'id' | 'requesterId' | 'createdAt'>
    >,
  ): Promise<ServiceRequestRecord | null> {
    const existing = this.requests.get(id);
    if (!existing) {
      return null;
    }
    const updated: ServiceRequestRecord = {
      ...existing,
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    this.requests.set(id, updated);
    return { ...updated };
  }

  // --- Assignments ---

  async findAssignmentByRequestId(
    requestId: number,
  ): Promise<AssignmentRecord | null> {
    const assignment = this.assignments.get(requestId);
    return assignment ? { ...assignment } : null;
  }

  async upsertAssignment(
    data: Omit<AssignmentRecord, 'id' | 'assignedAt'>,
  ): Promise<AssignmentRecord> {
    const record: AssignmentRecord = {
      ...data,
      id: this.nextAssignmentId++,
      assignedAt: new Date().toISOString(),
    };
    this.assignments.set(data.requestId, record);
    return { ...record };
  }

  async clearAssignment(requestId: number): Promise<void> {
    this.assignments.delete(requestId);
  }

  // --- Status History ---

  async listHistoryByRequestId(
    requestId: number,
  ): Promise<StatusHistoryRecord[]> {
    return this.histories
      .filter((h) => h.requestId === requestId)
      .map((h) => ({ ...h }));
  }

  async addHistory(
    data: Omit<StatusHistoryRecord, 'id' | 'timestamp'>,
  ): Promise<StatusHistoryRecord> {
    const record: StatusHistoryRecord = {
      ...data,
      id: this.nextHistoryId++,
      timestamp: new Date().toISOString(),
    };
    this.histories.push(record);
    return { ...record };
  }

  // --- Feedback ---

  async findFeedbackByRequestId(
    requestId: number,
  ): Promise<FeedbackRecord | null> {
    const fb = this.feedbacks.get(requestId);
    return fb ? { ...fb } : null;
  }

  async listFeedbacks(): Promise<FeedbackRecord[]> {
    return Array.from(this.feedbacks.values()).map((f) => ({ ...f }));
  }

  async createFeedback(
    data: Omit<FeedbackRecord, 'id' | 'createdAt'>,
  ): Promise<FeedbackRecord> {
    const record: FeedbackRecord = {
      ...data,
      id: this.nextFeedbackId++,
      createdAt: new Date().toISOString(),
    };
    this.feedbacks.set(data.requestId, record);
    return { ...record };
  }
}
