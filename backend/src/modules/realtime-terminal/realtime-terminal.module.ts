import { Module } from '@nestjs/common';
import { TerminalGateway } from './gateways/terminal.gateway';
import { LogStreamService } from './services/log-stream.service';

@Module({
  providers: [TerminalGateway, LogStreamService],
  exports: [TerminalGateway, LogStreamService],
})
export class RealtimeTerminalModule {}

