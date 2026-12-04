import { Module } from '@nestjs/common';
import { AuditModule } from '../audit';
import { AuthModule } from '../auth';
import { CustomersModule } from '../customers';
import { IdempotencyModule } from '../idempotency';
import { NotificationsModule } from '../notifications';
import { OrderLifecycleModule } from '../orders';
import { SecurityModule } from '../security';
import { PayOrderController, PaymentsController } from './payments.controller';
import { PaymentsRepository } from './payments.repository';
import { PaymentsService } from './payments.service';
import { MockPaymentProvider } from './provider/mock-payment.provider';
import { PaymentProvider } from './provider/payment-provider';

/** Simulated payments behind a `PaymentProvider`, with idempotent pay and "My payments". */
@Module({
  imports: [
    AuditModule,
    AuthModule,
    CustomersModule,
    IdempotencyModule,
    NotificationsModule,
    OrderLifecycleModule,
    SecurityModule,
  ],
  controllers: [PayOrderController, PaymentsController],
  providers: [
    PaymentsRepository,
    PaymentsService,
    // The mock is the only provider. A real one replaces this line (and gets a webhook route).
    { provide: PaymentProvider, useClass: MockPaymentProvider },
  ],
  exports: [PaymentsService],
})
export class PaymentsModule {}
