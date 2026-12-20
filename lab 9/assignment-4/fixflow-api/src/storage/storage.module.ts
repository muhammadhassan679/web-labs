import { Module } from '@nestjs/common';
import { FIXFLOW_STORE, FixFlowStore } from './fixflow-store.interface';
import { InMemoryFixFlowStore } from './in-memory-fixflow.store';
import { PostgresFixFlowStore } from './postgres-fixflow.store';

@Module({
  providers: [
    {
      provide: FIXFLOW_STORE,
      useFactory: (): FixFlowStore => {
        if (process.env.DATABASE_URL) {
          return new PostgresFixFlowStore();
        }
        return new InMemoryFixFlowStore();
      },
    },
  ],
  exports: [FIXFLOW_STORE],
})
export class StorageModule {}
