# The whole placement of the canyon mouth, on any land folder, in one run.
#
#   powershell -NoProfile -ExecutionPolicy Bypass -File scripts\houdini\world\placement\mouth.ps1 -Land C:\Users\tilak\tatooine-master\land\mouth-v2
#
# Run it from the repository's root, through the desktop's queue:
#   python -I C:\houdini-space\tools\take_place.py <lane> "mouth placement" 30 solve --log <log> -- powershell ... (the line above)
#
# Lays and settles the apron under `wall`, the wash before `walk`, the pavement before `ground`, the near and far
# scatter; joins them under the distance rule; swaps the scanned boulders in near the cameras; writes the USD.
# Near the cameras stones rest and sink on the surfaces lane's drawn ground, when its patches are there.
param(
    [Parameter(Mandatory = $true)][string]$Land,
    [string]$Out = 'C:\Users\tilak\tatooine-master\placement\mouth.usd',
    [string]$Work = 'C:\Users\tilak\tatooine-master\placement\work\run',
    [string]$Protos = 'C:\Users\tilak\tatooine-master\placement\work\protos_tm',
    [string]$Surfaces = 'C:\Users\tilak\tatooine-master\surfaces\ground',
    [string[]]$Scans = @('C:\Users\tilak\tatooine-master\models\namaqualand_boulder_02-limestone'),
    [double]$ScanSinkExtra = 0.10,
    [string]$Hython = 'C:\Program Files\Side Effects Software\Houdini 22.0.508\bin\hython.exe',
    [string]$Python = 'C:\Users\tilak\houdini-terrain\venv\Scripts\python.exe'
)
$ErrorActionPreference = 'Stop'
$env:OMP_NUM_THREADS = 4; $env:OPENBLAS_NUM_THREADS = 4; $env:HOUDINI_MAXTHREADS = 4
$t = Join-Path $PSScriptRoot ''
New-Item -ItemType Directory -Force $Work | Out-Null
$G = @()
foreach ($s in 'near', 'ground', 'walk', 'wall') { if (Test-Path "$Surfaces\$s\height.npy") { $G += @('--ground', "$Surfaces\$s") } }
$plants = "$Work\plants"
function Step($exe, [string[]]$a) {
    & $exe @a 2>&1 | Select-Object -Last 1
    if ($LASTEXITCODE -ne 0) { throw "failed: $exe $($a -join ' ')" }
}
$sw = [Diagnostics.Stopwatch]::StartNew()
# the apron under wall
Step $Python (@('-u', "$t\apron.py", $Land, $Protos, "$Work\apron", '--box', '5160', '1680', '80') + $G)
Step $Hython @("$t\settle.py", "$Work\apron\settle_in.npz", $Protos, "$Work\apron\settle_out.npz")
Step $Python (@('-u', "$t\finish.py", $Land, $Protos, "$Work\apron", '--out', "$Work\apron\out", '--box', '5160', '1680', '80') + $G)
# the wash before walk
Step $Python (@('-u', "$t\wash.py", $Land, $Protos, "$Work\wash", '--start', '5384', '1698', '--length', '140') + $G)
Step $Hython @("$t\settle.py", "$Work\wash\settle_in.npz", $Protos, "$Work\wash\settle_out.npz")
Step $Python (@('-u', "$t\finish.py", $Land, $Protos, "$Work\wash", '--out', "$Work\wash\out", '--box', '5370', '1590', '120') + $G)
# plants near ground, for the contact map, then the pavement before ground
Step $Python @('-u', "$t\plants.py", $Land, $plants, '--box', '5180', '1420.5', '40')
Step $Python (@('-u', "$t\pavement.py", $Land, $Protos, "$Work\pave", '--box', '5180', '1420.5', '40', '--mask') + $G)
Step $Python (@('-u', "$t\finish.py", $Land, $Protos, "$Work\pave", '--out', "$Work\pave\out", '--box', '5180', '1420.5', '40', '--plants', "$plants\plants.npz") + $G)
# the scatter, near and far, out of the boxes above
$ex = @('--exclude', '5160', '1680', '80', '--exclude', '5370', '1590', '120', '--exclude', '5180', '1420.5', '40')
Step $Python (@('-u', "$t\scatter.py", $Land, $Protos, "$Work\near", '--zone', 'near') + $ex + $G)
Step $Python (@('-u', "$t\finish.py", $Land, $Protos, "$Work\near", '--out', "$Work\near\out", '--box', '3976', '776', '2048', '--margin', '0', '--no-contact') + $G)
Step $Python (@('-u', "$t\scatter.py", $Land, $Protos, "$Work\far", '--zone', 'far') + $ex)
Step $Python @('-u', "$t\finish.py", $Land, $Protos, "$Work\far", '--out', "$Work\far\out", '--box', '3976', '776', '2048', '--margin', '0', '--no-contact')
# the vaporator's site on this land
try { Step $Python @('-u', "$t\siting.py", $Land, "$Work\sites", '--thing', 'vaporator') } catch { "siting: $_ (the stones do not need it)" }
# join, swap the scans in, write
Step $Python @('-u', "$t\merge.py", "$Work\all", "$Work\apron\out", "$Work\wash\out", "$Work\pave\out", "$Work\near\out", "$Work\far\out")
$sc = @(); foreach ($m in $Scans) { $sc += @('--model', $m) }
Step $Python (@('-u', "$t\swap.py", "$Work\all", $Protos, "$Work\swap", '--sink-extra', "$ScanSinkExtra") + $sc)
Step $Hython @("$t\usd.py", "$Work\swap\protos", "$Work\swap\placed.npz", $Out, '--tile', 'mouth')
"done in $([int]$sw.Elapsed.TotalMinutes) min: $Out"


