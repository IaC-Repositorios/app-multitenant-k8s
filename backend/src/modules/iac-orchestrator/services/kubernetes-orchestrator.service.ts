import { Injectable, Logger } from '@nestjs/common';
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { Tenant } from '../../../database/entities/tenant.entity';
import { getInfrastructurePath } from '../../../common/utils/paths.util';
import { LogStreamService } from '../../realtime-terminal/services/log-stream.service';
import { ProcessRunnerService } from './process-runner.service';

export interface K8sServiceStatusItem {
  name: string;
  role: 'frontend' | 'backend';
  serviceType: string;
  clusterIp: string;
  externalEndpoint: string;
  port: number;
  targetPort: number;
  desiredReplicas: number;
  readyReplicas: number;
}

export interface K8sPodStatusItem {
  name: string;
  app: string;
  phase: string;
  ready: boolean;
  readyRatio: string;
  restarts: number;
  nodeName: string;
  podIp: string;
  createdAt: string;
}

export interface TenantK8sLiveStatus {
  namespace: string;
  clusterConnected: boolean;
  namespaceExists: boolean;
  loadBalancerUrl: string | null;
  services: K8sServiceStatusItem[];
  pods: K8sPodStatusItem[];
  checkedAt: string;
}

@Injectable()
export class KubernetesOrchestratorService {
  private readonly logger = new Logger(KubernetesOrchestratorService.name);

  constructor(
    private readonly processRunner: ProcessRunnerService,
    private readonly logStreamService: LogStreamService,
  ) {}

  getTenantRenderDir(slug: string): string {
    return path.join(os.tmpdir(), 'entradasya-tenants', slug, 'k8s');
  }

  async ensureKubeconfig(tenantId: string, region: string, clusterName: string): Promise<boolean> {
    const step = 'EKS Auth - Update Kubeconfig';
    const res = await this.processRunner.run(
      tenantId,
      step,
      'aws',
      ['eks', 'update-kubeconfig', '--region', region, '--name', clusterName],
      { shell: false, timeoutMs: 30000 },
    );
    return res.exitCode === 0;
  }

