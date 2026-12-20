import { Injectable, Logger } from '@nestjs/common';
import { spawn } from 'child_process';
import * as fs from 'fs';
import { LogStreamService } from '../../realtime-terminal/services/log-stream.service';

export interface RunOptions {
  cwd?: string;
  env?: NodeJS.ProcessEnv;
  timeoutMs?: number;
  shell?: boolean;
  silent?: boolean;
}

export interface RunProcessResult {
  exitCode: number;
  stdout: string;
  stderr: string;
  durationMs: number;
}

@Injectable()
export class ProcessRunnerService {
  private readonly logger = new Logger(ProcessRunnerService.name);

  constructor(private readonly logStreamService: LogStreamService) {}

  private quoteWinArg(arg: string): string {
    if (!arg) return '""';
    if (/[\s"&|<>^]/.test(arg) && !(arg.startsWith('"') && arg.endsWith('"'))) {
      return `"${arg.replace(/"/g, '\\"')}"`;
    }
    return arg;
  }

  async run(
    tenantId: string,
    step: string,
    command: string,
    args: string[],
    options: RunOptions = {},
  ): Promise<RunProcessResult> {
    const startTime = Date.now();
    let stdoutBuffer = '';
    let stderrBuffer = '';

    if (!options.silent) {
      this.logStreamService.streamLog(
        tenantId,
        step,
        'system',
        `\r\n\x1b[36m>>> [EJECUTANDO]: ${command} ${args.join(' ')}\x1b[0m\r\n`,
      );
    }

    const effectiveCwd = options.cwd || process.cwd();
    if (!fs.existsSync(effectiveCwd)) {
      const errMsg = `\r\n\x1b[31m[ERROR ENTORNO]: El directorio de trabajo no existe: ${effectiveCwd}\x1b[0m\r\n`;
      this.logger.error(errMsg.trim());
      if (!options.silent) {
        this.logStreamService.streamLog(tenantId, step, 'stderr', errMsg);
      }
      return {
        exitCode: 1,
        stdout: '',
        stderr: errMsg,
        durationMs: 0,
      };
    }

    const mergedEnv: NodeJS.ProcessEnv = {
      ...process.env,
      SystemRoot: process.env.SystemRoot || process.env.SYSTEMROOT || 'C:\\Windows',
      ComSpec: process.env.ComSpec || process.env.COMSPEC || 'C:\\Windows\\system32\\cmd.exe',
      PATH: process.env.PATH || process.env.Path,
      Path: process.env.PATH || process.env.Path,
      AWS_PAGER: '',
      ...options.env,
    };

    // Evita que variables AWS_* vacías en .env (como AWS_SESSION_TOKEN=) rompan la firma de aws CLI o OpenTofu
    for (const awsKey of ['AWS_ACCESS_KEY_ID', 'AWS_SECRET_ACCESS_KEY', 'AWS_SESSION_TOKEN', 'AWS_PROFILE']) {
      if (mergedEnv[awsKey] !== undefined && String(mergedEnv[awsKey]).trim() === '') {
        delete mergedEnv[awsKey];
      }
    }

    return new Promise((resolve) => {
      const isWin = process.platform === 'win32';
      const useShell =
        options.shell !== undefined
          ? options.shell
          : isWin
          ? true
          : false;

      const finalArgs =
        isWin && useShell ? args.map((a) => this.quoteWinArg(a)) : args;

      const child = spawn(command, finalArgs, {
        cwd: effectiveCwd,
        env: mergedEnv,
        shell: useShell,
        windowsHide: true,
      });

      let timeoutTimer: NodeJS.Timeout | null = null;
      if (options.timeoutMs) {
        timeoutTimer = setTimeout(() => {
          if (!options.silent) {
            this.logStreamService.streamLog(
              tenantId,
              step,
              'stderr',
              `\r\n\x1b[31m[TIMEOUT]: Proceso cancelado después de ${options.timeoutMs}ms\x1b[0m\r\n`,
            );
          }
          child.kill('SIGTERM');
        }, options.timeoutMs);
      }

      child.stdout.on('data', (data: Buffer) => {
        const text = data.toString();
        stdoutBuffer += text;
        if (!options.silent) {
          this.logStreamService.streamLog(tenantId, step, 'stdout', text);
        }
      });

      child.stderr.on('data', (data: Buffer) => {
        const text = data.toString();
        stderrBuffer += text;
        if (!options.silent) {
          this.logStreamService.streamLog(tenantId, step, 'stderr', text);
        }
      });

      child.on('error', (err) => {
        if (timeoutTimer) clearTimeout(timeoutTimer);
        const errMsg = `\r\n\x1b[31m[ERROR AL INICIAR PROCESO]: ${err.message}\x1b[0m\r\n`;
        stderrBuffer += errMsg;
        if (!options.silent) {
          this.logStreamService.streamLog(tenantId, step, 'stderr', errMsg);
        }
        resolve({
          exitCode: 1,
          stdout: stdoutBuffer,
          stderr: stderrBuffer,
          durationMs: Date.now() - startTime,
        });
      });

      child.on('close', (code) => {
        if (timeoutTimer) clearTimeout(timeoutTimer);
        const durationMs = Date.now() - startTime;
        if (!options.silent) {
          const color = code === 0 ? '\x1b[32m' : '\x1b[31m';
          this.logStreamService.streamLog(
            tenantId,
            step,
            'system',
            `\r\n${color}>>> [FINALIZADO] Código: ${code} en ${durationMs}ms\x1b[0m\r\n`,
          );
        }

        resolve({
          exitCode: code ?? 0,
          stdout: stdoutBuffer,
          stderr: stderrBuffer,
          durationMs,
        });
      });
    });
  }
}
