import { Module } from '@nestjs/common';
import { EksClusterController } from './controllers/eks-cluster.controller';
import { EksClusterService } from './services/eks-cluster.service';
import { IacOrchestratorModule } from '../iac-orchestrator/iac-orchestrator.module';
import { DevsecopsScannerModule } from '../devsecops-scanner/devsecops-scanner.module';
import { RealtimeTerminalModule } from '../realtime-terminal/realtime-terminal.module';

@Module({
  imports: [IacOrchestratorModule, DevsecopsScannerModule, RealtimeTerminalModule],
  controllers: [EksClusterController],
  providers: [EksClusterService],
  exports: [EksClusterService],
})
export class EksClusterModule {}
