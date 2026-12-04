import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { API_APP_OPTIONS, ApiModule, configureApi } from '@fena-test-task/server-core';

export async function createApp(): Promise<NestExpressApplication> {
  const app = await NestFactory.create<NestExpressApplication>(ApiModule, { ...API_APP_OPTIONS });
  configureApi(app);
  return app;
}
