$ErrorActionPreference = "Stop"

$attachments = Join-Path $env:APPDATA "Code\agentSessionData\41aded63-17ec-40d2-add7-8324e1a82682\attachments"
$destination = Join-Path $PSScriptRoot "..\public\assets"
$images = @(
    @{ Folder = "3590589c-08d5-47b8-85cb-1151cbe01b90"; Name = "vuatazaya-logo.jpg" },
    @{ Folder = "ea17f2e8-43b1-4009-b86a-43b85fb88e0e"; Name = "vuatazaya-promo.jpg" },
    @{ Folder = "a8dca82f-1457-49e3-9e8b-965acf5a8da4"; Name = "t-shirt-preta-retrato.jpg" },
    @{ Folder = "dafc32c8-e94a-4d86-8c75-533706b85601"; Name = "t-shirt-preta-leao.jpg" },
    @{ Folder = "85003f07-5cc9-4c7c-ae47-f09e8e1e1b66"; Name = "t-shirt-branca-risos.jpg" },
    @{ Folder = "633db606-94f4-4242-bc14-70c78d00b347"; Name = "t-shirt-branca-retrato.jpg" }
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

Write-Output "Imagens da marca prontas em public\assets."
