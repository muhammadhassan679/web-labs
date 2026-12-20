import { SetMetadata } from '@nestjs/common';
import { Role } from '../enums/role.enum';

export const ROLES_KEY = 'roles';

/**
 * Attaches allowed roles to a route handler or controller.
 * RolesGuard reads this metadata to enforce role-based access control.
 */
export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);
