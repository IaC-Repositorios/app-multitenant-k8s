import {
  Injectable,
  ConflictException,
  NotFoundException,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  Tenant,
  TenantStatus,
  Environment,
} from '../../../database/entities/tenant.entity';
import { ExecutionLog } from '../../../database/entities/execution-log.entity';
import { SecurityAudit } from '../../../database/entities/security-audit.entity';
import { CreateTenantDto } from '../dto/create-tenant.dto';
import { LogStreamService } from '../../realtime-terminal/services/log-stream.service';
import {
  KubernetesOrchestratorService,
  TenantK8sLiveStatus,
} from '../../iac-orchestrator/services/kubernetes-orchestrator.service';
import { CheckovService } from '../../devsecops-scanner/services/checkov.service';
import { CosignService } from '../../devsecops-scanner/services/cosign.service';

@Injectable()
export class TenantsService {
  private readonly logger = new Logger(TenantsService.name);

  constructor(
    @InjectRepository(Tenant)
    private readonly tenantRepo: Repository<Tenant>,
    @InjectRepository(ExecutionLog)
    private readonly logRepo: Repository<ExecutionLog>,
    @InjectRepository(SecurityAudit)
    private readonly auditRepo: Repository<SecurityAudit>,
    private readonly logStreamService: LogStreamService,
    private readonly k8sOrchestrator: KubernetesOrchestratorService,
    private readonly checkovService: CheckovService,
    private readonly cosignService: CosignService,
  ) {}

  async isSlugAvailable(slug: string): Promise<boolean> {
    const count = await this.tenantRepo.count({ where: { slug } });
    return count === 0;
  }

  async findAll(): Promise<Tenant[]> {
    return this.tenantRepo.find({
      order: { createdAt: 'DESC' },
    });
  }

  async findOne(id: string): Promise<Tenant> {
    const tenant = await this.tenantRepo.findOne({
      where: { id },
      relations: ['executionLogs', 'securityAudits'],
    });
    if (!tenant) {
      throw new NotFoundException(`Tenant con id ${id} no encontrado`);
    }
    return tenant;
  }

  async create(dto: CreateTenantDto): Promise<Tenant> {
    const available = await this.isSlugAvailable(dto.slug);
    if (!available) {
      throw new ConflictException(`El slug '${dto.slug}' ya está en uso por otro tenant.`);
    }

    const awsRegion = dto.awsRegion || process.env.AWS_DEFAULT_REGION || 'us-east-2';
    const clusterName = dto.clusterName || process.env.EKS_CLUSTER_NAME || 'entradasya-eks-cluster';
    const dockerHubUser = dto.dockerHubUser || process.env.DOCKERHUB_USERNAME || 'usuario0091';
    const imageTag = dto.imageTag || process.env.DOCKERHUB_IMAGE_TAG || 'develop';

    const tenant = this.tenantRepo.create({
      name: dto.name,
      slug: dto.slug,
      namespace: `tenant-${dto.slug}`,
      adminEmail: dto.adminEmail || 'ops@entradasya.io',
      environment: dto.environment || Environment.PRODUCTION,
      awsRegion,
      clusterName,
      dockerHubUser,
      imageTag,
      webReplicas: dto.webReplicas || 2,
      cosignVerified: false,
      checkovPassed: false,
      status: TenantStatus.RENDERING,
      progress: 5,
    });

    const saved = await this.tenantRepo.save(tenant);

    setImmediate(() => {
      this.orchestrateEksDeployment(saved).catch((err) => {
        this.logger.error(`Error en pipeline EKS de tenant ${saved.slug}: ${err.message}`, err.stack);
      });
    });

    return saved;
  }

