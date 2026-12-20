import { Injectable, Logger } from '@nestjs/common';
import { TerminalGateway, LogStreamPayload, StatusStreamPayload } from '../gateways/terminal.gateway';

@Injectable()
export class LogStreamService {
  private readonly logger = new Logger(LogStreamService.name);

  // Secret sanitization patterns
  private readonly secretPatterns: RegExp[] = [
    /password["']?\s*[:=]\s*["']?([^"'\s]+)["']?/gi,
    /secret["']?\s*[:=]\s*["']?([^"'\s]+)["']?/gi,
    /aws_secret_access_key["']?\s*[:=]\s*["']?([^"'\s]+)["']?/gi,
    /aws_session_token["']?\s*[:=]\s*["']?([^"'\s]+)["']?/gi,
    /BEGIN (RSA|OPENSSH|EC|DSA) PRIVATE KEY[\s\S]+?END \1 PRIVATE KEY/g,
  ];

  constructor(private readonly terminalGateway: TerminalGateway) {}

  sanitize(text: string): string {
    if (!text) return text;
    let sanitized = text;
    for (const pattern of this.secretPatterns) {
      sanitized = sanitized.replace(pattern, (match, p1) => {
        if (p1) {
          return match.replace(p1, '********');
        }
        return '******** [REDACTED SECRET] ********';
      });
    }
    return sanitized;
  }

  streamLog(
    tenantId: string,
    step: string,
    stream: 'stdout' | 'stderr' | 'system',
    rawMessage: string,
  ) {
    const cleanMessage = this.sanitize(rawMessage);
    const payload: LogStreamPayload = {
      tenantId,
      step,
      stream,
      message: cleanMessage,
      timestamp: new Date().toISOString(),
    };

    if (stream === 'stderr') {
      this.logger.warn(`[Tenant: ${tenantId}] [${step}] ${cleanMessage.trim()}`);
    } else {
      this.logger.log(`[Tenant: ${tenantId}] [${step}] ${cleanMessage.trim()}`);
    }

    this.terminalGateway.emitLog(tenantId, payload);
  }

  streamStatus(
    tenantId: string,
    status: string,
    progress: number,
    currentStep: string,
    message?: string,
  ) {
    const payload: StatusStreamPayload = {
      tenantId,
      status,
      progress,
      currentStep,
      message,
    };

    this.logger.log(
      `[Tenant: ${tenantId}] Status Update -> ${status} (${progress}%) - ${currentStep}`,
    );

    this.terminalGateway.emitStatus(tenantId, payload);
  }
}

