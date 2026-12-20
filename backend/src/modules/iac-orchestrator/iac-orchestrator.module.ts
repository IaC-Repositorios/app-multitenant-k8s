import { Module } from '@nestjs/common';
import { ProcessRunnerService } from './services/process-runner.service';
import { KubernetesOrchestratorService } from './services/kubernetes-orchestrator.service';
import { RealtimeTerminalModule } from '../realtime-terminal/realtime-terminal.module';

@Module({
  imports: [RealtimeTerminalModule],
  providers: [ProcessRunnerService, KubernetesOrchestratorService],
  exports: [ProcessRunnerService, KubernetesOrchestratorService],
})
export class IacOrchestratorModule {}
