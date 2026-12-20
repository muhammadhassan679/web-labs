import { Priority } from '../common/enums/priority.enum';
import { RequestStatus } from '../common/enums/request-status.enum';
import { Role } from '../common/enums/role.enum';

/**
 * Custom injection token for the FixFlow storage provider.
 * Services inject this token instead of a concrete class so the storage
 * implementation can be swapped (e.g., in-memory vs. fake/database) without
 * modifying business-service code.
 */
export const FIXFLOW_STORE = Symbol('FIXFLOW_STORE');

export interface UserRecord {
  id: number;
  fullName: string;
  email: string;
  passwordHash: string;
  role: Role;
  supportedCategoryIds: number[];
  createdAt: string;
}

export interface CategoryRecord {
  id: number;
  name: string;
  description: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ServiceRequestRecord {
  id: number;
  title: string;
  description: string;
  categoryId: number;
  building: string;
  room: string;
  priority: Priority;
  status: RequestStatus;
  requesterId: number;
  assignedTechnicianId: number | null;
  resolvedByTechnicianId: number | null;
  resolutionNote: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AssignmentRecord {
  id: number;
  requestId: number;
  technicianId: number;
  assignedById: number;
  assignedAt: string;
}

export interface StatusHistoryRecord {
  id: number;
  requestId: number;
  oldStatus: RequestStatus | null;
  newStatus: RequestStatus;
  actorId: number;
  timestamp: string;
  note: string | null;
}

export interface FeedbackRecord {
  id: number;
  requestId: number;
  requesterId: number;
  technicianId: number;
  rating: number;
  comment: string | null;
  createdAt: string;
}

export interface FixFlowStore {
  /**
   * Executes a check-and-update operation atomically in the single-process
   * server so concurrent requests cannot bypass capacity or status limits.
   */
  runExclusive<T>(work: () => Promise<T> | T): Promise<T>;

  // Users
  findUserById(id: number): Promise<UserRecord | null>;
  findUserByEmail(normalizedEmail: string): Promise<UserRecord | null>;
  listUsers(): Promise<UserRecord[]>;
  createUser(
    data: Omit<UserRecord, 'id' | 'createdAt'>,
  ): Promise<UserRecord>;

  // Categories
  listCategories(onlyActive?: boolean): Promise<CategoryRecord[]>;
  findCategoryById(id: number): Promise<CategoryRecord | null>;
  findCategoryByName(name: string): Promise<CategoryRecord | null>;
  createCategory(
    data: Omit<CategoryRecord, 'id' | 'createdAt' | 'updatedAt'>,
  ): Promise<CategoryRecord>;
  updateCategory(
    id: number,
    patch: Partial<Pick<CategoryRecord, 'name' | 'description' | 'active'>>,
  ): Promise<CategoryRecord | null>;

  // Service Requests
  listRequests(): Promise<ServiceRequestRecord[]>;
  findRequestById(id: number): Promise<ServiceRequestRecord | null>;
  createRequest(
    data: Omit<ServiceRequestRecord, 'id' | 'createdAt' | 'updatedAt'>,
  ): Promise<ServiceRequestRecord>;
  updateRequest(
    id: number,
    patch: Partial<
      Omit<ServiceRequestRecord, 'id' | 'requesterId' | 'createdAt'>
    >,
  ): Promise<ServiceRequestRecord | null>;

  // Assignments
  findAssignmentByRequestId(requestId: number): Promise<AssignmentRecord | null>;
  upsertAssignment(
    data: Omit<AssignmentRecord, 'id' | 'assignedAt'>,
  ): Promise<AssignmentRecord>;
  clearAssignment(requestId: number): Promise<void>;

  // Status History
  listHistoryByRequestId(requestId: number): Promise<StatusHistoryRecord[]>;
  addHistory(
    data: Omit<StatusHistoryRecord, 'id' | 'timestamp'>,
  ): Promise<StatusHistoryRecord>;

  // Feedback
  findFeedbackByRequestId(requestId: number): Promise<FeedbackRecord | null>;
  listFeedbacks(): Promise<FeedbackRecord[]>;
  createFeedback(
    data: Omit<FeedbackRecord, 'id' | 'createdAt'>,
  ): Promise<FeedbackRecord>;

  // Seed reset
  resetWithSeed(): Promise<void>;
}
