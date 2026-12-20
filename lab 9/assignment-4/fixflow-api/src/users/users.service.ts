import { Inject, Injectable } from '@nestjs/common';
import {
  FIXFLOW_STORE,
  FixFlowStore,
  UserRecord,
} from '../storage/fixflow-store.interface';

export type PublicUser = Omit<UserRecord, 'passwordHash'>;

@Injectable()
export class UsersService {
  constructor(
    @Inject(FIXFLOW_STORE) private readonly store: FixFlowStore,
  ) {}

  toPublicUser(user: UserRecord): PublicUser {
    const { passwordHash: _removed, ...publicFields } = user;
    return publicFields;
  }

  async findById(id: number): Promise<UserRecord | null> {
    return this.store.findUserById(id);
  }

  async findByEmail(normalizedEmail: string): Promise<UserRecord | null> {
    return this.store.findUserByEmail(normalizedEmail);
  }

  async listAllPublic(): Promise<PublicUser[]> {
    const users = await this.store.listUsers();
    return users.map((u) => this.toPublicUser(u));
  }
}
