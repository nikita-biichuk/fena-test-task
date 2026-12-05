import { Global, Module, type MiddlewareConsumer, type NestModule } from '@nestjs/common';
import { LoggerModule } from 'nestjs-pino';
import type { DestinationStream } from 'pino';
import { AppConfig } from '../config';
import { buildLoggerParams } from './logger-options';
import { RequestContextMiddleware } from './request-context/request-context.middleware';

export const LOG_DESTINATION = Symbol('LOG_DESTINATION');

@Global()
@Module({
  imports: [
    LoggerModule.forRootAsync({
      inject: [AppConfig, LOG_DESTINATION],
      useFactory: (config: AppConfig, destination: DestinationStream | undefined) =>
        buildLoggerParams(config, destination),
      // Pino writes to stdout by default. Tests override this to capture log lines.
      providers: [{ provide: LOG_DESTINATION, useValue: undefined }],
    }),
  ],
  providers: [RequestContextMiddleware],
})
export class LoggingModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(RequestContextMiddleware).forRoutes('{*splat}');
  }
}