  private async orchestrateEksDeployment(tenant: Tenant): Promise<void> {
    const tenantId = tenant.id;
    const pipelineStart = Date.now();

    this.logStreamService.streamLog(
      tenantId,
      'EKS Pipeline Orchestrator',
      'system',
      `\r\n\x1b[35m======================================================================\r\n` +
        `DESPLIEGUE MULTI-TENANT ENTRADASYA EN AMAZON EKS (8 MICROSERVICIOS)\r\n` +
        `Tenant: ${tenant.name} | Namespace: ${tenant.namespace}\r\n` +
        `Clúster EKS: ${tenant.clusterName} (${tenant.awsRegion})\r\n` +
        `Registry: ${tenant.dockerHubUser}/entradasya-*:${tenant.imageTag}\r\n` +
        `======================================================================\x1b[0m\r\n`,
    );

    try {
      // =====================================================================
      // PASO 1: CONEXIÓN EKS + COREDNS + RENDERIZADO YAML (Progress: 15%)
      // =====================================================================
      await this.tenantRepo.update(tenantId, {
        status: TenantStatus.RENDERING,
        progress: 15,
        errorMessage: null,
      });
      this.logStreamService.streamStatus(
        tenantId,
        TenantStatus.RENDERING,
        15,
        '1/5 Renderizando Manifiestos YAML & Secretos',
      );

      const connected = await this.k8sOrchestrator.ensureKubeconfig(
        tenantId,
        tenant.awsRegion,
        tenant.clusterName,
      );
      if (!connected) {
        throw new Error(
          `No se pudo conectar con el clúster EKS '${tenant.clusterName}' en '${tenant.awsRegion}'. ` +
            `Asegúrate de aprovisionar primero el Clúster EKS Base.`,
        );
      }

      const corednsIp = await this.k8sOrchestrator.detectCoreDnsIp(tenantId);
      const renderDir = await this.k8sOrchestrator.renderManifests(tenant, corednsIp);

      await this.tenantRepo.update(tenantId, { corednsIp });
      await this.logRepo.save({
        tenantId,
        step: '1. Render YAML & CoreDNS Discovery',
        exitCode: 0,
        output: `Manifiestos renderizados en ${renderDir} (CoreDNS IP: ${corednsIp})`,
        durationMs: Date.now() - pipelineStart,
        status: 'SUCCESS',
      });

      // =====================================================================
      // PASO 2: AUDITORÍA DEVSECOPS KUBERNETES CON CHECKOV (Progress: 35%)
      // =====================================================================
      const step2Start = Date.now();
      await this.tenantRepo.update(tenantId, {
        status: TenantStatus.VALIDATING,
        progress: 35,
      });
      this.logStreamService.streamStatus(
        tenantId,
        TenantStatus.VALIDATING,
        35,
        '2/5 Escaneando Manifiestos K8s (Checkov)',
      );

      const checkovRes = await this.checkovService.scanDirectory(
        tenantId,
        renderDir,
        'kubernetes',
      );

      await this.auditRepo.save({
        tenantId,
        scannerName: checkovRes.scanner,
        target: `${tenant.namespace} (4 YAML templates)`,
        warnings: checkovRes.warnings,
        errors: checkovRes.errors,
        passed: checkovRes.passed,
        details: JSON.stringify(checkovRes.details),
      });

      await this.logRepo.save({
        tenantId,
        step: '2. Checkov Kubernetes Audit',
        exitCode: checkovRes.passed ? 0 : 1,
        output: checkovRes.output,
        durationMs: Date.now() - step2Start,
        status: checkovRes.passed ? 'SUCCESS' : 'FAILED',
      });

      if (!checkovRes.passed) {
        throw new Error(`Políticas críticas de seguridad Kubernetes rechazadas por Checkov.`);
      }

      await this.tenantRepo.update(tenantId, { checkovPassed: true });

      // =====================================================================
      // PASO 3: VERIFICACIÓN CRIPTOGRÁFICA COSIGN (8 IMÁGENES) (Progress: 55%)
      // =====================================================================
      const step3Start = Date.now();
      await this.tenantRepo.update(tenantId, {
        status: TenantStatus.VERIFYING_SIGNATURES,
        progress: 55,
      });
      this.logStreamService.streamStatus(
        tenantId,
        TenantStatus.VERIFYING_SIGNATURES,
        55,
        '3/5 Verificando Firmas Cosign (8 imágenes)',
      );

      const cosignRes = await this.cosignService.verifyAllImages(
        tenantId,
        tenant.dockerHubUser,
        tenant.imageTag,
      );

      await this.auditRepo.save({
        tenantId,
        scannerName: 'Cosign Signature Verifier',
        target: `${tenant.dockerHubUser}/entradasya-*:${tenant.imageTag} (8 imgs)`,
        warnings: 0,
        errors: cosignRes.passed ? 0 : 1,
        passed: cosignRes.passed,
        details: JSON.stringify(cosignRes),
      });

      await this.logRepo.save({
        tenantId,
        step: '3. Cosign Signature Verification (8 Images)',
        exitCode: cosignRes.passed ? 0 : 1,
        output: cosignRes.passed
          ? `8/8 firmas válidas: ${cosignRes.verifiedImages.join(', ')}`
          : `Fallo en ${cosignRes.failedImage}: ${cosignRes.errorOutput}`,
        durationMs: Date.now() - step3Start,
        status: cosignRes.passed ? 'SUCCESS' : 'FAILED',
      });

      if (!cosignRes.passed) {
        throw new Error(
          `Verificación Cosign abortada: firma inválida o ausente en ${cosignRes.failedImage}`,
        );
      }

      await this.tenantRepo.update(tenantId, { cosignVerified: true });

      // =====================================================================
      // PASO 4: APLICACIÓN DECLARATIVA EN EKS (NAMESPACE) (Progress: 75%)
      // =====================================================================
      await this.tenantRepo.update(tenantId, {
        status: TenantStatus.DEPLOYING,
        progress: 75,
      });
      this.logStreamService.streamStatus(
        tenantId,
        TenantStatus.DEPLOYING,
        75,
        `4/5 Aplicando Manifiestos en ${tenant.namespace}`,
      );

      const applyRes = await this.k8sOrchestrator.applyManifests(tenant, renderDir);

      await this.logRepo.save({
        tenantId,
        step: `4. kubectl apply (${tenant.namespace})`,
        exitCode: applyRes.success ? 0 : 1,
        output: applyRes.output,
        durationMs: applyRes.durationMs,
        status: applyRes.success ? 'SUCCESS' : 'FAILED',
      });

      if (!applyRes.success) {
        throw new Error(`Fallo en kubectl apply: ${applyRes.output}`);
      }

      // =====================================================================
      // PASO 5: ROLLOUT + AWS LOADBALANCER (:80) (Progress: 90% -> 100%)
      // =====================================================================
      const step5Start = Date.now();
      await this.tenantRepo.update(tenantId, {
        status: TenantStatus.WAITING_LB,
        progress: 90,
      });
      this.logStreamService.streamStatus(
        tenantId,
        TenantStatus.WAITING_LB,
        90,
        '5/5 Esperando Rollout & AWS LoadBalancer (:80)',
      );

      const lb = await this.k8sOrchestrator.waitForRolloutAndLoadBalancer(tenant);

      await this.logRepo.save({
        tenantId,
        step: '5. Rollout & AWS LoadBalancer Ready',
        exitCode: 0,
        output: `LoadBalancer activo en ${lb.url}`,
        durationMs: Date.now() - step5Start,
        status: 'SUCCESS',
      });

      await this.tenantRepo.update(tenantId, {
        loadBalancerHostname: lb.hostname,
        frontendUrl: lb.url,
        status: TenantStatus.ACTIVE,
        progress: 100,
        errorMessage: null,
      });

      this.logStreamService.streamStatus(
        tenantId,
        TenantStatus.ACTIVE,
        100,
        'EntradasYa Activo en AWS EKS',
      );
      this.logStreamService.streamLog(
        tenantId,
        'EKS Pipeline Orchestrator',
        'system',
        `\r\n\x1b[32m======================================================================\r\n` +
          `¡TENANT ENTRADASYA DESPLEGADO CON ÉXITO EN AMAZON EKS!\r\n` +
          `Namespace Aislado:  ${tenant.namespace}\r\n` +
          `Puerta Pública:     ${lb.url} (Service LoadBalancer :80 -> web:8080)\r\n` +
          `Backends Aislados:  7 Services ClusterIP + NetworkPolicy "Caja Cerrada"\r\n` +
          `Firmas Cosign:      8/8 imágenes verificadas criptográficamente ✓\r\n` +
          `======================================================================\x1b[0m\r\n`,
      );
    } catch (error: any) {
      this.logger.error(`Fallo en despliegue EKS para ${tenant.slug}: ${error.message}`);
      const current = await this.tenantRepo.findOne({ where: { id: tenantId } });
      const prog = current?.progress || 15;
      await this.tenantRepo.update(tenantId, {
        status: TenantStatus.ERROR,
        errorMessage: error.message,
      });
      this.logStreamService.streamStatus(
        tenantId,
        TenantStatus.ERROR,
        prog,
        'Error en despliegue EKS',
        error.message,
      );
      this.logStreamService.streamLog(
        tenantId,
        'EKS Pipeline Orchestrator',
        'stderr',
        `\r\n\x1b[31m[ERROR PIPELINE EKS]: ${error.message}\x1b[0m\r\n`,
      );
    }
  }

