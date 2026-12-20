import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { RequestStatus } from '../common/enums/request-status.enum';
import { Role } from '../common/enums/role.enum';
import { AuthenticatedUser } from '../common/types/authenticated-user.type';
import {
  FIXFLOW_STORE,
  FixFlowStore,
  ServiceRequestRecord,
} from '../storage/fixflow-store.interface';
import { AssignRequestDto } from './dto/assign-request.dto';
import { CreateFeedbackDto } from './dto/create-feedback.dto';
import { CreateRequestDto } from './dto/create-request.dto';
import { ListRequestsQueryDto } from './dto/list-requests-query.dto';
import { ReopenRequestDto } from './dto/reopen-request.dto';
import { ResolveRequestDto } from './dto/resolve-request.dto';
import { UpdateRequestDto } from './dto/update-request.dto';

export const MAX_ACTIVE_REQUESTS_PER_REQUESTER = 5;
export const MAX_ACTIVE_JOBS_PER_TECHNICIAN = 3;

@Injectable()
export class RequestsService {
  constructor(
    @Inject(FIXFLOW_STORE) private readonly store: FixFlowStore,
  ) {}

  private isActiveRequestStatus(status: RequestStatus): boolean {
    return (
      status !== RequestStatus.CLOSED && status !== RequestStatus.CANCELLED
    );
  }

  private isTechnicianActiveStatus(status: RequestStatus): boolean {
    return (
      status === RequestStatus.ASSIGNED || status === RequestStatus.IN_PROGRESS
    );
  }

  private ensureCanViewRequest(
    user: AuthenticatedUser,
    request: ServiceRequestRecord,
  ): void {
    if (user.role === Role.DISPATCHER) {
      return;
    }
    if (user.role === Role.REQUESTER && request.requesterId === user.sub) {
      return;
    }
    if (
      user.role === Role.TECHNICIAN &&
      request.assignedTechnicianId === user.sub
    ) {
      return;
    }
    throw new ForbiddenException('You do not have access to this request');
  }

  private ensureRequesterOwnsRequest(
    user: AuthenticatedUser,
    request: ServiceRequestRecord,
  ): void {
    if (request.requesterId !== user.sub) {
      throw new ForbiddenException('You can only modify your own requests');
    }
  }

  private ensureAssignedTechnician(
    user: AuthenticatedUser,
    request: ServiceRequestRecord,
  ): void {
    if (request.assignedTechnicianId !== user.sub) {
      throw new ForbiddenException(
        'Only the assigned technician can perform this action',
      );
    }
  }

  private async ensureActiveCategory(categoryId: number): Promise<void> {
    const category = await this.store.findCategoryById(categoryId);
    if (!category) {
      throw new NotFoundException(`Category #${categoryId} not found`);
    }
    if (!category.active) {
      throw new ConflictException(
        `Category #${categoryId} is inactive and cannot be used for new requests`,
      );
    }
  }

  async create(user: AuthenticatedUser, dto: CreateRequestDto) {
    return this.store.runExclusive(async () => {
      await this.ensureActiveCategory(dto.categoryId);

      const allRequests = await this.store.listRequests();
      const activeCount = allRequests.filter(
        (r) => r.requesterId === user.sub && this.isActiveRequestStatus(r.status),
      ).length;

      if (activeCount >= MAX_ACTIVE_REQUESTS_PER_REQUESTER) {
        throw new ConflictException(
          `Active request limit reached (maximum ${MAX_ACTIVE_REQUESTS_PER_REQUESTER} active requests per requester)`,
        );
      }

      const created = await this.store.createRequest({
        title: dto.title,
        description: dto.description,
        categoryId: dto.categoryId,
        building: dto.building,
        room: dto.room,
        priority: dto.priority,
        status: RequestStatus.OPEN,
        requesterId: user.sub,
        assignedTechnicianId: null,
        resolvedByTechnicianId: null,
        resolutionNote: null,
      });

      await this.store.addHistory({
        requestId: created.id,
        oldStatus: null,
        newStatus: RequestStatus.OPEN,
        actorId: user.sub,
        note: 'Request created',
      });

      return created;
    });
  }

