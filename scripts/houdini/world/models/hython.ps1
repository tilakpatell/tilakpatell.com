# Runs hython as C:\houdini-space\QUEUE.md asks of every job: below-normal
# priority, four threads (Houdini and numpy alike), a line in queue.log at the
# start and the end. A rock solve runs on the processor and takes no card place.
#   powershell -File hython.ps1 <script.py> [script args...]
param([Parameter(Mandatory = $true)][string]$Script, [Parameter(ValueFromRemainingArguments = $true)]$Rest)
$hython = $env:HYTHON
if (-not $hython) { $hython = 'C:\Program Files\Side Effects Software\Houdini 22.0.508\bin\hython.exe' }
$space = 'C:\houdini-space'
$lane = 'tat-models'
$job = "hython $([System.IO.Path]::GetFileNameWithoutExtension($Script))"
$env:HOUDINI_MAXTHREADS = '4'; $env:OMP_NUM_THREADS = '4'; $env:OPENBLAS_NUM_THREADS = '4'
$parts = @('-j', '4', $Script) + @($Rest | Where-Object { "$_" -ne '--' } | ForEach-Object { if ($_ -is [array]) { $_ -join ',' } else { "$_" } })
$argv = ($parts | ForEach-Object { if ($_ -match '\s') { '"' + $_ + '"' } else { $_ } }) -join ' '
$log = [System.IO.Path]::GetTempFileName()
$started = Get-Date
Add-Content (Join-Path $space 'queue.log') "$($started.ToUniversalTime().ToString('HH:mm')) | $lane | $job | start | 60"
$p = Start-Process -FilePath $hython -ArgumentList $argv -NoNewWindow -PassThru -RedirectStandardOutput $log -RedirectStandardError "$log.err"
try { $p.PriorityClass = 'BelowNormal' } catch {}
try { $p.WaitForExit() } finally {
  Add-Content (Join-Path $space 'queue.log') "$((Get-Date).ToUniversalTime().ToString('HH:mm')) | $lane | $job | end | $([int]((Get-Date) - $started).TotalMinutes)"
}
Get-Content $log
Get-Content "$log.err" -ErrorAction SilentlyContinue
Remove-Item $log, "$log.err" -ErrorAction SilentlyContinue
exit $p.ExitCode
