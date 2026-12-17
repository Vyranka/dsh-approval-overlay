$ErrorActionPreference = 'Stop'
$source = Join-Path $PSScriptRoot 'ApprovalOverlay.cs'
$destination = Join-Path $PSScriptRoot 'ApprovalOverlay.exe'
$tempRoot = Join-Path $env:TEMP 'dsh-approval-overlay-build'
New-Item -ItemType Directory -Force -Path $tempRoot | Out-Null
$tempSource = Join-Path $tempRoot 'ApprovalOverlay.cs'
$tempExe = Join-Path $tempRoot 'ApprovalOverlay.exe'
Copy-Item -LiteralPath $source -Destination $tempSource -Force

$csc = 'C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe'
$references = @(
  'C:\Windows\Microsoft.NET\Framework64\v4.0.30319\System.dll',
  'C:\Windows\Microsoft.NET\Framework64\v4.0.30319\System.Core.dll',
  'C:\Windows\Microsoft.NET\Framework64\v4.0.30319\System.Windows.Forms.dll',
  'C:\Windows\Microsoft.NET\Framework64\v4.0.30319\System.Drawing.dll',
  'C:\Windows\Microsoft.NET\Framework64\v4.0.30319\System.Web.Extensions.dll'
)
$arguments = @('-nologo', '-target:winexe', '-optimize+', '-codepage:65001')
foreach ($reference in $references) { $arguments += ('-r:' + $reference) }
$arguments += ('-out:' + $tempExe)
$arguments += $tempSource
& $csc @arguments
$code = $LASTEXITCODE
if ($code -ne 0) {
  Write-Host "csc failed with exit code $code"
  exit $code
}
Copy-Item -LiteralPath $tempExe -Destination $destination -Force
Write-Host ("built " + $destination)
exit 0
