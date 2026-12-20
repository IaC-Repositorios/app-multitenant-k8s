import { Injectable, Logger } from '@nestjs/common';
import { ProcessRunnerService } from '../../iac-orchestrator/services/process-runner.service';
import { LogStreamService } from '../../realtime-terminal/services/log-stream.service';

export interface ScanResult {
  scanner: string;
  target: string;
  passed: boolean;
  passedCount: number;
  warnings: number;
  errors: number;
  output: string;
  details: any;
}

@Injectable()
export class CheckovService {
  private readonly logger = new Logger(CheckovService.name);

  constructor(
    private readonly processRunner: ProcessRunnerService,
    private readonly logStreamService: LogStreamService,
  ) {}

  async scanDirectory(
    tenantId: string,
    directoryPath: string,
    framework: 'kubernetes' | 'terraform',
  ): Promise<ScanResult> {
    const step = `DevSecOps - Checkov (${framework.toUpperCase()})`;

    // Stream human-readable compact output first so Xterm terminal looks clean,
    // or run JSON output silently and format a crisp summary for Xterm
    this.logStreamService.streamLog(
      tenantId,
      step,
      'system',
      `\r\n\x1b[36m[Checkov] Escaneando políticas de seguridad (${framework}) en: ${directoryPath}\x1b[0m\r\n`,
    );

    const result = await this.processRunner.run(
      tenantId,
      step,
      'checkov',
      ['-d', '.', '--framework', framework, '--output', 'json', '--compact', '--quiet'],
      { cwd: directoryPath, silent: true, timeoutMs: 120000 },
    );

    let passedCount = 0;
    let failedCount = 0;
    let skippedCount = 0;
    let failedChecks: Array<{ checkId: string; checkName: string; resource: string }> = [];

    try {
      const rawJson = result.stdout.trim();
      if (rawJson) {
        const parsed = JSON.parse(rawJson);
        const blocks = Array.isArray(parsed) ? parsed : [parsed];
        for (const block of blocks) {
          if (block?.summary) {
            passedCount += Number(block.summary.passed || 0);
            failedCount += Number(block.summary.failed || 0);
            skippedCount += Number(block.summary.skipped || 0);
          }
          const failedList = block?.results?.failed_checks;
          if (Array.isArray(failedList)) {
            for (const fc of failedList) {
              failedChecks.push({
                checkId: fc.check_id,
                checkName: fc.check_name,
                resource: fc.resource,
              });
            }
          }
        }
      }
    } catch (err: any) {
      this.logger.warn(`No se pudo parsear JSON de Checkov: ${err.message}`);
    }

    if (result.exitCode !== 0 && passedCount === 0 && failedCount === 0) {
      const msg = `[Checkov] Herramienta checkov no disponible o error de ejecución: ${result.stderr || 'sin salida'}`;
      this.logStreamService.streamLog(tenantId, step, 'stderr', `\x1b[33m${msg}\x1b[0m\r\n`);
      return {
        scanner: `Checkov (${framework})`,
        target: framework,
        passed: false,
        passedCount: 0,
        warnings: 1,
        errors: 1,
        output: msg,
        details: { error: result.stderr },
      };
    }

    // Critical Kubernetes security checks that MUST block deployment if violated
    const blockingIds = new Set([
      'CKV_K8S_16', // Container should not be privileged
      'CKV_K8S_17', // Containers should not share hostPID
      'CKV_K8S_18', // Containers should not share hostIPC
      'CKV_K8S_19', // Containers should not share hostNetwork
      'CKV_K8S_20', // Containers should not run with allowPrivilegeEscalation
      'CKV_K8S_23', // Minimize admission of root containers
    ]);

    const criticalViolations = failedChecks.filter((c) => blockingIds.has(c.checkId));
    const advisoryWarnings = failedChecks.length - criticalViolations.length;
    const passed = criticalViolations.length === 0;

    this.logStreamService.streamLog(
      tenantId,
      step,
      passed ? 'stdout' : 'stderr',
      `\x1b[32m  ✓ Controles aprobados: ${passedCount}\x1b[0m | ` +
        `\x1b[33mAdvertencias no bloqueantes: ${advisoryWarnings}\x1b[0m | ` +
        `\x1b[${criticalViolations.length > 0 ? '31' : '32'}mViolaciones críticas: ${criticalViolations.length}\x1b[0m ` +
        `(Omitidos justificados: ${skippedCount})\r\n`,
    );

    if (failedChecks.length > 0) {
      const preview = failedChecks.slice(0, 6);
      for (const item of preview) {
        const isCrit = blockingIds.has(item.checkId);
        this.logStreamService.streamLog(
          tenantId,
          step,
          isCrit ? 'stderr' : 'stdout',
          `    ${isCrit ? '\x1b[31m[CRÍTICO]' : '\x1b[33m[ADVISORY]'} ${item.checkId}: ${item.checkName} (${item.resource})\x1b[0m\r\n`,
        );
      }
    }

    return {
      scanner: `Checkov (${framework})`,
      target: framework,
      passed,
      passedCount,
      warnings: advisoryWarnings,
      errors: criticalViolations.length,
      output: `Passed: ${passedCount}, Warnings: ${advisoryWarnings}, Critical: ${criticalViolations.length}`,
      details: {
        passedCount,
        skippedCount,
        advisoryWarnings,
        criticalViolations,
        failedChecks: failedChecks.slice(0, 30),
      },
    };
  }
}
