import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SecurityAudit } from '../../../database/entities/security-audit.entity';
import { ExecutionLog } from '../../../database/entities/execution-log.entity';

@Injectable()
export class AuditService {
  constructor(
    @InjectRepository(SecurityAudit)
    private readonly auditRepo: Repository<SecurityAudit>,
    @InjectRepository(ExecutionLog)
    private readonly logRepo: Repository<ExecutionLog>,
  ) {}

  async getAuditsByTenant(tenantId: string): Promise<SecurityAudit[]> {
    return this.auditRepo.find({
      where: { tenantId },
      order: { createdAt: 'DESC' },
    });
  }

  async getAllAudits(): Promise<SecurityAudit[]> {
    return this.auditRepo.find({
      relations: ['tenant'],
      order: { createdAt: 'DESC' },
    });
  }

  async getExecutionLogsByTenant(tenantId: string): Promise<ExecutionLog[]> {
    return this.logRepo.find({
      where: { tenantId },
      order: { createdAt: 'ASC' },
    });
  }
}
