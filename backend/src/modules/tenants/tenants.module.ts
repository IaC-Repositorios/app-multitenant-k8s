import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Tenant } from '../../database/entities/tenant.entity';
import { ExecutionLog } from '../../database/entities/execution-log.entity';
import { SecurityAudit } from '../../database/entities/security-audit.entity';
import { TenantsController } from './controllers/tenants.controller';
import { TenantsService } from './services/tenants.service';
import { RealtimeTerminalModule } from '../realtime-terminal/realtime-terminal.module';
import { IacOrchestratorModule } from '../iac-orchestrator/iac-orchestrator.module';
import { DevsecopsScannerModule } from '../devsecops-scanner/devsecops-scanner.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Tenant, ExecutionLog, SecurityAudit]),
    RealtimeTerminalModule,
    IacOrchestratorModule,
    DevsecopsScannerModule,
  ],
  controllers: [TenantsController],
  providers: [TenantsService],
  exports: [TenantsService],
})
export class TenantsModule {}
