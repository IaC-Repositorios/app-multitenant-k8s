import { Module, forwardRef } from '@nestjs/common';
import { CheckovService } from './services/checkov.service';
import { CosignService } from './services/cosign.service';
import { IacOrchestratorModule } from '../iac-orchestrator/iac-orchestrator.module';
import { RealtimeTerminalModule } from '../realtime-terminal/realtime-terminal.module';

@Module({
  imports: [forwardRef(() => IacOrchestratorModule), RealtimeTerminalModule],
  providers: [CheckovService, CosignService],
  exports: [CheckovService, CosignService],
})
export class DevsecopsScannerModule {}
