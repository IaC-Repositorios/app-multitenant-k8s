import { Controller, Get, Param } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { AuditService } from '../services/audit.service';

@ApiTags('Audit')
@Controller('api/v1/audit')
export class AuditController {
  constructor(private readonly auditService: AuditService) {}

  @Get()
  @ApiOperation({ summary: 'Obtiene todos los registros de auditoría de seguridad' })
  async getAllAudits() {
    return this.auditService.getAllAudits();
  }

  @Get('tenant/:tenantId')
  @ApiOperation({ summary: 'Obtiene las auditorías de seguridad de un tenant específico' })
  async getTenantAudits(@Param('tenantId') tenantId: string) {
    return this.auditService.getAuditsByTenant(tenantId);
  }

  @Get('tenant/:tenantId/logs')
  @ApiOperation({ summary: 'Obtiene los logs de ejecución del pipeline de un tenant' })
  async getTenantLogs(@Param('tenantId') tenantId: string) {
    return this.auditService.getExecutionLogsByTenant(tenantId);
  }
}