  async stop(id: string): Promise<Tenant> {
    const tenant = await this.findOne(id);
    this.logStreamService.streamLog(
      id,
      'K8s Replica Scaling',
      'system',
      `\r\n\x1b[33m>>> Pausando tenant '${tenant.slug}': escalando los 8 Deployments a replicas=0 en '${tenant.namespace}'...\x1b[0m\r\n`,
    );

    await this.k8sOrchestrator.scaleTenantWorkloads(tenant, 'stop');
    await this.tenantRepo.update(id, { status: TenantStatus.STOPPED });

    await this.logRepo.save({
      tenantId: id,
      step: 'Scale Down (replicas=0)',
      exitCode: 0,
      output: `Deployments en ${tenant.namespace} escalados a 0 réplicas.`,
      durationMs: 1500,
      status: 'SUCCESS',
    });

    this.logStreamService.streamStatus(id, TenantStatus.STOPPED, 100, 'Pods pausados (0 réplicas)');
    return this.findOne(id);
  }

  async start(id: string): Promise<Tenant> {
    const tenant = await this.findOne(id);
    this.logStreamService.streamLog(
      id,
      'K8s Replica Scaling',
      'system',
      `\r\n\x1b[32m>>> Reanudando tenant '${tenant.slug}': restaurando réplicas (7 backends x1, web x${tenant.webReplicas}) en '${tenant.namespace}'...\x1b[0m\r\n`,
    );

    await this.k8sOrchestrator.scaleTenantWorkloads(tenant, 'start');
    await this.tenantRepo.update(id, { status: TenantStatus.ACTIVE });

    await this.logRepo.save({
      tenantId: id,
      step: 'Scale Up (Restore Replicas)',
      exitCode: 0,
      output: `Deployments en ${tenant.namespace} restaurados y activos.`,
      durationMs: 2500,
      status: 'SUCCESS',
    });

    this.logStreamService.streamStatus(id, TenantStatus.ACTIVE, 100, 'Pods activos en EKS');
    return this.findOne(id);
  }

