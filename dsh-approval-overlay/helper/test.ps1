$ErrorActionPreference = 'Stop'
$source = Join-Path $PSScriptRoot 'ApprovalOverlay.cs'
$tests = Join-Path $PSScriptRoot 'HeaderLabelTests.cs'
$tempRoot = Join-Path $env:TEMP 'dsh-approval-overlay-tests'
New-Item -ItemType Directory -Force -Path $tempRoot | Out-Null
$tempSource = Join-Path $tempRoot 'ApprovalOverlay.cs'
$tempTests = Join-Path $tempRoot 'HeaderLabelTests.cs'
$tempExe = Join-Path $tempRoot 'HeaderLabelTests.exe'
Copy-Item -LiteralPath $source -Destination $tempSource -Force
Copy-Item -LiteralPath $tests -Destination $tempTests -Force

$helperText = [System.IO.File]::ReadAllText($source, [System.Text.Encoding]::UTF8)
foreach ($forbidden in @('NotifyIcon', 'ContextMenuStrip', 'ToolStripMenuItem', 'CreateTrayIcon', 'SystemIcons')) {
  if ($helperText.Contains($forbidden)) {
    Write-Host "tray source guard failed: found $forbidden"
    exit 1
  }
}
Write-Host 'tray source guard: passed'

foreach ($forbidden in @('CS_DROPSHADOW')) {
  if ($helperText.Contains($forbidden)) {
    Write-Host "border source guard failed: found $forbidden"
    exit 1
  }
}
Write-Host 'border source guard: passed'

foreach ($forbidden in @('ModeBarForm', 'SwitchToManualFromBar', 'DSH 审批处理模式')) {
  if ($helperText.Contains($forbidden)) {
    Write-Host "top bar source guard failed: found $forbidden"
    exit 1
  }
}
Write-Host 'top bar source guard: passed'

$csc = 'C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe'
$references = @(
  'C:\Windows\Microsoft.NET\Framework64\v4.0.30319\System.dll',
  'C:\Windows\Microsoft.NET\Framework64\v4.0.30319\System.Core.dll',
  'C:\Windows\Microsoft.NET\Framework64\v4.0.30319\System.Windows.Forms.dll',
  'C:\Windows\Microsoft.NET\Framework64\v4.0.30319\System.Drawing.dll',
  'C:\Windows\Microsoft.NET\Framework64\v4.0.30319\System.Web.Extensions.dll'
)
$arguments = @('-nologo', '-target:exe', '-optimize+', '-codepage:65001', '-main:DshApprovalOverlay.HeaderLabelTests')
foreach ($reference in $references) { $arguments += ('-r:' + $reference) }
$arguments += ('-out:' + $tempExe)
$arguments += $tempSource
$arguments += $tempTests
& $csc @arguments
$code = $LASTEXITCODE
if ($code -ne 0) {
  Write-Host "test compile failed with exit code $code"
  exit $code
}
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)
& $tempExe
$testCode = $LASTEXITCODE
if ($testCode -ne 0) {
  Write-Host "tests failed with exit code $testCode"
  exit $testCode
}
exit 0
