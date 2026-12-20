import { create } from 'zustand';
import { Tenant, TenantStatus, EksClusterStatus } from '../types/tenant.types';

interface TenantStoreState {
  tenants: Tenant[];
  selectedTenant: Tenant | null;
  clusterStatus: EksClusterStatus | null;
  setTenants: (tenants: Tenant[]) => void;
  setSelectedTenant: (tenant: Tenant | null) => void;
  setClusterStatus: (status: EksClusterStatus | null) => void;
  updateTenantStatus: (tenantId: string, status: string, progress: number) => void;
}

export const useTenantStore = create<TenantStoreState>((set) => ({
  tenants: [],
  selectedTenant: null,
  clusterStatus: null,
  setTenants: (tenants) =>
    set((state) => {
      const updatedSelected = state.selectedTenant
        ? tenants.find((t) => t.id === state.selectedTenant?.id) || state.selectedTenant
        : null;
      return { tenants, selectedTenant: updatedSelected };
    }),
  setSelectedTenant: (selectedTenant) => set({ selectedTenant }),
  setClusterStatus: (clusterStatus) => set({ clusterStatus }),
  updateTenantStatus: (tenantId, status, progress) =>
    set((state) => {
      const nextStatus = status as TenantStatus;
      const cosignVerified =
        nextStatus === 'DEPLOYING' || nextStatus === 'WAITING_LB' || nextStatus === 'ACTIVE';
      const checkovPassed =
        nextStatus === 'VERIFYING_SIGNATURES' || cosignVerified;

      const updatedTenants = state.tenants.map((t) =>
        t.id === tenantId
          ? {
              ...t,
              status: nextStatus,
              progress,
              cosignVerified: t.cosignVerified || cosignVerified,
              checkovPassed: t.checkovPassed || checkovPassed,
            }
          : t,
      );

      const updatedSelected =
        state.selectedTenant?.id === tenantId
          ? {
              ...state.selectedTenant,
              status: nextStatus,
              progress,
              cosignVerified: state.selectedTenant.cosignVerified || cosignVerified,
              checkovPassed: state.selectedTenant.checkovPassed || checkovPassed,
            }
          : state.selectedTenant;

      return { tenants: updatedTenants, selectedTenant: updatedSelected };
    }),
}));
