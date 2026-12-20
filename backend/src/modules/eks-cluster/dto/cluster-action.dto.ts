import { IsOptional, IsString } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class ClusterActionDto {
  @ApiPropertyOptional({ example: 'us-east-2' })
  @IsString()
  @IsOptional()
  awsRegion?: string;

  @ApiPropertyOptional({ example: 'entradasya-eks-cluster' })
  @IsString()
  @IsOptional()
  clusterName?: string;
}
