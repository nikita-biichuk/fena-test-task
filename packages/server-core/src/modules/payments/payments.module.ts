import { Module } from '@nestjs/common';
import { AuditModule } from '../audit';
import { AuthModule } from '../auth';
import { CustomersModule } from '../customers';
import { IdempotencyModule } from '../../infrastructure/idempotency';
import { NotificationsModule } from '../notifications';
import { OrderLifecycleModule } from '../orders';
import { SecurityModule } from '../../infrastructure/security';
import { PayOrderController, PaymentsController } from './payments.controller';
import { PaymentsAdminService } from './payments-admin.service';
import { PaymentsRepository } from './payments.repository';
import { PaymentsService } from './payments.service';
import { PaymentProviderModule } from './provider/payment-provider.module';

/** Simulated payments behind a `PaymentProvider`, with idempotent pay and "My payments". */
@Module({
  imports: [
    AuditModule,
    AuthModule,
    CustomersModule,
    IdempotencyModule,
    NotificationsModule,
    OrderLifecycleModule,
    PaymentProviderModule,
    SecurityModule,
  ],
  controllers: [PayOrderController, PaymentsController],
  providers: [PaymentsRepository, PaymentsService, PaymentsAdminService],
  exports: [PaymentsAdminService],
})
export class PaymentsModule {}
