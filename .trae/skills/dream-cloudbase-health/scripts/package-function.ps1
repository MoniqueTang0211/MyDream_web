# Repackage moderatePublish cloud function and verify zip entries
$ErrorActionPreference = 'Stop'
$projectRoot = Resolve-Path (Join-Path $PSScriptRoot '..\..\..\..')
$sourceDir = Join-Path $projectRoot 'cloudfunctions\moderatePublish'
$zipPath = Join-Path $projectRoot 'cloudfunctions\moderatePublish.zip'
$indexPath = Join-Path $sourceDir 'index.js'

if (-not (Test-Path $indexPath)) {
  throw "Missing cloud function source: $indexPath"
}

& node --check $indexPath
if ($LASTEXITCODE -ne 0) {
  throw 'index.js syntax check failed'
}

if (Test-Path $zipPath) {
  Remove-Item -Path $zipPath -Force
}
Compress-Archive -Path (Join-Path $sourceDir '*') -DestinationPath $zipPath -CompressionLevel Optimal

Add-Type -AssemblyName System.IO.Compression.FileSystem
$zip = [System.IO.Compression.ZipFile]::OpenRead($zipPath)
try {
  $entries = $zip.Entries | Select-Object FullName, Length
  Write-Output "ZIP_OK $zipPath"
  $entries | ForEach-Object { Write-Output ("  {0} ({1} bytes)" -f $_.FullName, $_.Length) }
} finally {
  $zip.Dispose()
}
