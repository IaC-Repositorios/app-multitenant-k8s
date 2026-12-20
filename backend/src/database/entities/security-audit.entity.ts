import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Tenant } from './tenant.entity';

@Entity('security_audits')
export class SecurityAudit {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  tenantId: string;

  @ManyToOne(() => Tenant, (tenant) => tenant.securityAudits, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'tenantId' })
  tenant: Tenant;

  @Column({ length: 50 })
  scannerName: string; // Checkov, TFLint, cfn-lint

  @Column({ length: 255 })
  target: string;

  @Column({ type: 'int', default: 0 })
  warnings: number;

  @Column({ type: 'int', default: 0 })
  errors: number;

  @Column({ type: 'boolean', default: true })
  passed: boolean;

  @Column({ type: 'text', nullable: true })
  details: string; // JSON string with issues

  @CreateDateColumn()
  createdAt: Date;
}

