import { Test } from '@nestjs/testing';
import { AppModule } from './app.module';
import { CategoriesService } from './categories/categories.service';
import { Priority } from './common/enums/priority.enum';
import { RequestStatus } from './common/enums/request-status.enum';
import { Role } from './common/enums/role.enum';
import { RequestsService } from './requests/requests.service';
import { FIXFLOW_STORE, FixFlowStore } from './storage/fixflow-store.interface';

/**
 * Demonstrates replacing the FIXFLOW_STORE custom injection token with a
 * minimal fake implementation without modifying any business-service code.
 */
async function runDemo() {
  const fakeStore: FixFlowStore = {
    runExclusive: async (work) => work(),
    findUserById: async () => null,
    findUserByEmail: async () => null,
    listUsers: async () => [],
    createUser: async () => {
      throw new Error('Not implemented in minimal fake');
    },
    listCategories: async () => [
      {
        id: 99,
        name: 'Fake HVAC',
        description: 'Fake store category for DI swap demonstration',
        active: true,
        createdAt: '2026-11-20T00:00:00.000Z',
        updatedAt: '2026-11-20T00:00:00.000Z',
      },
    ],
    findCategoryById: async () => null,
    findCategoryByName: async () => null,
    createCategory: async () => {
      throw new Error('Not implemented in minimal fake');
    },
    updateCategory: async () => null,
    listRequests: async () => [
      {
        id: 500,
        title: 'Fake AC Repair Request',
        description: 'Returned directly from the swapped fake FIXFLOW_STORE.',
        categoryId: 99,
        building: 'Fake Building',
        room: 'F-101',
        priority: Priority.HIGH,
        status: RequestStatus.OPEN,
        requesterId: 2,
        assignedTechnicianId: null,
        resolvedByTechnicianId: null,
        resolutionNote: null,
        createdAt: '2026-11-20T12:00:00.000Z',
        updatedAt: '2026-11-20T12:00:00.000Z',
      },
    ],
    findRequestById: async () => null,
    createRequest: async () => {
      throw new Error('Not implemented in minimal fake');
    },
    updateRequest: async () => null,
    findAssignmentByRequestId: async () => null,
    upsertAssignment: async () => {
      throw new Error('Not implemented in minimal fake');
    },
    clearAssignment: async () => undefined,
    listHistoryByRequestId: async () => [],
    addHistory: async () => {
      throw new Error('Not implemented in minimal fake');
    },
    findFeedbackByRequestId: async () => null,
    listFeedbacks: async () => [],
    createFeedback: async () => {
      throw new Error('Not implemented in minimal fake');
    },
    resetWithSeed: async () => undefined,
  };

  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
  })
    .overrideProvider(FIXFLOW_STORE)
    .useValue(fakeStore)
    .compile();

  const categoriesService = moduleRef.get(CategoriesService);
  const requestsService = moduleRef.get(RequestsService);

  const categories = await categoriesService.listActive();
  const requestsPage = await requestsService.findAll(
    {
      sub: 1,
      email: 'dispatcher@fixflow.edu',
      role: Role.DISPATCHER,
      fullName: 'Dispatcher',
    },
    {},
  );

  console.log('=== Custom Injection Token (FIXFLOW_STORE) Swap Demo ===');
  console.log('Categories from fake store:', categories);
  console.log('Requests from fake store:', requestsPage);

  await moduleRef.close();
}

runDemo();
