import { Tenant } from './tenant.types';

export interface LogStreamPayload {
  tenantId: string;
  step: string;
  stream: 'stdout' | 'stderr' | 'system';
  message: string;
  timestamp: string;
}

export interface StatusStreamPayload {
  tenantId: string;
  status: string;
  progress: number;
  currentStep: string;
  message?: string;
}

export interface SecurityAudit {
  id: string;
  tenantId: string;
  tenant?: Tenant;
  scannerName: string;
  target: string;
  warnings: number;
  errors: number;
  passed: boolean;
  details?: string;
  createdAt: string;
}

export interface ExecutionLog {
  id: string;
  tenantId: string;
  step: string;
  exitCode: number;
  output: string;
  durationMs: number;
  status: string;
  createdAt: string;
}
