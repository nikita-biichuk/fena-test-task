import { Module } from '@nestjs/common';
import { AuditModule } from '../audit';
import { AuthModule } from '../auth';
import { CustomersModule } from '../customers';
import { IdempotencyModule } from '../../infrastructure/idempotency';
import { NotificationsModule } from '../notifications';
import { OrderLifecycleModule } from '../orders';
import { SecurityModule } from '../../infrastructure/security';
import { PayOrderController, PaymentsController } from './payments.controller';
import { ConfirmationResendService } from './confirmation-resend.service';
import { PaymentsAdminService } from './payments-admin.service';
import { PaymentsRepository } from './payments.repository';
import { PaymentsService } from './payments.service';
import { PaymentProviderModule } from './provider/payment-provider.module';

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
  providers: [PaymentsRepository, PaymentsService, PaymentsAdminService, ConfirmationResendService],
  exports: [PaymentsAdminService, ConfirmationResendService],
})
export class PaymentsModule {}
