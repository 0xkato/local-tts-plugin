# Hosted Windows runners may have no playback endpoint. Give the test VM a
# loopback output so Firefox's normal audio pipeline can start.
$ErrorActionPreference = 'Stop'
if ($env:GITHUB_ACTIONS -ne 'true' -or $env:RUNNER_OS -ne 'Windows') {
    throw 'This fixture is for a disposable Windows Actions runner.'
}

Start-Service AudioEndpointBuilder
Start-Service Audiosrv
function Get-RenderEndpoint {
    Get-PnpDevice -Class AudioEndpoint -PresentOnly -ErrorAction SilentlyContinue |
        Where-Object { $_.Status -eq 'OK' -and $_.InstanceId -match '\{0\.0\.0\.' }
}
$playback = Get-RenderEndpoint
if ($playback) {
    Write-Output "Using playback endpoint: $($playback.FriendlyName)"
    exit 0
}

Write-Output 'No playback endpoint was present. Provisioning VB-CABLE on the test VM.'
$archive = Join-Path $env:RUNNER_TEMP 'VBCABLE_Driver_Pack45.zip'
$folder = Join-Path $env:RUNNER_TEMP 'local-tts-test-output'
Invoke-WebRequest 'https://download.vb-audio.com/Download_CABLE/VBCABLE_Driver_Pack45.zip' -OutFile $archive
if ((Get-FileHash $archive -Algorithm SHA256).Hash -ne 'B950E39F01AF1D04EA623C8F6D8EB9B6EA5C477C637295FABF20631C85116BFB') {
    throw 'Unexpected VB-CABLE archive digest.'
}
Expand-Archive $archive $folder
$catalog = Get-AuthenticodeSignature (Join-Path $folder 'vbaudio_cable64_win10.cat')
if ($catalog.Status -ne 'Valid') { throw "Invalid driver catalog signature: $($catalog.Status)" }

$installer = Start-Process (Join-Path $folder 'VBCABLE_Setup_x64.exe') -ArgumentList '-i','-h' -WorkingDirectory $folder -PassThru
if (-not $installer.WaitForExit(90000)) { throw 'The playback fixture installer timed out.' }
foreach ($attempt in 1..15) {
    $playback = Get-RenderEndpoint
    if ($playback) {
        Write-Output "Test playback endpoint: $($playback.FriendlyName)"
        exit 0
    }
    Start-Sleep -Seconds 1
}
throw "No playback endpoint after VB-CABLE setup (exit $($installer.ExitCode))."
