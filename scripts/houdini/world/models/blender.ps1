# Runs Blender in the background at below-normal priority on five threads,
# the share PLAN.md ("The graphics card and the PC") gives every heavy job.
#   powershell -File blender.ps1 <script.py> [-- script args...]
# The log goes to <out>.log beside the script's --out when given, else to the console.
param([Parameter(Mandatory = $true)][string]$Script, [Parameter(ValueFromRemainingArguments = $true)]$Rest)
$blender = $env:BLENDER
if (-not $blender) { $blender = 'C:\Program Files\Blender Foundation\Blender 5.2\blender.exe' }
$parts = @('-b', '-t', '5', '--python-exit-code', '1', '--python', $Script, '--') + @($Rest | Where-Object { "$_" -ne '--' } | ForEach-Object { if ($_ -is [array]) { $_ -join ',' } else { "$_" } })
$argv = ($parts | ForEach-Object { if ($_ -match '\s') { '"' + $_ + '"' } else { $_ } }) -join ' '
$log = [System.IO.Path]::GetTempFileName()
$p = Start-Process -FilePath $blender -ArgumentList $argv -NoNewWindow -PassThru -RedirectStandardOutput $log -RedirectStandardError "$log.err"
try { $p.PriorityClass = 'BelowNormal' } catch {}
$p.WaitForExit()
Get-Content $log | Where-Object { $_ -notmatch '^(Fra:|\s*\| )|Sample \d|Updating|Synchroniz|Loading render kernels' }
Get-Content "$log.err" -ErrorAction SilentlyContinue
Remove-Item $log, "$log.err" -ErrorAction SilentlyContinue
exit $p.ExitCode
