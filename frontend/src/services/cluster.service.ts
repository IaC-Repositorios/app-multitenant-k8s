import { apiClient } from './api.client';
import { EksClusterStatus } from '../types/tenant.types';

export const clusterService = {
  getStatus: (awsRegion?: string, clusterName?: string): Promise<EksClusterStatus> =>
    apiClient.get('/api/v1/cluster/status', {
      params: { awsRegion, clusterName },
    }),

  connect: (awsRegion?: string, clusterName?: string): Promise<EksClusterStatus> =>
    apiClient.post('/api/v1/cluster/connect', { awsRegion, clusterName }),

  provision: (
    awsRegion?: string,
    clusterName?: string,
  ): Promise<{ started: boolean; streamId: string; message: string }> =>
    apiClient.post('/api/v1/cluster/provision', { awsRegion, clusterName }),

  destroy: (
    awsRegion?: string,
    clusterName?: string,
  ): Promise<{ started: boolean; streamId: string; message: string }> =>
    apiClient.post('/api/v1/cluster/destroy', { awsRegion, clusterName }),
};
