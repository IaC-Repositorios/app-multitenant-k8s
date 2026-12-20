import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  OneToMany,
} from 'typeorm';
import { ExecutionLog } from './execution-log.entity';
import { SecurityAudit } from './security-audit.entity';

export enum TenantStatus {
  DRAFT = 'DRAFT',
  RENDERING = 'RENDERING',
  VALIDATING = 'VALIDATING',
  VERIFYING_SIGNATURES = 'VERIFYING_SIGNATURES',
  DEPLOYING = 'DEPLOYING',
  WAITING_LB = 'WAITING_LB',
  ACTIVE = 'ACTIVE',
  STOPPED = 'STOPPED',
  ERROR = 'ERROR',
  DESTROYING = 'DESTROYING',
  DESTROYED = 'DESTROYED',
}

export enum Environment {
  DEVELOPMENT = 'development',
  STAGING = 'staging',
  PRODUCTION = 'production',
}

@Entity('tenants')
export class Tenant {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 100 })
  name: string;

  @Column({ unique: true, length: 63 })
  slug: string;

  @Column({ length: 80 })
  namespace: string;

  @Column({ length: 150, nullable: true })
  adminEmail: string;

  @Column({
    type: 'varchar',
    length: 20,
    default: Environment.DEVELOPMENT,
  })
  environment: Environment;

  @Column({ length: 50, default: 'us-east-2' })
  awsRegion: string;

  @Column({ length: 100, default: 'entradasya-eks-cluster' })
  clusterName: string;

  @Column({ length: 100, default: 'usuario0091' })
  dockerHubUser: string;

  @Column({ length: 60, default: 'develop' })
  imageTag: string;

  @Column({ type: 'int', default: 2 })
  webReplicas: number;

  @Column({ type: 'boolean', default: false })
  cosignVerified: boolean;

  @Column({ type: 'boolean', default: false })
  checkovPassed: boolean;

  @Column({ type: 'varchar', length: 50, nullable: true })
  corednsIp: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  loadBalancerHostname: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  frontendUrl: string;

  @Column({
    type: 'varchar',
    length: 30,
    default: TenantStatus.DRAFT,
  })
  status: TenantStatus;

  @Column({ type: 'int', default: 0 })
  progress: number;

  @Column({ type: 'text', nullable: true })
  errorMessage: string;

  @OneToMany(() => ExecutionLog, (log) => log.tenant, { cascade: true })
  executionLogs: ExecutionLog[];

  @OneToMany(() => SecurityAudit, (audit) => audit.tenant, { cascade: true })
  securityAudits: SecurityAudit[];

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
