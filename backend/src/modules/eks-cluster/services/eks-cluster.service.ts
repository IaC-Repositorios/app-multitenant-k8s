import { Injectable, ConflictException, Logger } from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';
import { getInfrastructurePath } from '../../../common/utils/paths.util';
import { ProcessRunnerService } from '../../iac-orchestrator/services/process-runner.service';
import { CheckovService } from '../../devsecops-scanner/services/checkov.service';
import { LogStreamService } from '../../realtime-terminal/services/log-stream.service';

export const EKS_CLUSTER_STREAM_ID = 'eks-cluster';

export interface EksNodeInfo {
  name: string;
  status: string;
  instanceType: string;
  zone: string;
  kubeletVersion: string;
  internalIp: string;
  maxPods: string;
}

export interface EksClusterStatusResponse {
  clusterName: string;
  awsRegion: string;
  status: 'NOT_CREATED' | 'CREATING' | 'ACTIVE' | 'DELETING' | 'FAILED' | 'PROVISIONING_IAC' | 'DESTROYING_IAC';
  operationInProgress: boolean;
  endpoint: string | null;
  kubernetesVersion: string | null;
  serviceIpv4Cidr: string | null;
  corednsIp: string | null;
  kubectlConnected: boolean;
  terraformStateExists: boolean;
  nodes: EksNodeInfo[];
  defaults: {
    awsRegion: string;
    clusterName: string;
    dockerHubUser: string;
    imageTag: string;
  };
  checkedAt: string;
}

@Injectable()
export class EksClusterService {
  private readonly logger = new Logger(EksClusterService.name);
  private currentOperation: 'PROVISIONING_IAC' | 'DESTROYING_IAC' | null = null;

  constructor(
    private readonly processRunner: ProcessRunnerService,
    private readonly checkovService: CheckovService,
    private readonly logStreamService: LogStreamService,
  ) {}

  getDefaults() {
    return {
      awsRegion: process.env.AWS_DEFAULT_REGION || 'us-east-2',
      clusterName: process.env.EKS_CLUSTER_NAME || 'entradasya-eks-cluster',
      dockerHubUser: process.env.DOCKERHUB_USERNAME || 'usuario0091',
      imageTag: process.env.DOCKERHUB_IMAGE_TAG || 'develop',
    };
  }

  private calculateCoreDnsIp(cidr?: string | null): string | null {
    if (!cidr) return null;
    const base = cidr.split('/')[0];
    const parts = base.split('.');
    if (parts.length !== 4) return null;
    return `${parts[0]}.${parts[1]}.${parts[2]}.10`;
  }

  async getClusterStatus(regionParam?: string, clusterNameParam?: string): Promise<EksClusterStatusResponse> {
    const defaults = this.getDefaults();
    const awsRegion = regionParam || defaults.awsRegion;
    const clusterName = clusterNameParam || defaults.clusterName;
    const infraDir = getInfrastructurePath('aws', 'opentofu-eks');
    const terraformStateExists = fs.existsSync(path.join(infraDir, 'terraform.tfstate'));

    let awsStatus: EksClusterStatusResponse['status'] = 'NOT_CREATED';
    let endpoint: string | null = null;
    let kubernetesVersion: string | null = null;
    let serviceIpv4Cidr: string | null = null;

    const descRes = await this.processRunner.run(
      EKS_CLUSTER_STREAM_ID,
      'EKS Describe',
      'aws',
      ['eks', 'describe-cluster', '--region', awsRegion, '--name', clusterName, '--output', 'json'],
      { shell: false, silent: true, timeoutMs: 12000 },
    );

    if (descRes.exitCode === 0 && descRes.stdout.trim()) {
      try {
        const parsed = JSON.parse(descRes.stdout);
        const c = parsed.cluster;
        if (c) {
          awsStatus = c.status || 'ACTIVE';
          endpoint = c.endpoint || null;
          kubernetesVersion = c.version || null;
          serviceIpv4Cidr = c.kubernetesNetworkConfig?.serviceIpv4Cidr || null;
        }
      } catch {}
    }

    if (this.currentOperation) {
      awsStatus = this.currentOperation;
    }

    let kubectlConnected = false;
    const nodes: EksNodeInfo[] = [];

    if (awsStatus === 'ACTIVE') {
      const nodesRes = await this.processRunner.run(
        EKS_CLUSTER_STREAM_ID,
        'K8s Get Nodes',
        'kubectl',
        ['get', 'nodes', '-o', 'json'],
        { shell: false, silent: true, timeoutMs: 10000 },
      );

      if (nodesRes.exitCode === 0 && nodesRes.stdout.trim()) {
        try {
          const parsed = JSON.parse(nodesRes.stdout);
          kubectlConnected = true;
          for (const n of parsed.items || []) {
            const labels = n.metadata?.labels || {};
            const readyCond = (n.status?.conditions || []).find((c: any) => c.type === 'Ready');
            const internalAddr = (n.status?.addresses || []).find((a: any) => a.type === 'InternalIP');
            nodes.push({
              name: n.metadata?.name || 'node',
              status: readyCond?.status === 'True' ? 'Ready' : 'NotReady',
              instanceType:
                labels['node.kubernetes.io/instance-type'] ||
                labels['beta.kubernetes.io/instance-type'] ||
                't3.small',
              zone:
                labels['topology.kubernetes.io/zone'] ||
                labels['failure-domain.beta.kubernetes.io/zone'] ||
                awsRegion,
              kubeletVersion: n.status?.nodeInfo?.kubeletVersion || '-',
              internalIp: internalAddr?.address || '-',
              maxPods: n.status?.allocatable?.pods || n.status?.capacity?.pods || '-',
            });
          }
        } catch {}
      }
    }

    return {
      clusterName,
      awsRegion,
      status: awsStatus,
      operationInProgress: this.currentOperation !== null,
      endpoint,
      kubernetesVersion,
      serviceIpv4Cidr,
      corednsIp: this.calculateCoreDnsIp(serviceIpv4Cidr),
      kubectlConnected,
      terraformStateExists,
      nodes,
      defaults,
      checkedAt: new Date().toISOString(),
    };
  }

