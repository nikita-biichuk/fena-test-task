import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { AdminAccountsModule } from '../admin-accounts';
import { AuditModule } from '../audit';
import { CustomersModule } from '../customers';
import { NotificationsModule } from '../notifications';
import {
  GeneralRateLimitGuard,
  RateLimitClientResolver,
  SecurityModule,
} from '../../infrastructure/security';
import { AuthController } from './auth.controller';
import { AdminGuard, CustomerGuard, OptionalSessionGuard } from './auth.guards';
import { AuthRepository } from './auth.repository';
import { AuthService } from './auth.service';
import { SessionClientResolver } from './session/session-client.resolver';
import { SessionService } from './session/session.service';

@Module({
  imports: [AdminAccountsModule, AuditModule, CustomersModule, NotificationsModule, SecurityModule],
  controllers: [AuthController],
  providers: [
    AuthRepository,
    SessionService,
    AuthService,
    CustomerGuard,
    AdminGuard,
    OptionalSessionGuard,
    // The general rate limit of every route counts a live session as one client, which only this
    // module can tell.
    { provide: RateLimitClientResolver, useClass: SessionClientResolver },
    { provide: APP_GUARD, useClass: GeneralRateLimitGuard },
  ],
  exports: [SessionService, CustomerGuard, AdminGuard, OptionalSessionGuard],
})
export class AuthModule {}
