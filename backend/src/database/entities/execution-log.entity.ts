import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Tenant } from './tenant.entity';

@Entity('execution_logs')
export class ExecutionLog {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  tenantId: string;

  @ManyToOne(() => Tenant, (tenant) => tenant.executionLogs, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'tenantId' })
  tenant: Tenant;

  @Column({ length: 100 })
  step: string;

  @Column({ type: 'int', default: 0 })
  exitCode: number;

  @Column({ type: 'text' })
  output: string;

  @Column({ type: 'int', default: 0 })
  durationMs: number;

  @Column({ length: 20, default: 'SUCCESS' })
  status: string; // SUCCESS, FAILED, RUNNING

  @CreateDateColumn()
  createdAt: Date;
}

