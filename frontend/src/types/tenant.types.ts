export type TenantStatus =
  | 'DRAFT'
  | 'RENDERING'
  | 'VALIDATING'
  | 'VERIFYING_SIGNATURES'
  | 'DEPLOYING'
  | 'WAITING_LB'
  | 'ACTIVE'
  | 'STOPPED'
  | 'ERROR'
  | 'DESTROYING'
  | 'DESTROYED';

export type Environment = 'development' | 'staging' | 'production';

export interface Tenant {
  id: string;
  name: string;
  slug: string;
  namespace: string;
  adminEmail?: string;
  environment: Environment;
  awsRegion: string;
  clusterName: string;
  dockerHubUser: string;
  imageTag: string;
  webReplicas: number;
  cosignVerified: boolean;
  checkovPassed: boolean;
  corednsIp?: string;
  loadBalancerHostname?: string;
  frontendUrl?: string;
  status: TenantStatus;
  progress: number;
  errorMessage?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateTenantPayload {
  name: string;
  slug: string;
  adminEmail?: string;
  environment?: Environment;
  awsRegion?: string;
  clusterName?: string;
  dockerHubUser?: string;
  imageTag?: string;
  webReplicas?: number;
}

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

export interface EksNodeInfo {
  name: string;
  status: string;
  instanceType: string;
  zone: string;
  kubeletVersion: string;
  internalIp: string;
  maxPods: string;
}

export interface EksClusterStatus {
  clusterName: string;
  awsRegion: string;
  status:
    | 'NOT_CREATED'
    | 'CREATING'
    | 'ACTIVE'
    | 'DELETING'
    | 'FAILED'
    | 'PROVISIONING_IAC'
    | 'DESTROYING_IAC';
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
