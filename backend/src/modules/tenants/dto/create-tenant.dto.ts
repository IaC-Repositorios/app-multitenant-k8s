import {
  IsString,
  IsEmail,
  IsNotEmpty,
  IsEnum,
  Matches,
  MinLength,
  MaxLength,
  IsOptional,
  IsInt,
  Min,
  Max,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Environment } from '../../../database/entities/tenant.entity';

export class CreateTenantDto {
  @ApiProperty({ example: 'Productora EntradasYa Bolivia' })
  @IsString()
  @IsNotEmpty()
  @MinLength(3)
  @MaxLength(100)
  name: string;

  @ApiProperty({ example: 'demo-entradasya' })
  @IsString()
  @IsNotEmpty()
  @MinLength(2)
  @MaxLength(50)
  @Matches(/^[a-z0-9]+(-[a-z0-9]+)*$/, {
    message:
      'El slug debe contener únicamente letras minúsculas, números y guiones medios (ej. demo-entradasya)',
  })
  slug: string;

  @ApiPropertyOptional({ example: 'ops@entradasya.bo' })
  @IsEmail()
  @IsOptional()
  adminEmail?: string;

  @ApiPropertyOptional({ enum: Environment, example: Environment.PRODUCTION })
  @IsEnum(Environment)
  @IsOptional()
  environment?: Environment = Environment.PRODUCTION;

  @ApiPropertyOptional({ example: 'us-east-2' })
  @IsString()
  @IsOptional()
  awsRegion?: string = 'us-east-2';

  @ApiPropertyOptional({ example: 'entradasya-eks-cluster' })
  @IsString()
  @IsOptional()
  clusterName?: string = 'entradasya-eks-cluster';

  @ApiPropertyOptional({ example: 'usuario0091' })
  @IsString()
  @IsOptional()
  dockerHubUser?: string = 'usuario0091';

  @ApiPropertyOptional({ example: 'develop' })
  @IsString()
  @IsOptional()
  imageTag?: string = 'develop';

  @ApiPropertyOptional({ example: 2, minimum: 1, maximum: 5 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(5)
  @IsOptional()
  webReplicas?: number = 2;
}