  async redeploy(id: string): Promise<Tenant> {
    await this.findOne(id);
    await this.tenantRepo.update(id, {
      status: TenantStatus.RENDERING,
      progress: 5,
      errorMessage: null,
    });
    const refreshed = await this.findOne(id);
    setImmediate(() => {
      this.orchestrateEksDeployment(refreshed).catch((err) => {
        this.logger.error(`Error en redeploy EKS: ${err.message}`, err.stack);
      });
    });
    return refreshed;
  }

  async destroy(id: string): Promise<{ success: boolean; message: string }> {
    const tenant = await this.findOne(id);
    await this.tenantRepo.update(id, { status: TenantStatus.DESTROYING });
    this.logStreamService.streamStatus(
      id,
      TenantStatus.DESTROYING,
      50,
      `Eliminando Namespace ${tenant.namespace} y AWS ELB...`,
    );

    setImmediate(async () => {
      try {
        await this.k8sOrchestrator.destroyTenantNamespace(tenant);
        await this.tenantRepo.update(id, {
          status: TenantStatus.DESTROYED,
          progress: 0,
          loadBalancerHostname: null,
          frontendUrl: null,
        });
        this.logStreamService.streamStatus(
          id,
          TenantStatus.DESTROYED,
          0,
          'Namespace y LoadBalancer eliminados',
        );
        this.logStreamService.streamLog(
          id,
          'K8s Teardown',
          'system',
          `\r\n\x1b[32m✓ Namespace '${tenant.namespace}', Pods, Secrets y AWS LoadBalancer eliminados por completo.\x1b[0m\r\n`,
        );
      } catch (err: any) {
        this.logger.error(`Error destruyendo namespace ${tenant.namespace}: ${err.message}`);
        await this.tenantRepo.update(id, {
          status: TenantStatus.ERROR,
          errorMessage: err.message,
        });
        this.logStreamService.streamStatus(
          id,
          TenantStatus.ERROR,
          50,
          'Error al eliminar Namespace',
          err.message,
        );
      }
    });

    return {
      success: true,
      message: `Eliminando Namespace '${tenant.namespace}' y liberando el AWS LoadBalancer...`,
    };
  }

  async purge(id: string): Promise<{ deleted: boolean }> {
    const tenant = await this.findOne(id);
    await this.tenantRepo.remove(tenant);
    return { deleted: true };
  }

  async getK8sStatus(id: string): Promise<TenantK8sLiveStatus> {
    const tenant = await this.findOne(id);
    const live = await this.k8sOrchestrator.getTenantK8sStatus(tenant);
    if (live.loadBalancerUrl && live.loadBalancerUrl !== tenant.frontendUrl) {
      const host = live.loadBalancerUrl.replace(/^https?:\/\//, '');
      await this.tenantRepo.update(id, {
        frontendUrl: live.loadBalancerUrl,
        loadBalancerHostname: host,
      });
    }
    return live;
  }

  async deletePodForSelfHealing(id: string, podName: string) {
    const tenant = await this.findOne(id);
    return this.k8sOrchestrator.deletePodForSelfHealing(tenant, podName);
  }
}
