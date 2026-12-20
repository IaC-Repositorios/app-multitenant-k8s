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
  Write-Host "=== [1/5] Inicializando OpenTofu en $InfraDir ===" -ForegroundColor Cyan
  tofu init
  if ($LASTEXITCODE -ne 0) { throw "Fallo en tofu init" }

  Write-Host "=== [2/5] Validando sintaxis HCL (tofu validate) ===" -ForegroundColor Cyan
  tofu validate
  if ($LASTEXITCODE -ne 0) { throw "Fallo en tofu validate" }

  if (Get-Command checkov -ErrorAction SilentlyContinue) {
    Write-Host "=== [3/5] Ejecutando auditoría DevSecOps con Checkov ===" -ForegroundColor Cyan
    checkov -d . --framework terraform --compact --quiet
    if ($LASTEXITCODE -ne 0) { throw "Fallo en auditoría Checkov" }
  } else {
    Write-Host "=== [3/5] Checkov no detectado en PATH, omitiendo escaneo opcional ===" -ForegroundColor Yellow
  }

  Write-Host "=== [4/5] Aprovisionando clúster Amazon EKS v1.36 ($ClusterName en $Region, 2x t3.small FreeTier) ===" -ForegroundColor Cyan
  tofu apply -auto-approve -var="aws_region=$Region" -var="cluster_name=$ClusterName"
  if ($LASTEXITCODE -ne 0) { throw "Fallo en tofu apply" }

  Write-Host "=== [5/5] Vinculando kubeconfig local con AWS EKS ===" -ForegroundColor Cyan
  aws eks update-kubeconfig --region $Region --name $ClusterName
  kubectl get nodes -o wide
  Write-Host "Clúster EKS listo y conectado correctamente." -ForegroundColor Green
}
finally {
  Pop-Location
}
