$ErrorActionPreference = "Stop"

$attachments = Join-Path $env:APPDATA "Code\agentSessionData\41aded63-17ec-40d2-add7-8324e1a82682\attachments"
$projectRoot = Split-Path $PSScriptRoot -Parent
$publicRoot = Join-Path $projectRoot "public"
$destination = if (Test-Path -LiteralPath (Join-Path $publicRoot "index.html")) {
    Join-Path $publicRoot "assets"
} else {
    Join-Path $projectRoot "assets"
}
$images = @(
    @{ Folder = "1da5d83e-409b-4d52-be3f-874d264e03f6"; Name = "vuatazaya-logo.jpg" },
    @{ Folder = "e6138ecf-0dd6-4dd5-b8cf-efc2b5d2a8f7"; Name = "vuatazaya-promo.jpg" },
    @{ Folder = "eac06eb7-97e0-4f9d-8f81-92e4e2f2d45d"; Name = "t-shirt-preta-retrato.jpg" },
    @{ Folder = "8e66b35b-4996-4d92-8f99-789cf1b2bae1"; Name = "t-shirt-preta-leao.jpg" },
    @{ Folder = "9885e85e-d299-4c81-8adf-4791d05521d3"; Name = "t-shirt-branca-risos.jpg" },
    @{ Folder = "783cf66f-5eab-4195-8a29-8af00fbaf0dc"; Name = "t-shirt-branca-retrato.jpg" },
    @{ Folder = "63ecdd4d-98f7-43c5-b005-3bf3af78e4c1"; Name = "vuatazaya-lifestyle.jpg" }
)

if (-not (Test-Path -LiteralPath $attachments)) {
    throw "Não encontrei as imagens anexadas em $attachments."
}

New-Item -ItemType Directory -Force -Path $destination | Out-Null
foreach ($image in $images) {
    $folder = Join-Path $attachments $image.Folder
    $source = Get-ChildItem -LiteralPath $folder -File | Where-Object { $_.Extension -in ".jpg", ".jpeg" } | Select-Object -First 1
    if (-not $source) {
        throw "Não encontrei a fotografia original para $($image.Name)."
    }

    Copy-Item -LiteralPath $source.FullName -Destination (Join-Path $destination $image.Name) -Force
    Write-Output "Importada: $($image.Name)"
}

Write-Output "Imagens da marca prontas em $destination."
