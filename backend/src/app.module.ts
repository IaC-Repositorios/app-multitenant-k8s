import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import appConfig from './config/app.config';
import { getDatabaseConfig } from './config/database.config';
import { RealtimeTerminalModule } from './modules/realtime-terminal/realtime-terminal.module';
import { IacOrchestratorModule } from './modules/iac-orchestrator/iac-orchestrator.module';
import { DevsecopsScannerModule } from './modules/devsecops-scanner/devsecops-scanner.module';
import { EksClusterModule } from './modules/eks-cluster/eks-cluster.module';
import { AuditModule } from './modules/audit/audit.module';
import { TenantsModule } from './modules/tenants/tenants.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [appConfig],
    }),
    TypeOrmModule.forRootAsync({
      useFactory: () => getDatabaseConfig(),
    }),
    RealtimeTerminalModule,
    IacOrchestratorModule,
    DevsecopsScannerModule,
    EksClusterModule,
    AuditModule,
    TenantsModule,
  ],
})
export class AppModule {}