  async findAll(user: AuthenticatedUser, query: ListRequestsQueryDto) {
    const allRequests = await this.store.listRequests();

    // 1. Scope by role before filtering or calculating totals
    let scoped = allRequests;
    if (user.role === Role.REQUESTER) {
      scoped = allRequests.filter((r) => r.requesterId === user.sub);
    } else if (user.role === Role.TECHNICIAN) {
      scoped = allRequests.filter((r) => r.assignedTechnicianId === user.sub);
    }

    // 2. Apply optional search and filters together
    const searchTerm = query.search?.toLowerCase();
    const filtered = scoped.filter((r) => {
      if (searchTerm && !r.title.toLowerCase().includes(searchTerm)) {
        return false;
      }
      if (query.categoryId !== undefined && r.categoryId !== query.categoryId) {
        return false;
      }
      if (query.status !== undefined && r.status !== query.status) {
        return false;
      }
      if (query.priority !== undefined && r.priority !== query.priority) {
        return false;
      }
      return true;
    });

    // 3. Sort newest first, using ID descending as a tie-breaker
    filtered.sort((a, b) => {
      const timeDiff =
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      return timeDiff !== 0 ? timeDiff : b.id - a.id;
    });

    // 4. Paginate
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;
    const totalItems = filtered.length;
    const totalPages = totalItems === 0 ? 0 : Math.ceil(totalItems / limit);
    const start = (page - 1) * limit;
    const items = filtered.slice(start, start + limit);

    return {
      items,
      pagination: {
        page,
        limit,
        totalItems,
        totalPages,
      },
    };
  }

  async findOne(user: AuthenticatedUser, id: number) {
    const request = await this.store.findRequestById(id);
    if (!request) {
      throw new NotFoundException(`Service request #${id} not found`);
    }

    // Validate authorization before revealing state-specific details
    this.ensureCanViewRequest(user, request);

    const [assignment, history, feedback] = await Promise.all([
      this.store.findAssignmentByRequestId(id),
      this.store.listHistoryByRequestId(id),
      this.store.findFeedbackByRequestId(id),
    ]);

    return {
      request,
      assignment,
      history,
      feedback,
    };
  }

  async update(user: AuthenticatedUser, id: number, dto: UpdateRequestDto) {
    const hasAtLeastOneField =
      dto.title !== undefined ||
      dto.description !== undefined ||
      dto.categoryId !== undefined ||
      dto.building !== undefined ||
      dto.room !== undefined ||
      dto.priority !== undefined;

    if (!hasAtLeastOneField) {
      throw new BadRequestException('Update body must not be empty');
    }

    return this.store.runExclusive(async () => {
      const request = await this.store.findRequestById(id);
      if (!request) {
        throw new NotFoundException(`Service request #${id} not found`);
      }

      this.ensureRequesterOwnsRequest(user, request);

      if (request.status !== RequestStatus.OPEN) {
        throw new ConflictException(
          'Only OPEN requests can be edited by the requester',
        );
      }

      if (dto.categoryId !== undefined) {
        await this.ensureActiveCategory(dto.categoryId);
      }

      const updated = await this.store.updateRequest(id, {
        ...(dto.title !== undefined ? { title: dto.title } : {}),
        ...(dto.description !== undefined
          ? { description: dto.description }
          : {}),
        ...(dto.categoryId !== undefined ? { categoryId: dto.categoryId } : {}),
        ...(dto.building !== undefined ? { building: dto.building } : {}),
        ...(dto.room !== undefined ? { room: dto.room } : {}),
        ...(dto.priority !== undefined ? { priority: dto.priority } : {}),
      });

      return updated!;
    });
  }

