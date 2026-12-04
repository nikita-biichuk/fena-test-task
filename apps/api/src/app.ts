import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { INestApplication } from '@nestjs/common';
import { ApiModule } from '@fena-test-task/server-core';

export function createApp(): Promise<INestApplication> {
  // Close keep-alive connections on shutdown so an idle client cannot hold the process open.
  return NestFactory.create(ApiModule, { forceCloseConnections: true });
}
