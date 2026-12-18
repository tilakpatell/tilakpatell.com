# Runs Blender in the background through the desktop's shared queue tool,
# C:\houdini-space\tools\take_place.py (QUEUE.md): it waits for room, oldest job
# first, takes a card place and gives it back, limits threads, priority and
# memory, and writes queue.log. This script only builds Blender's command line
# and filters its output.
#   powershell -File blender.ps1 <script.py> [script args...]
# Set BLENDER_WHAT and BLENDER_MINUTES to describe the job in the queue.
param([Parameter(Mandatory = $true)][string]$Script, [Parameter(ValueFromRemainingArguments = $true)]$Rest)
$blender = $env:BLENDER
if (-not $blender) { $blender = 'C:\Program Files\Blender Foundation\Blender 5.2\blender.exe' }
$python = 'C:\Users\tilak\houdini-terrain\venv\Scripts\python.exe'
$tool = 'C:\houdini-space\tools\take_place.py'
$what = $env:BLENDER_WHAT
if (-not $what) { $what = "blender $([System.IO.Path]::GetFileNameWithoutExtension($Script))" }
$minutes = $env:BLENDER_MINUTES
if (-not $minutes) { $minutes = '15' }
$bargs = @('-b', '-t', '4', '--python-exit-code', '1', '--python', $Script, '--') + @($Rest | Where-Object { "$_" -ne '--' } | ForEach-Object { if ($_ -is [array]) { $_ -join ',' } else { "$_" } })
$log = [System.IO.Path]::GetTempFileName()
& $python -I $tool tat-people $what $minutes solve --log $log -- $blender @bargs
$code = $LASTEXITCODE
Get-Content $log | Where-Object { $_ -notmatch '^(Fra:|\s*\| )|Sample \d|Updating|Synchroniz|Loading render kernels' }
Remove-Item $log -ErrorAction SilentlyContinue
exit $code