  async cancel(user: AuthenticatedUser, id: number) {
    return this.store.runExclusive(async () => {
      const request = await this.store.findRequestById(id);
      if (!request) {
        throw new NotFoundException(`Service request #${id} not found`);
      }

      this.ensureRequesterOwnsRequest(user, request);

      if (request.status !== RequestStatus.OPEN) {
        throw new ConflictException('Only OPEN requests can be cancelled');
      }

      const updated = await this.store.updateRequest(id, {
        status: RequestStatus.CANCELLED,
      });

      await this.store.addHistory({
        requestId: id,
        oldStatus: RequestStatus.OPEN,
        newStatus: RequestStatus.CANCELLED,
        actorId: user.sub,
        note: 'Cancelled by requester',
      });

      return updated!;
    });
  }

  async assign(user: AuthenticatedUser, id: number, dto: AssignRequestDto) {
    return this.store.runExclusive(async () => {
      const request = await this.store.findRequestById(id);
      if (!request) {
        throw new NotFoundException(`Service request #${id} not found`);
      }

      if (request.status !== RequestStatus.OPEN) {
        throw new ConflictException(
          `Cannot assign request #${id} because its status is ${request.status}`,
        );
      }

      const technician = await this.store.findUserById(dto.technicianId);
      if (!technician) {
        throw new NotFoundException(`Technician #${dto.technicianId} not found`);
      }

      if (technician.role !== Role.TECHNICIAN) {
        throw new BadRequestException(
          `User #${dto.technicianId} is not a technician`,
        );
      }

      if (!technician.supportedCategoryIds.includes(request.categoryId)) {
        throw new BadRequestException(
          `Technician #${dto.technicianId} does not support category #${request.categoryId}`,
        );
      }

      const allRequests = await this.store.listRequests();
      const activeJobs = allRequests.filter(
        (r) =>
          r.assignedTechnicianId === technician.id &&
          this.isTechnicianActiveStatus(r.status),
      ).length;

      if (activeJobs >= MAX_ACTIVE_JOBS_PER_TECHNICIAN) {
        throw new ConflictException(
          `Technician #${technician.id} has reached the maximum capacity of ${MAX_ACTIVE_JOBS_PER_TECHNICIAN} active jobs`,
        );
      }

      const updated = await this.store.updateRequest(id, {
        status: RequestStatus.ASSIGNED,
        assignedTechnicianId: technician.id,
      });

      const assignment = await this.store.upsertAssignment({
        requestId: id,
        technicianId: technician.id,
        assignedById: user.sub,
      });

      await this.store.addHistory({
        requestId: id,
        oldStatus: RequestStatus.OPEN,
        newStatus: RequestStatus.ASSIGNED,
        actorId: user.sub,
        note: `Assigned to technician #${technician.id}`,
      });

      return { request: updated!, assignment };
    });
  }

  async start(user: AuthenticatedUser, id: number) {
    return this.store.runExclusive(async () => {
      const request = await this.store.findRequestById(id);
      if (!request) {
        throw new NotFoundException(`Service request #${id} not found`);
      }

      this.ensureAssignedTechnician(user, request);

      if (request.status !== RequestStatus.ASSIGNED) {
        throw new ConflictException(
          `Cannot start request #${id} from status ${request.status}`,
        );
      }

      const updated = await this.store.updateRequest(id, {
        status: RequestStatus.IN_PROGRESS,
      });

      await this.store.addHistory({
        requestId: id,
        oldStatus: RequestStatus.ASSIGNED,
        newStatus: RequestStatus.IN_PROGRESS,
        actorId: user.sub,
        note: 'Technician started work',
      });

      return updated!;
    });
  }

