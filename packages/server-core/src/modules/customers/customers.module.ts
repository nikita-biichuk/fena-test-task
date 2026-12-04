import { Module } from '@nestjs/common';
import { AuditModule } from '../audit';
import { CustomersRepository } from './customers.repository';
import { CustomersService } from './customers.service';

/** Customers of the shop. No HTTP surface yet: auth and checkout read them through the service. */
@Module({
  imports: [AuditModule],
  providers: [CustomersRepository, CustomersService],
  exports: [CustomersService],
})
export class CustomersModule {}
