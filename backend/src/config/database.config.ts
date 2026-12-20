import { TypeOrmModuleOptions } from '@nestjs/typeorm';
import * as path from 'path';

export const getDatabaseConfig = (): TypeOrmModuleOptions => {
  const dbType = process.env.DB_TYPE || 'postgres';

  if (dbType === 'postgres') {
    return {
      type: 'postgres',
      host: process.env.DB_HOST || 'localhost',
      port: parseInt(process.env.DB_PORT || '5432', 10),
      username: process.env.DB_USER || 'postgres',
      password: process.env.DB_PASSWORD || '1234',
      database: process.env.DB_NAME || 'control_plane_k8s',
      autoLoadEntities: true,
      synchronize: true,
      logging: process.env.DB_LOGGING === 'true' ? true : ['error', 'warn'],
    };
  }

  const sqlitePath =
    process.env.DB_SQLITE_PATH ||
    path.join(__dirname, '..', '..', 'data', 'control-plane-k8s.sqlite');
  return {
    type: 'sqlite',
    database: sqlitePath,
    autoLoadEntities: true,
    synchronize: true,
    logging: process.env.DB_LOGGING === 'true' ? true : ['error', 'warn'],
  };
};