  async resolve(user: AuthenticatedUser, id: number, dto: ResolveRequestDto) {
    return this.store.runExclusive(async () => {
      const request = await this.store.findRequestById(id);
      if (!request) {
        throw new NotFoundException(`Service request #${id} not found`);
      }

      this.ensureAssignedTechnician(user, request);

      if (request.status !== RequestStatus.IN_PROGRESS) {
        throw new ConflictException(
          `Cannot resolve request #${id} from status ${request.status}`,
        );
      }

      const updated = await this.store.updateRequest(id, {
        status: RequestStatus.RESOLVED,
        resolutionNote: dto.resolutionNote,
        resolvedByTechnicianId: user.sub,
      });

      await this.store.addHistory({
        requestId: id,
        oldStatus: RequestStatus.IN_PROGRESS,
        newStatus: RequestStatus.RESOLVED,
        actorId: user.sub,
        note: dto.resolutionNote,
      });

      return updated!;
    });
  }

  async close(user: AuthenticatedUser, id: number) {
    return this.store.runExclusive(async () => {
      const request = await this.store.findRequestById(id);
      if (!request) {
        throw new NotFoundException(`Service request #${id} not found`);
      }

      this.ensureRequesterOwnsRequest(user, request);

      if (request.status !== RequestStatus.RESOLVED) {
        throw new ConflictException(
          `Cannot close request #${id} from status ${request.status}`,
        );
      }

      const updated = await this.store.updateRequest(id, {
        status: RequestStatus.CLOSED,
      });

      await this.store.addHistory({
        requestId: id,
        oldStatus: RequestStatus.RESOLVED,
        newStatus: RequestStatus.CLOSED,
        actorId: user.sub,
        note: 'Requester confirmed completion',
      });

      return updated!;
    });
  }

  async reopen(user: AuthenticatedUser, id: number, dto: ReopenRequestDto) {
    return this.store.runExclusive(async () => {
      const request = await this.store.findRequestById(id);
      if (!request) {
        throw new NotFoundException(`Service request #${id} not found`);
      }

      this.ensureRequesterOwnsRequest(user, request);

      if (request.status !== RequestStatus.RESOLVED) {
        throw new ConflictException(
          `Cannot reopen request #${id} from status ${request.status}`,
        );
      }

      const allRequests = await this.store.listRequests();
      const activeCount = allRequests.filter(
        (r) => r.requesterId === user.sub && this.isActiveRequestStatus(r.status),
      ).length;

      if (activeCount >= MAX_ACTIVE_REQUESTS_PER_REQUESTER) {
        throw new ConflictException(
          `Cannot reopen request #${id}: owner already has ${activeCount} active requests (limit ${MAX_ACTIVE_REQUESTS_PER_REQUESTER})`,
        );
      }

      await this.store.clearAssignment(id);

      const updated = await this.store.updateRequest(id, {
        status: RequestStatus.OPEN,
        assignedTechnicianId: null,
      });

      await this.store.addHistory({
        requestId: id,
        oldStatus: RequestStatus.RESOLVED,
        newStatus: RequestStatus.OPEN,
        actorId: user.sub,
        note: dto.reason,
      });

      return updated!;
    });
  }

  async submitFeedback(
    user: AuthenticatedUser,
    id: number,
    dto: CreateFeedbackDto,
  ) {
    return this.store.runExclusive(async () => {
      const request = await this.store.findRequestById(id);
      if (!request) {
        throw new NotFoundException(`Service request #${id} not found`);
      }

      this.ensureRequesterOwnsRequest(user, request);

      if (request.status !== RequestStatus.CLOSED) {
        throw new ConflictException(
          'Feedback can only be submitted for CLOSED requests',
        );
      }

      const existingFeedback = await this.store.findFeedbackByRequestId(id);
      if (existingFeedback) {
        throw new ConflictException(
          `Feedback has already been submitted for request #${id}`,
        );
      }

      const technicianId =
        request.resolvedByTechnicianId ?? request.assignedTechnicianId;
      if (!technicianId) {
        throw new ConflictException(
          'No resolving technician found to attribute feedback',
        );
      }

      return this.store.createFeedback({
        requestId: id,
        requesterId: user.sub,
        technicianId,
        rating: dto.rating,
        comment: dto.comment ?? null,
      });
    });
  }
}
