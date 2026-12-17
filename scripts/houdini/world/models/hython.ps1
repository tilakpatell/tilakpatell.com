# Runs hython at below-normal priority on five threads, the share PLAN.md
# ("The graphics card and the PC") gives every heavy job.
#   powershell -File hython.ps1 <script.py> [script args...]
param([Parameter(Mandatory = $true)][string]$Script, [Parameter(ValueFromRemainingArguments = $true)]$Rest)
$hython = $env:HYTHON
if (-not $hython) { $hython = 'C:\Program Files\Side Effects Software\Houdini 22.0.508\bin\hython.exe' }
$env:HOUDINI_MAXTHREADS = '5'
$parts = @('-j', '5', $Script) + @($Rest | Where-Object { "$_" -ne '--' } | ForEach-Object { if ($_ -is [array]) { $_ -join ',' } else { "$_" } })
$argv = ($parts | ForEach-Object { if ($_ -match '\s') { '"' + $_ + '"' } else { $_ } }) -join ' '
$log = [System.IO.Path]::GetTempFileName()
$p = Start-Process -FilePath $hython -ArgumentList $argv -NoNewWindow -PassThru -RedirectStandardOutput $log -RedirectStandardError "$log.err"
try { $p.PriorityClass = 'BelowNormal' } catch {}
$p.WaitForExit()
Get-Content $log
Get-Content "$log.err" -ErrorAction SilentlyContinue
Remove-Item $log, "$log.err" -ErrorAction SilentlyContinue
exit $p.ExitCode
