#!/usr/bin/env bash
set -euo pipefail

REGION="${1:-us-east-2}"
CLUSTER_NAME="${2:-entradasya-eks-cluster}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
INFRA_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
BACKEND_ENV="${INFRA_DIR}/../../../.env"

if [[ -f "${BACKEND_ENV}" ]]; then
  while IFS='=' read -r key val; do
    [[ "${key}" =~ ^AWS_[A-Z0-9_]+$ ]] || continue
    val="${val%$'\r'}"
    if [[ -n "${val}" ]]; then
      export "${key}=${val}"
    else
      unset "${key}" || true
    fi
  done < "${BACKEND_ENV}"
fi

cd "${INFRA_DIR}"

echo "=== [1/3] Eliminando Namespaces de tenants y Services LoadBalancer antes de destruir la VPC ==="
if aws eks update-kubeconfig --region "${REGION}" --name "${CLUSTER_NAME}" >/dev/null 2>&1; then
  TENANT_NS="$(kubectl get ns -l app.kubernetes.io/managed-by=app-multitenant -o jsonpath='{.items[*].metadata.name}' 2>/dev/null || true)"
  if [[ -n "${TENANT_NS}" ]]; then
    for ns in ${TENANT_NS}; do
      echo "-> Eliminando namespace ${ns} (liberando AWS LoadBalancer)..."
      kubectl delete namespace "${ns}" --wait=true --timeout=180s || true
    done
    echo "Esperando 25s adicionales para que AWS libere las ENIs y Security Groups de los ELBs..."
    sleep 25
  fi
fi

echo "=== [2/3] Ejecutando tofu destroy sobre el clúster EKS (${CLUSTER_NAME} en ${REGION}) ==="
tofu destroy -auto-approve -var="aws_region=${REGION}" -var="cluster_name=${CLUSTER_NAME}"

echo "=== [3/3] Clúster EKS y recursos de red eliminados sin costos residuales ==="
