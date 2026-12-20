import { Inject, Injectable } from '@nestjs/common';
import { RequestStatus } from '../common/enums/request-status.enum';
import { Role } from '../common/enums/role.enum';
import { AuthenticatedUser } from '../common/types/authenticated-user.type';
import {
  FIXFLOW_STORE,
  FixFlowStore,
  ServiceRequestRecord,
} from '../storage/fixflow-store.interface';

@Injectable()
export class ReportsService {
  constructor(
    @Inject(FIXFLOW_STORE) private readonly store: FixFlowStore,
  ) {}

  private countByStatus(
    requests: ServiceRequestRecord[],
  ): Record<RequestStatus, number> {
    const counts: Record<RequestStatus, number> = {
      [RequestStatus.OPEN]: 0,
      [RequestStatus.ASSIGNED]: 0,
      [RequestStatus.IN_PROGRESS]: 0,
      [RequestStatus.RESOLVED]: 0,
      [RequestStatus.CLOSED]: 0,
      [RequestStatus.CANCELLED]: 0,
    };

    for (const req of requests) {
      counts[req.status] += 1;
    }

    return counts;
  }

  async getDashboard(user: AuthenticatedUser) {
    const allRequests = await this.store.listRequests();

    if (user.role === Role.REQUESTER) {
      const ownRequests = allRequests.filter((r) => r.requesterId === user.sub);
      const activeCount = ownRequests.filter(
        (r) =>
          r.status !== RequestStatus.CLOSED &&
          r.status !== RequestStatus.CANCELLED,
      ).length;

      return {
        role: user.role,
        totalRequests: ownRequests.length,
        activeRequests: activeCount,
        countsByStatus: this.countByStatus(ownRequests),
      };
    }

    if (user.role === Role.TECHNICIAN) {
      const assigned = allRequests.filter(
        (r) => r.assignedTechnicianId === user.sub,
      );
      const countsByStatus = this.countByStatus(assigned);
      const currentWorkload =
        countsByStatus[RequestStatus.ASSIGNED] +
        countsByStatus[RequestStatus.IN_PROGRESS];

      return {
        role: user.role,
        totalAssigned: assigned.length,
        currentWorkload,
        countsByStatus,
      };
    }

    // DISPATCHER dashboard: system-wide counts by status & category, plus technician workload & ratings
    const [categories, users, feedbacks] = await Promise.all([
      this.store.listCategories(false),
      this.store.listUsers(),
      this.store.listFeedbacks(),
    ]);

    const countsByCategory = categories.map((cat) => ({
      categoryId: cat.id,
      categoryName: cat.name,
      active: cat.active,
      count: allRequests.filter((r) => r.categoryId === cat.id).length,
    }));

    const technicians = users
      .filter((u) => u.role === Role.TECHNICIAN)
      .map((tech) => {
        const activeWorkload = allRequests.filter(
          (r) =>
            r.assignedTechnicianId === tech.id &&
            (r.status === RequestStatus.ASSIGNED ||
              r.status === RequestStatus.IN_PROGRESS),
        ).length;

        const techFeedbacks = feedbacks.filter(
          (f) => f.technicianId === tech.id,
        );
        const feedbackCount = techFeedbacks.length;
        const averageRating =
          feedbackCount === 0
            ? null
            : Math.round(
                (techFeedbacks.reduce((sum, f) => sum + f.rating, 0) /
                  feedbackCount) *
                  100,
              ) / 100;

        return {
          technicianId: tech.id,
          fullName: tech.fullName,
          email: tech.email,
          supportedCategoryIds: tech.supportedCategoryIds,
          activeWorkload,
          feedbackCount,
          averageRating,
        };
      });

    return {
      role: user.role,
      totalRequests: allRequests.length,
      countsByStatus: this.countByStatus(allRequests),
      countsByCategory,
      technicians,
    };
  }
}
