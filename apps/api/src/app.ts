import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { INestApplication } from '@nestjs/common';
import { ApiModule } from '@fena/server-core';

export function createApp(): Promise<INestApplication> {
  return NestFactory.create(ApiModule);
}
