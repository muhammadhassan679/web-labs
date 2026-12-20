import * as bcrypt from 'bcryptjs';
import { Priority } from '../common/enums/priority.enum';
import { RequestStatus } from '../common/enums/request-status.enum';
import { Role } from '../common/enums/role.enum';

export const DEMO_PASSWORD = 'FixFlow123';

export interface SeedDemoAccount {
  id: number;
  fullName: string;
  email: string;
  password: string;
  role: Role;
  supportedCategoryIds: number[];
}

export const DEMO_ACCOUNTS: SeedDemoAccount[] = [
  {
    id: 1,
    fullName: 'Tariq Mahmood',
    email: 'dispatcher@fixflow.edu',
    password: DEMO_PASSWORD,
    role: Role.DISPATCHER,
    supportedCategoryIds: [],
  },
  {
    id: 2,
    fullName: 'Alice Khan',
    email: 'alice@fixflow.edu',
    password: DEMO_PASSWORD,
    role: Role.REQUESTER,
    supportedCategoryIds: [],
  },
  {
    id: 3,
    fullName: 'Bob Ahmed',
    email: 'bob@fixflow.edu',
    password: DEMO_PASSWORD,
    role: Role.REQUESTER,
    supportedCategoryIds: [],
  },
  {
    id: 4,
    fullName: 'Bilal Raza',
    email: 'tech.elec@fixflow.edu',
    password: DEMO_PASSWORD,
    role: Role.TECHNICIAN,
    supportedCategoryIds: [1, 4],
  },
  {
    id: 5,
    fullName: 'Sana Malik',
    email: 'tech.plumb@fixflow.edu',
    password: DEMO_PASSWORD,
    role: Role.TECHNICIAN,
    supportedCategoryIds: [2, 4],
  },
  {
    id: 6,
    fullName: 'Usman Ali',
    email: 'tech.it@fixflow.edu',
    password: DEMO_PASSWORD,
    role: Role.TECHNICIAN,
    supportedCategoryIds: [3, 1],
  },
];

export const SEED_CATEGORIES = [
  {
    id: 1,
    name: 'Electrical',
    description: 'Electrical wiring, outlets, lighting, and power panels',
    active: true,
  },
  {
    id: 2,
    name: 'Plumbing',
    description: 'Water pipes, faucets, drains, and restroom fixtures',
    active: true,
  },
  {
    id: 3,
    name: 'IT Support',
    description: 'Projectors, classroom PCs, Wi-Fi, and AV equipment',
    active: true,
  },
  {
    id: 4,
    name: 'Furniture',
    description: 'Desks, chairs, whiteboards, doors, and lockers',
    active: true,
  },
];

