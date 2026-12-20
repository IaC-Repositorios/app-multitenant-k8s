import { Injectable } from '@nestjs/common';
import { execSync } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import { getInfrastructurePath } from '../../../common/utils/paths.util';
import { ProcessRunnerService } from '../../iac-orchestrator/services/process-runner.service';
import { LogStreamService } from '../../realtime-terminal/services/log-stream.service';

export const ENTRADASYA_SERVICES = [
  'entradasya-auth',
  'entradasya-events',
  'entradasya-orders',
  'entradasya-payments',
  'entradasya-tickets',
  'entradasya-notifications',
  'entradasya-checkin',
  'entradasya-frontend',
] as const;

export interface CosignVerificationSummary {
  passed: boolean;
  verifiedImages: string[];
  failedImage?: string;
  errorOutput?: string;
}

@Injectable()
export class CosignService {
  constructor(
    private readonly processRunner: ProcessRunnerService,
    private readonly logStreamService: LogStreamService,
  ) {}

  private hasNativeCosign(): boolean {
    try {
      execSync(process.platform === 'win32' ? 'where cosign' : 'command -v cosign', {
        stdio: 'ignore',
      });
      return true;
    } catch {
      return false;
    }
  }

  async verifyAllImages(
    tenantId: string,
    dockerHubUser: string,
    imageTag: string,
  ): Promise<CosignVerificationSummary> {
    const step = 'DevSecOps - Cosign Image Signatures';
    const cosignDir = getInfrastructurePath('kubernetes', 'cosign');
    const pubKeyPath = path.join(cosignDir, 'cosign.pub');

    if (!fs.existsSync(pubKeyPath)) {
      const msg = `No se encontró la llave pública Cosign en: ${pubKeyPath}`;
      this.logStreamService.streamLog(tenantId, step, 'stderr', `\x1b[31m[ERROR COSIGN]: ${msg}\x1b[0m\r\n`);
      return { passed: false, verifiedImages: [], errorOutput: msg };
    }

    const useNative = this.hasNativeCosign();
    this.logStreamService.streamLog(
      tenantId,
      step,
      'system',
      `\r\n\x1b[36m[Cosign] Verificando firmas criptográficas de las ${ENTRADASYA_SERVICES.length} imágenes (${
        useNative ? 'CLI nativo' : 'Contenedor efímero ghcr.io/sigstore/cosign/cosign:latest'
      })...\x1b[0m\r\n`,
    );

    const verifiedImages: string[] = [];

    for (let i = 0; i < ENTRADASYA_SERVICES.length; i++) {
      const svc = ENTRADASYA_SERVICES[i];
      const imageRef = `${dockerHubUser}/${svc}:${imageTag}`;

      this.logStreamService.streamLog(
        tenantId,
        step,
        'stdout',
        `  [${i + 1}/${ENTRADASYA_SERVICES.length}] Verificando ${imageRef} ... `,
      );

      const res = useNative
        ? await this.processRunner.run(
            tenantId,
            step,
            'cosign',
            ['verify', '--key', pubKeyPath, imageRef],
            { silent: true, shell: false, timeoutMs: 90000 },
          )
        : await this.processRunner.run(
            tenantId,
            step,
            'docker',
            [
              'run',
              '--rm',
              '-v',
              `${cosignDir}:/keys:ro`,
              'ghcr.io/sigstore/cosign/cosign:latest',
              'verify',
              '--key',
              '/keys/cosign.pub',
              imageRef,
            ],
            { silent: true, shell: false, timeoutMs: 120000 },
          );

      if (res.exitCode !== 0) {
        this.logStreamService.streamLog(
          tenantId,
          step,
          'stderr',
          `\x1b[31mFALLÓ ✗\x1b[0m\r\n\x1b[31m[BLOQUEADO]: Firma inválida o ausente para ${imageRef}\r\n${res.stderr}\x1b[0m\r\n`,
        );
        return {
          passed: false,
          verifiedImages,
          failedImage: imageRef,
          errorOutput: res.stderr || res.stdout,
        };
      }

      verifiedImages.push(imageRef);
      this.logStreamService.streamLog(
        tenantId,
        step,
        'stdout',
        `\x1b[32mFIRMA VÁLIDA ✓\x1b[0m\r\n`,
      );
    }

    this.logStreamService.streamLog(
      tenantId,
      step,
      'system',
      `\x1b[32m✓ Las ${verifiedImages.length}/8 imágenes de EntradasYa fueron autenticadas criptográficamente con cosign.pub.\x1b[0m\r\n`,
    );

    return {
      passed: true,
      verifiedImages,
    };
  }
}
