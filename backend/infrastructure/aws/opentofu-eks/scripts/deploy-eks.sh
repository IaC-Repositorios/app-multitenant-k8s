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

echo "=== [1/5] Inicializando OpenTofu en ${INFRA_DIR} ==="
tofu init

echo "=== [2/5] Validando sintaxis HCL (tofu validate) ==="
tofu validate

if command -v checkov >/dev/null 2>&1; then
  echo "=== [3/5] Ejecutando auditoría DevSecOps con Checkov ==="
  checkov -d . --framework terraform --compact --quiet
else
  echo "=== [3/5] Checkov no detectado en PATH, omitiendo escaneo opcional ==="
fi

echo "=== [4/5] Aprovisionando clúster Amazon EKS v1.36 (${CLUSTER_NAME} en ${REGION}, 2x t3.small FreeTier) ==="
tofu apply -auto-approve -var="aws_region=${REGION}" -var="cluster_name=${CLUSTER_NAME}"

echo "=== [5/5] Vinculando kubeconfig local con AWS EKS ==="
aws eks update-kubeconfig --region "${REGION}" --name "${CLUSTER_NAME}"
kubectl get nodes -o wide
echo "Clúster EKS listo y conectado correctamente."