export function buildSeedData() {
  const passwordHash = bcrypt.hashSync(DEMO_PASSWORD, 10);
  const baseTime = new Date('2026-11-20T09:00:00.000Z').getTime();
  const iso = (offsetMinutes: number) =>
    new Date(baseTime + offsetMinutes * 60_000).toISOString();

  const users = DEMO_ACCOUNTS.map((acc, idx) => ({
    id: acc.id,
    fullName: acc.fullName,
    email: acc.email,
    passwordHash,
    role: acc.role,
    supportedCategoryIds: [...acc.supportedCategoryIds],
    createdAt: iso(idx),
  }));

  const categories = SEED_CATEGORIES.map((cat, idx) => ({
    ...cat,
    createdAt: iso(idx),
    updatedAt: iso(idx),
  }));

  const requests = [
    {
      id: 1,
      title: 'Projector flickering in Lecture Hall A',
      description:
        'The ceiling-mounted projector flickers every few minutes during lectures and loses HDMI signal.',
      categoryId: 3,
      building: 'Academic Block A',
      room: '101',
      priority: Priority.HIGH,
      status: RequestStatus.OPEN,
      requesterId: 2,
      assignedTechnicianId: null,
      resolvedByTechnicianId: null,
      resolutionNote: null,
      createdAt: iso(10),
      updatedAt: iso(10),
    },
    {
      id: 2,
      title: 'Loose power outlet near lab bench',
      description:
        'The wall power socket next to workstation 4 sparks slightly when a plug is inserted.',
      categoryId: 1,
      building: 'Engineering Wing',
      room: '204',
      priority: Priority.MEDIUM,
      status: RequestStatus.ASSIGNED,
      requesterId: 2,
      assignedTechnicianId: 4,
      resolvedByTechnicianId: null,
      resolutionNote: null,
      createdAt: iso(20),
      updatedAt: iso(25),
    },
    {
      id: 3,
      title: 'Leaking sink pipe in second floor restroom',
      description:
        'Water is dripping steadily from the PVC pipe under the left washbasin onto the floor.',
      categoryId: 2,
      building: 'Science Block',
      room: '2B-WC',
      priority: Priority.HIGH,
      status: RequestStatus.IN_PROGRESS,
      requesterId: 3,
      assignedTechnicianId: 5,
      resolvedByTechnicianId: null,
      resolutionNote: null,
      createdAt: iso(30),
      updatedAt: iso(40),
    },
    {
      id: 4,
      title: 'Classroom Wi-Fi access point offline',
      description:
        'Students cannot connect to the campus Wi-Fi network inside Seminar Room 3 since morning.',
      categoryId: 3,
      building: 'Library Annex',
      room: 'SR-3',
      priority: Priority.LOW,
      status: RequestStatus.CLOSED,
      requesterId: 3,
      assignedTechnicianId: 6,
      resolvedByTechnicianId: 6,
      resolutionNote:
        'Replaced faulty PoE injector and verified stable wireless connectivity across the room.',
      createdAt: iso(5),
      updatedAt: iso(60),
    },
  ];

  const assignments = [
    {
      id: 1,
      requestId: 2,
      technicianId: 4,
      assignedById: 1,
      assignedAt: iso(25),
    },
    {
      id: 2,
      requestId: 3,
      technicianId: 5,
      assignedById: 1,
      assignedAt: iso(35),
    },
    {
      id: 3,
      requestId: 4,
      technicianId: 6,
      assignedById: 1,
      assignedAt: iso(15),
    },
  ];

  const histories = [
    {
      id: 1,
      requestId: 1,
      oldStatus: null,
      newStatus: RequestStatus.OPEN,
      actorId: 2,
      timestamp: iso(10),
      note: 'Request created',
    },
    {
      id: 2,
      requestId: 2,
      oldStatus: null,
      newStatus: RequestStatus.OPEN,
      actorId: 2,
      timestamp: iso(20),
      note: 'Request created',
    },
    {
      id: 3,
      requestId: 2,
      oldStatus: RequestStatus.OPEN,
      newStatus: RequestStatus.ASSIGNED,
      actorId: 1,
      timestamp: iso(25),
      note: 'Assigned to technician #4',
    },
    {
      id: 4,
      requestId: 3,
      oldStatus: null,
      newStatus: RequestStatus.OPEN,
      actorId: 3,
      timestamp: iso(30),
      note: 'Request created',
    },
    {
      id: 5,
      requestId: 3,
      oldStatus: RequestStatus.OPEN,
      newStatus: RequestStatus.ASSIGNED,
      actorId: 1,
      timestamp: iso(35),
      note: 'Assigned to technician #5',
    },
    {
      id: 6,
      requestId: 3,
      oldStatus: RequestStatus.ASSIGNED,
      newStatus: RequestStatus.IN_PROGRESS,
      actorId: 5,
      timestamp: iso(40),
      note: 'Technician started work',
    },
    {
      id: 7,
      requestId: 4,
      oldStatus: null,
      newStatus: RequestStatus.OPEN,
      actorId: 3,
      timestamp: iso(5),
      note: 'Request created',
    },
    {
      id: 8,
      requestId: 4,
      oldStatus: RequestStatus.OPEN,
      newStatus: RequestStatus.ASSIGNED,
      actorId: 1,
      timestamp: iso(15),
      note: 'Assigned to technician #6',
    },
    {
      id: 9,
      requestId: 4,
      oldStatus: RequestStatus.ASSIGNED,
      newStatus: RequestStatus.IN_PROGRESS,
      actorId: 6,
      timestamp: iso(30),
      note: 'Technician started work',
    },
    {
      id: 10,
      requestId: 4,
      oldStatus: RequestStatus.IN_PROGRESS,
      newStatus: RequestStatus.RESOLVED,
      actorId: 6,
      timestamp: iso(45),
      note: 'Replaced faulty PoE injector and verified stable wireless connectivity across the room.',
    },
    {
      id: 11,
      requestId: 4,
      oldStatus: RequestStatus.RESOLVED,
      newStatus: RequestStatus.CLOSED,
      actorId: 3,
      timestamp: iso(60),
      note: 'Requester confirmed completion',
    },
  ];

  const feedbacks = [
    {
      id: 1,
      requestId: 4,
      requesterId: 3,
      technicianId: 6,
      rating: 5,
      comment: 'Fast response and Wi-Fi is working great now.',
      createdAt: iso(65),
    },
  ];

  return { users, categories, requests, assignments, histories, feedbacks };
}
