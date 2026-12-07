import { Module } from '@nestjs/common';
import { AuditModule } from '../audit';
import { CustomerLifecycleService } from './customer-lifecycle.service';
import { CustomersRepository } from './customers.repository';
import { CustomersService } from './customers.service';

@Module({
  imports: [AuditModule],
  providers: [CustomersRepository, CustomersService, CustomerLifecycleService],
  exports: [CustomersService, CustomerLifecycleService],
})
export class CustomersModule {}