  async connectKubeconfig(awsRegion?: string, clusterName?: string) {
    const defaults = this.getDefaults();
    const region = awsRegion || defaults.awsRegion;
    const name = clusterName || defaults.clusterName;

    const res = await this.processRunner.run(
      EKS_CLUSTER_STREAM_ID,
      'AWS EKS Connect',
      'aws',
      ['eks', 'update-kubeconfig', '--region', region, '--name', name],
      { shell: false, timeoutMs: 25000 },
    );

    if (res.exitCode !== 0) {
      throw new Error(`No se pudo conectar kubeconfig a ${name} (${region}): ${res.stderr}`);
    }

    await this.processRunner.run(
      EKS_CLUSTER_STREAM_ID,
      'K8s Nodes Check',
      'kubectl',
      ['get', 'nodes', '-o', 'wide'],
      { shell: false, timeoutMs: 15000 },
    );

    return this.getClusterStatus(region, name);
  }

  async startProvision(awsRegion?: string, clusterName?: string) {
    if (this.currentOperation) {
      throw new ConflictException(`Ya hay una operación de clúster en curso: ${this.currentOperation}`);
    }

    const defaults = this.getDefaults();
    const region = awsRegion || defaults.awsRegion;
    const name = clusterName || defaults.clusterName;
    const infraDir = getInfrastructurePath('aws', 'opentofu-eks');

    this.currentOperation = 'PROVISIONING_IAC';

    setImmediate(async () => {
      try {
        this.logStreamService.streamLog(
          EKS_CLUSTER_STREAM_ID,
          'OpenTofu EKS Provisioner',
          'system',
          `\r\n\x1b[35m======================================================================\r\n` +
            `APROVISIONANDO CLÚSTER BASE AWS EKS CON OPENTOFU\r\n` +
            `Clúster: ${name} | Región: ${region} | K8s: 1.36 | Nodos: 2x t3.small FreeTier (Prefix Delegation 110 pods/nodo)\r\n` +
            `======================================================================\x1b[0m\r\n`,
        );

        const initRes = await this.processRunner.run(
          EKS_CLUSTER_STREAM_ID,
          'OpenTofu Init',
          'tofu',
          ['init', '-no-color'],
          { cwd: infraDir, shell: false, timeoutMs: 180000 },
        );
        if (initRes.exitCode !== 0) throw new Error('Fallo en tofu init');

        const valRes = await this.processRunner.run(
          EKS_CLUSTER_STREAM_ID,
          'OpenTofu Validate',
          'tofu',
          ['validate', '-no-color'],
          { cwd: infraDir, shell: false, timeoutMs: 60000 },
        );
        if (valRes.exitCode !== 0) throw new Error('Fallo en tofu validate');

        await this.checkovService.scanDirectory(EKS_CLUSTER_STREAM_ID, infraDir, 'terraform');

        const applyRes = await this.processRunner.run(
          EKS_CLUSTER_STREAM_ID,
          'OpenTofu Apply EKS',
          'tofu',
          [
            'apply',
            '-auto-approve',
            '-no-color',
            `-var=aws_region=${region}`,
            `-var=cluster_name=${name}`,
          ],
          { cwd: infraDir, shell: false, timeoutMs: 1800000 },
        );
        if (applyRes.exitCode !== 0) throw new Error('Fallo en tofu apply del clúster EKS');

        await this.connectKubeconfig(region, name);

        this.logStreamService.streamLog(
          EKS_CLUSTER_STREAM_ID,
          'OpenTofu EKS Provisioner',
          'system',
          `\r\n\x1b[32m======================================================================\r\n` +
            `¡CLÚSTER BASE AWS EKS ACTIVO Y VINCULADO CON KUBECTL!\r\n` +
            `Ya puedes desplegar tenants aislados de EntradasYa desde '+ Nuevo Tenant'.\r\n` +
            `======================================================================\x1b[0m\r\n`,
        );
      } catch (err: any) {
        this.logger.error(`EKS provision error: ${err.message}`);
        this.logStreamService.streamLog(
          EKS_CLUSTER_STREAM_ID,
          'OpenTofu EKS Provisioner',
          'stderr',
          `\r\n\x1b[31m[ERROR APROVISIONAMIENTO EKS]: ${err.message}\x1b[0m\r\n`,
        );
      } finally {
        this.currentOperation = null;
      }
    });

    return {
      started: true,
      streamId: EKS_CLUSTER_STREAM_ID,
      clusterName: name,
      awsRegion: region,
      message: 'Aprovisionamiento OpenTofu iniciado en segundo plano (duración estimada en AWS: 12-15 min).',
    };
  }

