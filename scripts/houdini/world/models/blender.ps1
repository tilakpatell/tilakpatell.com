# Runs Blender in the background as C:\houdini-space\QUEUE.md asks of a card job:
# a free card place taken (gpu.lock, gpu-2.lock or gpu-3.lock) and given back,
# below-normal priority, four threads, a line in queue.log at the start and end.
#   powershell -File blender.ps1 <script.py> [script args...]
param([Parameter(Mandatory = $true)][string]$Script, [Parameter(ValueFromRemainingArguments = $true)]$Rest)
$blender = $env:BLENDER
if (-not $blender) { $blender = 'C:\Program Files\Blender Foundation\Blender 5.2\blender.exe' }
$space = 'C:\houdini-space'
$lane = 'tat-models'
$job = "blender $([System.IO.Path]::GetFileNameWithoutExtension($Script))"
$env:OMP_NUM_THREADS = '4'; $env:OPENBLAS_NUM_THREADS = '4'
$parts = @('-b', '-t', '4', '--python-exit-code', '1', '--python', $Script, '--') + @($Rest | Where-Object { "$_" -ne '--' } | ForEach-Object { if ($_ -is [array]) { $_ -join ',' } else { "$_" } })
$argv = ($parts | ForEach-Object { if ($_ -match '\s') { '"' + $_ + '"' } else { $_ } }) -join ' '

# a card place: wait inside this one program, a minute at a time
$place = $null
while (-not $place) {
  foreach ($name in 'gpu.lock', 'gpu-2.lock', 'gpu-3.lock') {
    $dir = Join-Path $space $name
    $holder = Join-Path $dir 'holder.txt'
    if (Test-Path $dir) {
      $text = Get-Content $holder -ErrorAction SilentlyContinue | Select-Object -First 1
      $holderPid = if ($text -match 'pid (\d+)') { [int]$Matches[1] } else { 0 }
      if ($holderPid -and -not (Get-Process -Id $holderPid -ErrorAction SilentlyContinue)) { Remove-Item $dir -Recurse -Force -ErrorAction SilentlyContinue } else { continue }
    }
    try { New-Item -ItemType Directory -Path $dir -ErrorAction Stop | Out-Null; $place = $dir; break } catch { }
  }
  if (-not $place) { Start-Sleep -Seconds 60 }
}
$log = [System.IO.Path]::GetTempFileName()
$started = Get-Date
$p = Start-Process -FilePath $blender -ArgumentList $argv -NoNewWindow -PassThru -RedirectStandardOutput $log -RedirectStandardError "$log.err"
try { $p.PriorityClass = 'BelowNormal' } catch {}
"lane $lane pid $($p.Id) at $($started.ToUniversalTime().ToString('s'))Z: $job, about 15 minutes" | Set-Content (Join-Path $place 'holder.txt')
Add-Content (Join-Path $space 'queue.log') "$($started.ToUniversalTime().ToString('HH:mm')) | $lane | $job | start | 15"
try { $p.WaitForExit() } finally {
  Remove-Item $place -Recurse -Force -ErrorAction SilentlyContinue
  Add-Content (Join-Path $space 'queue.log') "$((Get-Date).ToUniversalTime().ToString('HH:mm')) | $lane | $job | end | $([int]((Get-Date) - $started).TotalMinutes)"
}
Get-Content $log | Where-Object { $_ -notmatch '^(Fra:|\s*\| )|Sample \d|Updating|Synchroniz|Loading render kernels' }
Get-Content "$log.err" -ErrorAction SilentlyContinue
Remove-Item $log, "$log.err" -ErrorAction SilentlyContinue
exit $p.ExitCode
