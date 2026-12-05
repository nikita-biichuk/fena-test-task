import { Global, Module, type MiddlewareConsumer, type NestModule } from '@nestjs/common';
import { LoggerModule } from 'nestjs-pino';
import type { DestinationStream } from 'pino';
import { AppConfig } from '../config';
import { buildLoggerParams } from './logger-options';
import { RequestContextMiddleware } from './request-context/request-context.middleware';

/** Injection token for an optional pino destination stream, so tests can read the log lines. */
export const LOG_DESTINATION = Symbol('LOG_DESTINATION');

/** Structured logging (pino) and the request ID that ties logs, audit rows and jobs together. */
@Global()
@Module({
  imports: [
    LoggerModule.forRootAsync({
      inject: [AppConfig, LOG_DESTINATION],
      useFactory: (config: AppConfig, destination: DestinationStream | undefined) =>
        buildLoggerParams(config, destination),
      // Nothing by default (pino writes to stdout). Tests override it to capture log lines.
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
