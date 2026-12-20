import { apiClient } from './api.client';
import {
  Tenant,
  CreateTenantPayload,
  TenantK8sLiveStatus,
} from '../types/tenant.types';
import { SecurityAudit, ExecutionLog } from '../types/execution.types';

export const tenantService = {
  getAll: (): Promise<Tenant[]> => apiClient.get('/api/v1/tenants'),

  getOne: (id: string): Promise<Tenant> => apiClient.get(`/api/v1/tenants/${id}`),

  checkSlug: (slug: string): Promise<{ slug: string; namespace: string; available: boolean }> =>
    apiClient.get(`/api/v1/tenants/check-slug/${encodeURIComponent(slug)}`),

  create: (payload: CreateTenantPayload): Promise<Tenant> =>
    apiClient.post('/api/v1/tenants', payload),

  start: (id: string): Promise<Tenant> => apiClient.post(`/api/v1/tenants/${id}/start`),

  stop: (id: string): Promise<Tenant> => apiClient.post(`/api/v1/tenants/${id}/stop`),

  redeploy: (id: string): Promise<Tenant> => apiClient.post(`/api/v1/tenants/${id}/redeploy`),

  destroy: (id: string): Promise<{ success: boolean; message: string }> =>
    apiClient.delete(`/api/v1/tenants/${id}`),

  purge: (id: string): Promise<{ deleted: boolean }> =>
    apiClient.delete(`/api/v1/tenants/${id}/purge`),

  getK8sStatus: (id: string): Promise<TenantK8sLiveStatus> =>
    apiClient.get(`/api/v1/tenants/${id}/k8s-status`),

  deletePodForSelfHealing: (id: string, podName: string): Promise<{ deletedPod: string }> =>
    apiClient.post(`/api/v1/tenants/${id}/k8s-pods/${encodeURIComponent(podName)}/delete`),

  getAllAudits: (): Promise<SecurityAudit[]> => apiClient.get('/api/v1/audit'),

  getTenantAudits: (tenantId: string): Promise<SecurityAudit[]> =>
    apiClient.get(`/api/v1/audit/tenant/${tenantId}`),

  getTenantLogs: (tenantId: string): Promise<ExecutionLog[]> =>
    apiClient.get(`/api/v1/audit/tenant/${tenantId}/logs`),
};