  async startDestroy(awsRegion?: string, clusterName?: string) {
    if (this.currentOperation) {
      throw new ConflictException(`Ya hay una operación de clúster en curso: ${this.currentOperation}`);
    }

    const defaults = this.getDefaults();
    const region = awsRegion || defaults.awsRegion;
    const name = clusterName || defaults.clusterName;
    const infraDir = getInfrastructurePath('aws', 'opentofu-eks');

    this.currentOperation = 'DESTROYING_IAC';

    setImmediate(async () => {
      try {
        this.logStreamService.streamLog(
          EKS_CLUSTER_STREAM_ID,
          'OpenTofu EKS Teardown',
          'system',
          `\r\n\x1b[33m======================================================================\r\n` +
            `INICIANDO DESTRUCCIÓN SEGURA DEL CLÚSTER BASE AWS EKS (${name})\r\n` +
            `Paso previo: liberando Namespaces de tenants y AWS LoadBalancers...\r\n` +
            `======================================================================\x1b[0m\r\n`,
        );

        const kubeRes = await this.processRunner.run(
          EKS_CLUSTER_STREAM_ID,
          'EKS Connect Pre-Cleanup',
          'aws',
          ['eks', 'update-kubeconfig', '--region', region, '--name', name],
          { shell: false, silent: true, timeoutMs: 20000 },
        );

        if (kubeRes.exitCode === 0) {
          const nsRes = await this.processRunner.run(
            EKS_CLUSTER_STREAM_ID,
            'K8s Tenant Namespaces',
            'kubectl',
            [
              'get',
              'ns',
              '-l',
              'app.kubernetes.io/managed-by=app-multitenant',
              '-o',
              'jsonpath={.items[*].metadata.name}',
            ],
            { shell: false, silent: true, timeoutMs: 15000 },
          );
          const namespaces = (nsRes.stdout || '')
            .trim()
            .split(/\s+/)
            .filter(Boolean);

          if (namespaces.length > 0) {
            for (const ns of namespaces) {
              await this.processRunner.run(
                EKS_CLUSTER_STREAM_ID,
                'K8s Pre-Teardown ELB',
                'kubectl',
                ['delete', 'namespace', ns, '--wait=true', '--timeout=180s'],
                { shell: false, timeoutMs: 200000 },
              );
            }
            this.logStreamService.streamLog(
              EKS_CLUSTER_STREAM_ID,
              'K8s Pre-Teardown ELB',
              'stdout',
              `Esperando 25s para que AWS libere las ENIs y Security Groups de los LoadBalancers...\r\n`,
            );
            await new Promise((r) => setTimeout(r, 25000));
          }
        }

        const destroyRes = await this.processRunner.run(
          EKS_CLUSTER_STREAM_ID,
          'OpenTofu Destroy EKS',
          'tofu',
          [
            'destroy',
            '-auto-approve',
            '-no-color',
            `-var=aws_region=${region}`,
            `-var=cluster_name=${name}`,
          ],
          { cwd: infraDir, shell: false, timeoutMs: 1800000 },
        );
        if (destroyRes.exitCode !== 0) throw new Error('Fallo en tofu destroy del clúster EKS');

        this.logStreamService.streamLog(
          EKS_CLUSTER_STREAM_ID,
          'OpenTofu EKS Teardown',
          'system',
          `\r\n\x1b[32m✓ Clúster EKS, Node Group, NAT Gateway y VPC eliminados sin costos residuales.\x1b[0m\r\n`,
        );
      } catch (err: any) {
        this.logger.error(`EKS destroy error: ${err.message}`);
        this.logStreamService.streamLog(
          EKS_CLUSTER_STREAM_ID,
          'OpenTofu EKS Teardown',
          'stderr',
          `\r\n\x1b[31m[ERROR DESTRUCCIÓN EKS]: ${err.message}\x1b[0m\r\n`,
        );
      } finally {
        this.currentOperation = null;
      }
    });

    return {
      started: true,
      streamId: EKS_CLUSTER_STREAM_ID,
      clusterName: name,
      awsRegion: region,
      message: 'Destrucción segura del clúster EKS iniciada en segundo plano.',
    };
  }
}
