import { Role } from '../enums/role.enum';

export interface AuthenticatedUser {
  sub: number;
  email: string;
  role: Role;
  fullName: string;
}
