import { Controller, Get, Post, Body, Query } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { EksClusterService } from '../services/eks-cluster.service';
import { ClusterActionDto } from '../dto/cluster-action.dto';

@ApiTags('EKS Base Cluster')
@Controller('api/v1/cluster')
export class EksClusterController {
  constructor(private readonly eksClusterService: EksClusterService) {}

  @Get('status')
  @ApiOperation({ summary: 'Consulta el estado en vivo del clúster base AWS EKS y sus Worker Nodes' })
  async getStatus(
    @Query('awsRegion') awsRegion?: string,
    @Query('clusterName') clusterName?: string,
  ) {
    return this.eksClusterService.getClusterStatus(awsRegion, clusterName);
  }

  @Post('connect')
  @ApiOperation({ summary: 'Ejecuta aws eks update-kubeconfig para vincular kubectl local con el clúster' })
  async connect(@Body() dto: ClusterActionDto) {
    return this.eksClusterService.connectKubeconfig(dto.awsRegion, dto.clusterName);
  }

  @Post('provision')
  @ApiOperation({ summary: 'Aprovisiona el clúster base AWS EKS con OpenTofu transmitiendo logs en vivo' })
  async provision(@Body() dto: ClusterActionDto) {
    return this.eksClusterService.startProvision(dto.awsRegion, dto.clusterName);
  }

  @Post('destroy')
  @ApiOperation({ summary: 'Elimina Namespaces LoadBalancer y destruye el clúster EKS con OpenTofu' })
  async destroy(@Body() dto: ClusterActionDto) {
    return this.eksClusterService.startDestroy(dto.awsRegion, dto.clusterName);
  }
}
