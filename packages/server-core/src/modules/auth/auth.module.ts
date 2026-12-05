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

/** Magic link login, sessions and the guards that protect customer and admin endpoints. */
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
    // The general rate limit of every route counts a live session as one client, which only this module can tell.
    { provide: RateLimitClientResolver, useClass: SessionClientResolver },
    { provide: APP_GUARD, useClass: GeneralRateLimitGuard },
  ],
  // A module that guards its routes imports AuthModule and uses the guards with @UseGuards.
  exports: [SessionService, CustomerGuard, AdminGuard, OptionalSessionGuard],
})
export class AuthModule {}