  async detectCoreDnsIp(tenantId: string): Promise<string> {
    const res = await this.processRunner.run(
      tenantId,
      'K8s Discovery - CoreDNS IP',
      'kubectl',
      ['get', 'svc', 'kube-dns', '-n', 'kube-system', '-o', 'jsonpath={.spec.clusterIP}'],
      { shell: false, silent: true, timeoutMs: 15000 },
    );
    const candidate = (res.stdout || '').trim().replace(/['"]/g, '');
    if (/^\d{1,3}(\.\d{1,3}){3}$/.test(candidate)) {
      return candidate;
    }
    return '10.100.0.10';
  }

  async renderManifests(tenant: Tenant, corednsIp: string): Promise<string> {
    const step = 'Paso 1 - Renderizado de Manifiestos YAML';
    const templateDir = getInfrastructurePath('kubernetes', 'entradasya');
    const renderDir = this.getTenantRenderDir(tenant.slug);

    fs.mkdirSync(renderDir, { recursive: true });

    const jwtSecret = crypto.randomBytes(32).toString('hex');
    const internalApiKey = crypto.randomBytes(32).toString('hex');

    const files = fs
      .readdirSync(templateDir)
      .filter((f) => f.endsWith('.yaml') || f.endsWith('.yml'))
      .sort();

    for (const file of files) {
      let content = fs.readFileSync(path.join(templateDir, file), 'utf8');
      content = content
        .replace(/\{\{TENANT_SLUG\}\}/g, tenant.slug)
        .replace(/\{\{DOCKERHUB_USER\}\}/g, tenant.dockerHubUser)
        .replace(/\{\{IMAGE_TAG\}\}/g, tenant.imageTag)
        .replace(/\{\{JWT_SECRET\}\}/g, jwtSecret)
        .replace(/\{\{INTERNAL_API_KEY\}\}/g, internalApiKey)
        .replace(/\{\{COREDNS_IP\}\}/g, corednsIp);

      if (file.startsWith('02-frontend-web') && tenant.webReplicas) {
        content = content.replace(/replicas:\s*2/, `replicas: ${tenant.webReplicas}`);
      }

      fs.writeFileSync(path.join(renderDir, file), content, 'utf8');
    }

    this.logStreamService.streamLog(
      tenant.id,
      step,
      'stdout',
      `\x1b[32m✓ ${files.length} manifiestos renderizados en ${renderDir}\x1b[0m\r\n` +
        `  • Namespace: tenant-${tenant.slug}\r\n` +
        `  • CoreDNS IP inyectada en ConfigMap Nginx: ${corednsIp}\r\n` +
        `  • Secretos efímeros generados: JWT_SECRET (256-bit) e INTERNAL_API_KEY (256-bit)\r\n` +
        `  • Réplicas declaradas: 7 Backends x1 (in-memory) + Web Frontend x${tenant.webReplicas || 2}\r\n`,
    );

    return renderDir;
  }

  async applyManifests(tenant: Tenant, renderDir: string): Promise<{ success: boolean; output: string; durationMs: number }> {
    const step = 'Paso 4 - Despliegue Declarativo en AWS EKS';
    const res = await this.processRunner.run(
      tenant.id,
      step,
      'kubectl',
      ['apply', '-f', renderDir],
      { shell: false, timeoutMs: 90000 },
    );

    return {
      success: res.exitCode === 0,
      output: `${res.stdout}\n${res.stderr}`.trim(),
      durationMs: res.durationMs,
    };
  }

  async waitForRolloutAndLoadBalancer(
    tenant: Tenant,
  ): Promise<{ hostname: string; url: string }> {
    const step = 'Paso 5 - Rollout & AWS LoadBalancer (:80)';
    const ns = `tenant-${tenant.slug}`;

    this.logStreamService.streamLog(
      tenant.id,
      step,
      'system',
      `\r\n\x1b[36m[Rollout] Esperando disponibilidad de Pods en Namespace '${ns}'...\x1b[0m\r\n`,
    );

    const rolloutWeb = await this.processRunner.run(
      tenant.id,
      step,
      'kubectl',
      ['rollout', 'status', 'deployment/web', '-n', ns, '--timeout=180s'],
      { shell: false, timeoutMs: 195000 },
    );

    if (rolloutWeb.exitCode !== 0) {
      throw new Error(`El Deployment 'web' no alcanzó estado Ready a tiempo: ${rolloutWeb.stderr}`);
    }

    await this.processRunner.run(
      tenant.id,
      step,
      'kubectl',
      ['rollout', 'status', 'deployment/auth', '-n', ns, '--timeout=120s'],
      { shell: false, timeoutMs: 130000 },
    );

    this.logStreamService.streamLog(
      tenant.id,
      step,
      'system',
      `\r\n\x1b[36m[AWS Cloud Controller] Consultando asignación de DNS/IP pública para Service 'web' (LoadBalancer :80)...\x1b[0m\r\n`,
    );

    const maxAttempts = 30;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      const svcRes = await this.processRunner.run(
        tenant.id,
        step,
        'kubectl',
        ['get', 'svc', 'web', '-n', ns, '-o', 'json'],
        { shell: false, silent: true, timeoutMs: 15000 },
      );

      if (svcRes.exitCode === 0 && svcRes.stdout.trim()) {
        try {
          const parsed = JSON.parse(svcRes.stdout);
          const ingress = parsed?.status?.loadBalancer?.ingress?.[0];
          const endpoint = ingress?.hostname || ingress?.ip;
          if (endpoint) {
            const url = `http://${endpoint}`;
            this.logStreamService.streamLog(
              tenant.id,
              step,
              'stdout',
              `\x1b[32m✓ AWS LoadBalancer aprovisionado: ${url} (Puerto 80 -> targetPort 8080)\x1b[0m\r\n`,
            );
            return { hostname: endpoint, url };
          }
        } catch {}
      }

      if (attempt === 1 || attempt % 3 === 0) {
        this.logStreamService.streamLog(
          tenant.id,
          step,
          'stdout',
          `  [${attempt}/${maxAttempts}] EXTERNAL-IP en estado <pending>, esperando a AWS ELB...\r\n`,
        );
      }

      await new Promise((r) => setTimeout(r, 6000));
    }

    throw new Error('Tiempo agotado (180s) esperando que AWS asigne el hostname del LoadBalancer.');
  }

  async scaleTenantWorkloads(tenant: Tenant, action: 'stop' | 'start'): Promise<void> {
    const ns = `tenant-${tenant.slug}`;
    const step =
      action === 'stop'
        ? 'K8sReplicaControl - Escalar Pods a 0 (Pausa)'
        : 'K8sReplicaControl - Restaurar Réplicas Activas';

    await this.ensureKubeconfig(tenant.id, tenant.awsRegion, tenant.clusterName);

    if (action === 'stop') {
      const res = await this.processRunner.run(
        tenant.id,
        step,
        'kubectl',
        ['scale', 'deployment', '--all', '--replicas=0', '-n', ns],
        { shell: false, timeoutMs: 45000 },
      );
      if (res.exitCode !== 0) {
        throw new Error(`No se pudieron escalar a 0 los Deployments en ${ns}: ${res.stderr}`);
      }
      return;
    }

    const resBackends = await this.processRunner.run(
      tenant.id,
      step,
      'kubectl',
      [
        'scale',
        'deployment',
        'auth',
        'events',
        'orders',
        'payments',
        'tickets',
        'notifications',
        'checkin',
        '--replicas=1',
        '-n',
        ns,
      ],
      { shell: false, timeoutMs: 45000 },
    );
    if (resBackends.exitCode !== 0) {
      throw new Error(`Error al restaurar backends en ${ns}: ${resBackends.stderr}`);
    }

    const webTarget = tenant.webReplicas || 2;
    const resWeb = await this.processRunner.run(
      tenant.id,
      step,
      'kubectl',
      ['scale', 'deployment', 'web', `--replicas=${webTarget}`, '-n', ns],
      { shell: false, timeoutMs: 45000 },
    );
    if (resWeb.exitCode !== 0) {
      throw new Error(`Error al restaurar deployment/web en ${ns}: ${resWeb.stderr}`);
    }

    await this.processRunner.run(
      tenant.id,
      step,
      'kubectl',
      ['rollout', 'status', 'deployment/web', '-n', ns, '--timeout=120s'],
      { shell: false, timeoutMs: 130000 },
    );
  }

  async destroyTenantNamespace(tenant: Tenant): Promise<void> {
    const step = 'K8s Teardown - Eliminar Namespace & AWS LoadBalancer';
    const ns = `tenant-${tenant.slug}`;

    await this.ensureKubeconfig(tenant.id, tenant.awsRegion, tenant.clusterName);

    const res = await this.processRunner.run(
      tenant.id,
      step,
      'kubectl',
      ['delete', 'namespace', ns, '--ignore-not-found=true', '--wait=true', '--timeout=240s'],
      { shell: false, timeoutMs: 250000 },
    );

    if (res.exitCode !== 0) {
      throw new Error(`Error eliminando el namespace ${ns}: ${res.stderr}`);
    }

    const renderDir = path.join(os.tmpdir(), 'entradasya-tenants', tenant.slug);
    if (fs.existsSync(renderDir)) {
      fs.rmSync(renderDir, { recursive: true, force: true });
    }
  }

  async deletePodForSelfHealing(tenant: Tenant, podName: string): Promise<{ deletedPod: string }> {
    if (!/^[a-z0-9-]+$/.test(podName)) {
      throw new Error('Nombre de Pod inválido');
    }
    const ns = `tenant-${tenant.slug}`;
    const step = 'Demo Self-Healing - Eliminar Pod Efímero';

    this.logStreamService.streamLog(
      tenant.id,
      step,
      'system',
      `\r\n\x1b[33m[Self-Healing Test] Eliminando manualmente el Pod '${podName}' en '${ns}' para demostrar autorrecuperación del Deployment...\x1b[0m\r\n`,
    );

    const res = await this.processRunner.run(
      tenant.id,
      step,
      'kubectl',
      ['delete', 'pod', podName, '-n', ns, '--wait=false'],
      { shell: false, timeoutMs: 20000 },
    );

    if (res.exitCode !== 0) {
      throw new Error(`No se pudo eliminar el Pod ${podName}: ${res.stderr}`);
    }

    this.logStreamService.streamLog(
      tenant.id,
      step,
      'stdout',
      `\x1b[32m✓ Pod '${podName}' eliminado. El ReplicaSet de Kubernetes está creando un reemplazo idéntico automáticamente.\x1b[0m\r\n`,
    );

    return { deletedPod: podName };
  }

  async getTenantK8sStatus(tenant: Tenant): Promise<TenantK8sLiveStatus> {
    const ns = `tenant-${tenant.slug}`;
    const checkedAt = new Date().toISOString();

    const nsRes = await this.processRunner.run(
      tenant.id,
      'K8s Status Check',
      'kubectl',
      ['get', 'ns', ns, '-o', 'json'],
      { shell: false, silent: true, timeoutMs: 10000 },
    );

    if (nsRes.exitCode !== 0) {
      const clusterDown =
        nsRes.stderr.includes('Unable to connect') ||
        nsRes.stderr.includes('dial tcp') ||
        nsRes.stderr.includes('configuration') ||
        nsRes.stderr.includes('credentials');
      return {
        namespace: ns,
        clusterConnected: !clusterDown,
        namespaceExists: false,
        loadBalancerUrl: tenant.frontendUrl || null,
        services: [],
        pods: [],
        checkedAt,
      };
    }

    const [svcRes, depRes, podRes] = await Promise.all([
      this.processRunner.run(
        tenant.id,
        'K8s Services',
        'kubectl',
        ['get', 'svc', '-n', ns, '-o', 'json'],
        { shell: false, silent: true, timeoutMs: 12000 },
      ),
      this.processRunner.run(
        tenant.id,
        'K8s Deployments',
        'kubectl',
        ['get', 'deployments', '-n', ns, '-o', 'json'],
        { shell: false, silent: true, timeoutMs: 12000 },
      ),
      this.processRunner.run(
        tenant.id,
        'K8s Pods',
        'kubectl',
        ['get', 'pods', '-n', ns, '-o', 'json'],
        { shell: false, silent: true, timeoutMs: 12000 },
      ),
    ]);

    const depMap = new Map<string, { desired: number; ready: number }>();
    try {
      const depJson = JSON.parse(depRes.stdout || '{}');
      for (const item of depJson.items || []) {
        depMap.set(item.metadata?.name, {
          desired: Number(item.spec?.replicas ?? 0),
          ready: Number(item.status?.readyReplicas ?? 0),
        });
      }
    } catch {}

    const services: K8sServiceStatusItem[] = [];
    let liveLbUrl: string | null = tenant.frontendUrl || null;

    try {
      const svcJson = JSON.parse(svcRes.stdout || '{}');
      for (const item of svcJson.items || []) {
        const name = item.metadata?.name || 'unknown';
        const svcType = item.spec?.type || 'ClusterIP';
        const portObj = item.spec?.ports?.[0] || {};
        const ingress = item.status?.loadBalancer?.ingress?.[0];
        const ext = ingress?.hostname || ingress?.ip || '<none>';
        if (name === 'web' && ext !== '<none>') {
          liveLbUrl = `http://${ext}`;
        }
        const depInfo = depMap.get(name) || { desired: 0, ready: 0 };
        services.push({
          name,
          role: name === 'web' ? 'frontend' : 'backend',
          serviceType: svcType,
          clusterIp: item.spec?.clusterIP || '-',
          externalEndpoint: ext,
          port: Number(portObj.port || 0),
          targetPort: Number(portObj.targetPort || 0),
          desiredReplicas: depInfo.desired,
          readyReplicas: depInfo.ready,
        });
      }
    } catch {}

    services.sort((a, b) => {
      if (a.name === 'web') return -1;
      if (b.name === 'web') return 1;
      return a.port - b.port;
    });

    const pods: K8sPodStatusItem[] = [];
    try {
      const podJson = JSON.parse(podRes.stdout || '{}');
      for (const item of podJson.items || []) {
        const statuses = item.status?.containerStatuses || [];
        const total = statuses.length || (item.spec?.containers?.length ?? 1);
        const readyCount = statuses.filter((c: any) => c.ready).length;
        const restarts = statuses.reduce((acc: number, c: any) => acc + Number(c.restartCount || 0), 0);
        const deletionTs = item.metadata?.deletionTimestamp;
        pods.push({
          name: item.metadata?.name || 'pod',
          app: item.metadata?.labels?.app || '-',
          phase: deletionTs ? 'Terminating' : item.status?.phase || 'Unknown',
          ready: !deletionTs && readyCount === total && total > 0,
          readyRatio: `${readyCount}/${total}`,
          restarts,
          nodeName: item.spec?.nodeName || '-',
          podIp: item.status?.podIP || '-',
          createdAt: item.metadata?.creationTimestamp || '',
        });
      }
    } catch {}

    return {
      namespace: ns,
      clusterConnected: true,
      namespaceExists: true,
      loadBalancerUrl: liveLbUrl,
      services,
      pods,
      checkedAt,
    };
  }
}
