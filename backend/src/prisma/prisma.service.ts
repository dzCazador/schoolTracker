import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

/**
 * PrismaClient connects lazily on first query. We avoid connecting at module
 * init so the app can be built without a reachable database.
 */
@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  async onModuleInit(): Promise<void> {
    // Intentionally no $connect() here: connection happens lazily on first use.
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
