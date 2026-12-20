import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SecurityAudit } from '../../database/entities/security-audit.entity';
import { ExecutionLog } from '../../database/entities/execution-log.entity';
import { AuditController } from './controllers/audit.controller';
import { AuditService } from './services/audit.service';

@Module({
  imports: [TypeOrmModule.forFeature([SecurityAudit, ExecutionLog])],
  controllers: [AuditController],
  providers: [AuditService],
  exports: [AuditService],
})
export class AuditModule {}

