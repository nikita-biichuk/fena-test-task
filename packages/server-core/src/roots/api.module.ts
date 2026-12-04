import { Module } from '@nestjs/common';
import { StatusModule } from '../modules/status';

/** Root module of the HTTP process. Loads HTTP modules only. */
@Module({ imports: [StatusModule] })
export class ApiModule {}
