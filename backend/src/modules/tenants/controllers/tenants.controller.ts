import {
  Controller,
  Get,
  Post,
  Delete,
  Param,
  Body,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { TenantsService } from '../services/tenants.service';
import { CreateTenantDto } from '../dto/create-tenant.dto';

@ApiTags('Tenants (EntradasYa EKS)')
@Controller('api/v1/tenants')
export class TenantsController {
  constructor(private readonly tenantsService: TenantsService) {}

  @Get()
  @ApiOperation({ summary: 'Lista todos los tenants de EntradasYa registrados' })
  async findAll() {
    return this.tenantsService.findAll();
  }

  @Get('check-slug/:slug')
  @ApiOperation({ summary: 'Verifica disponibilidad del slug / namespace tenant-<slug>' })
  async checkSlug(@Param('slug') slug: string) {
    const available = await this.tenantsService.isSlugAvailable(slug);
    return { slug, namespace: `tenant-${slug}`, available };
  }

  @Get(':id')
  @ApiOperation({ summary: 'Obtiene el detalle de un tenant con sus logs y auditorías DevSecOps' })
  async findOne(@Param('id') id: string) {
    return this.tenantsService.findOne(id);
  }

  @Get(':id/k8s-status')
  @ApiOperation({ summary: 'Obtiene el estado en vivo de los 8 Services (ClusterIP/LoadBalancer) y Pods en EKS' })
  async getK8sStatus(@Param('id') id: string) {
    return this.tenantsService.getK8sStatus(id);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Crea un nuevo tenant de EntradasYa y despliega sus 8 microservicios en un Namespace aislado de EKS' })
  async create(@Body() createDto: CreateTenantDto) {
    return this.tenantsService.create(createDto);
  }

  @Post(':id/start')
  @ApiOperation({ summary: 'Reanuda los Pods del tenant en Kubernetes restaurando sus réplicas' })
  async start(@Param('id') id: string) {
    return this.tenantsService.start(id);
  }

  @Post(':id/stop')
  @ApiOperation({ summary: 'Pausa los Pods del tenant escalando sus 8 Deployments a 0 réplicas' })
  async stop(@Param('id') id: string) {
    return this.tenantsService.stop(id);
  }

  @Post(':id/redeploy')
  @ApiOperation({ summary: 'Reejecuta el pipeline completo (Checkov + Cosign + kubectl apply) sobre el tenant' })
  async redeploy(@Param('id') id: string) {
    return this.tenantsService.redeploy(id);
  }

  @Post(':id/k8s-pods/:podName/delete')
  @ApiOperation({ summary: 'Elimina un Pod para demostrar Self-Healing (autorrecuperación de Deployment) en vivo' })
  async deletePod(@Param('id') id: string, @Param('podName') podName: string) {
    return this.tenantsService.deletePodForSelfHealing(id, podName);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Elimina el Namespace tenant-<slug> en EKS junto con todos sus Pods, Secrets y el AWS LoadBalancer' })
  async destroy(@Param('id') id: string) {
    return this.tenantsService.destroy(id);
  }

  @Delete(':id/purge')
  @ApiOperation({ summary: 'Elimina el registro histórico de un tenant destruido en PostgreSQL' })
  async purge(@Param('id') id: string) {
    return this.tenantsService.purge(id);
  }
}
