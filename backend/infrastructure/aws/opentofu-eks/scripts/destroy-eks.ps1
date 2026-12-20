param(
  [string]$Region = "us-east-2",
  [string]$ClusterName = "entradasya-eks-cluster"
)

$ErrorActionPreference = "Stop"
$InfraDir = Split-Path -Parent $PSScriptRoot
$BackendEnv = Resolve-Path (Join-Path $InfraDir "..\..\..\.env") -ErrorAction SilentlyContinue

if ($BackendEnv -and (Test-Path $BackendEnv)) {
  Write-Host "Cargando credenciales AWS activas desde $BackendEnv ..." -ForegroundColor DarkCyan
  Get-Content $BackendEnv | Where-Object { $_ -match "^AWS_[A-Z0-9_]+=" } | ForEach-Object {
    $parts = $_ -split "=", 2
    if (-not [string]::IsNullOrWhiteSpace($parts[1])) {
      [Environment]::SetEnvironmentVariable($parts[0], $parts[1].Trim(), "Process")
    } else {
      [Environment]::SetEnvironmentVariable($parts[0], $null, "Process")
    }
  }
}

Push-Location $InfraDir

try {
  Write-Host "=== [1/3] Eliminando Namespaces de tenants y Services LoadBalancer antes de destruir la VPC ===" -ForegroundColor Yellow
  aws eks update-kubeconfig --region $Region --name $ClusterName 2>$null
  if ($LASTEXITCODE -eq 0) {
    $tenantNs = kubectl get ns -l "app.kubernetes.io/managed-by=app-multitenant" -o jsonpath="{.items[*].metadata.name}" 2>$null
    if ($tenantNs) {
      foreach ($ns in ($tenantNs -split '\s+')) {
        if ($ns) {
          Write-Host "-> Eliminando namespace $ns (liberando AWS LoadBalancer)..." -ForegroundColor Cyan
          kubectl delete namespace $ns --wait=true --timeout=180s
        }
      }
      Write-Host "Esperando 25s adicionales para que AWS libere las ENIs y Security Groups de los ELBs..." -ForegroundColor Cyan
      Start-Sleep -Seconds 25
    }
  }

  Write-Host "=== [2/3] Ejecutando tofu destroy sobre el clúster EKS ($ClusterName en $Region) ===" -ForegroundColor Cyan
  tofu destroy -auto-approve -var="aws_region=$Region" -var="cluster_name=$ClusterName"
  if ($LASTEXITCODE -ne 0) { throw "Fallo en tofu destroy" }

  Write-Host "=== [3/3] Clúster EKS y recursos de red eliminados sin costos residuales ===" -ForegroundColor Green
}
finally {
  Pop-Location
}
