# The placement of the whole region (not the canyon mouth, which mouth.ps1 lays): Mos Eisley, the homestead and its
# vaporators, the palace and pit records, and rocks and plants everywhere. Heights come from ground.py: land/region and
# land/mouth-v3 where they exist, the stand-in region elsewhere. Run it again when land/region is published:
#
#   powershell -NoProfile -ExecutionPolicy Bypass -File scripts\houdini\world\placement\region.ps1
#
# Through the desktop's queue, as mouth.ps1. Needs land/heartland for the rocks (-Land) and the film places. Writes placement\mos_eisley.usd, homestead.usd, region.usd and
# placement\sites\{homestead,palace,pit}.json.
param(
    [string]$Out = 'C:\Users\tilak\tatooine-master\placement',
    [string]$Protos = 'C:\Users\tilak\tatooine-master\placement\work\protos_tm',
    [string]$Land = '',
    [string[]]$Lands = @(),
    [string]$Hython = 'C:\Program Files\Side Effects Software\Houdini 22.0.508\bin\hython.exe',
    [string]$Python = 'C:\Users\tilak\houdini-terrain\venv\Scripts\python.exe'
)
$ErrorActionPreference = 'Stop'
$env:OMP_NUM_THREADS = 4; $env:OPENBLAS_NUM_THREADS = 4; $env:HOUDINI_MAXTHREADS = 4
$t = $PSScriptRoot
$w = "$Out\work\region"
function Step($exe, [string[]]$a) {
    & $exe @a 2>&1 | Select-Object -Last 1
    if ($LASTEXITCODE -ne 0) { throw "failed: $exe $($a -join ' ')" }
}
Step $Python @('-u', "$t\town.py", "$w\town")
Step $Hython @("$t\town_usd.py", "$w\town", "$Out\mos_eisley.usd")
Step $Python @('-u', "$t\sites_region.py", "$w\sites")
Step $Python @('-u', "$t\heartland.py", "$w\heartland")
$rk = @('-u', "$t\rocks_region.py", $Protos, "$w\rocks"); if ($Land) { $rk += @('--land', $Land) } elseif ($Lands) { $rk += @('--lands') + $Lands }
Step $Python $rk
Step $Hython @("$t\region_usd.py", $Protos, "$w\rocks", "$w\sites", $Out)
foreach ($f in 'mos_eisley', 'homestead', 'region') { Step $Hython @("$t\check.py", "$Out\$f.usd") }

# the film places of the heartland (Mos Espa, Anchorhead, Tosche Station, the palace, the pit, the krayt skeleton, the
# escape pod, the Tusken camp): placed only where a land tile holds the centre; the rest get placement\sites\<id>.json
Step $Hython @("$t\heartland_usd.py", "$w\heartland", $Out)

