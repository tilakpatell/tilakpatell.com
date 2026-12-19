<#
.SYNOPSIS
  Reusable detached worker dispatcher for the 4-tier Claude-first hierarchy (while Codex is capped until Dec 25, 2026)
  with bidirectional failover support.
.NOTES
  Hierarchy (Owner 2026-12-19T02:16Z):
    Gemini Neon XHigh -> Thin Gemini Subagent ->
      Claude Fable 5.2 (--model claude-fable-5-2 --effort medium, ONLY when managing Sonnet workers!)
      OR Claude Opus 5.5 (--model opus / claude-opus-5-5, default standalone heavy worker)
      -> Claude Sonnet (--model sonnet)
  Hard rule: 'fable' / 'claude-fable-5-2' THROWS unless -Effort medium is explicitly passed!
  Always pass --model explicitly (settings.json defaults to claude-fable-5-2).
  -CoDesign note: keep Codex architecture review paused until Codex quota resets Dec 25, 2026 (opt-in via -FallbackToCodex).
#>
param(
    [Parameter(Mandatory = $true)][string]$JobId,
    [ValidateSet('claude', 'codex')][string]$Engine = 'claude',
    [string]$Model = '',
    [ValidateSet('', 'low', 'medium', 'high', 'xhigh', 'max')][string]$Effort = '',
    [string]$FallbackModel = '',
    [Parameter(Mandatory = $true)][string]$WorkDir,
    [Parameter(Mandatory = $true)][string]$PromptFile,
    [string]$AddDir = '',
    [ValidateSet('read-only', 'workspace-write', 'danger-full-access')][string]$Sandbox = 'danger-full-access',
    [switch]$FallbackToCodex,
    [switch]$NoFallbackToCodex,
    [switch]$NoFallbackToClaude
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

if ($Engine -eq 'claude' -and [string]::IsNullOrWhiteSpace($Model)) {
    $Model = 'opus'
}
if ($Model -match '(?i)fable' -and $Effort -ne 'medium') {
    throw "FORBIDDEN MODEL '$Model' with Effort='$Effort': 'fable' / 'claude-fable-5-2' is ONLY allowed with -Effort medium (managing Sonnet workers). Use 'opus', 'sonnet', or pass -Effort medium."
}
if ($Engine -eq 'claude' -and [string]::IsNullOrWhiteSpace($FallbackModel) -and $Model -notmatch '(?i)^sonnet') {
    $FallbackModel = 'sonnet'
}
if (-not (Test-Path -LiteralPath $WorkDir)) {
    throw "WorkDir does not exist: $WorkDir"
}
if (-not (Test-Path -LiteralPath $PromptFile)) {
    throw "PromptFile does not exist: $PromptFile"
}

# Codex is capped until Dec 25, 2026 — fallback to Codex is opt-in only via -FallbackToCodex.
$effectiveFallbackToCodex = ($Engine -eq 'claude') -and $FallbackToCodex.IsPresent -and (-not $NoFallbackToCodex.IsPresent)
$effectiveFallbackToClaude = ($Engine -eq 'codex') -and (-not $NoFallbackToClaude.IsPresent)

$workersRoot = 'C:\Users\tilak\tatooine-master\work\_workers'
$jobDir = Join-Path $workersRoot $JobId
New-Item -ItemType Directory -Force -Path $jobDir | Out-Null

$promptCopy = Join-Path $jobDir 'prompt.txt'
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)
$promptText = [System.IO.File]::ReadAllText((Resolve-Path -LiteralPath $PromptFile).Path, $utf8NoBom)
[System.IO.File]::WriteAllText($promptCopy, $promptText, $utf8NoBom)

$statusFile = Join-Path $jobDir 'status.json'
$stdoutLog = Join-Path $jobDir 'stdout.log'
$stderrLog = Join-Path $jobDir 'stderr.log'
$runnerScript = Join-Path $jobDir 'run_job.ps1'
$dispatchPath = $PSCommandPath

$codexExe = 'C:\Users\tilak\AppData\Local\Programs\OpenAI\Codex\bin\codex.exe'
$claudeExe = 'C:\Users\tilak\AppData\Roaming\npm\node_modules\@anthropic-ai\claude-code\bin\claude.exe'
if (-not (Test-Path -LiteralPath $claudeExe)) {
    $claudeExe = 'C:\Users\tilak\AppData\Roaming\npm\claude.cmd'
}

$isGitRepo = (Test-Path -LiteralPath (Join-Path $WorkDir '.git'))
$startedAt = (Get-Date).ToUniversalTime().ToString('o')

$cfg = [ordered]@{
    jobId            = $JobId
    engine           = $Engine
    model            = $Model
    effort           = $Effort
    fallbackModel    = $FallbackModel
    workDir          = (Resolve-Path -LiteralPath $WorkDir).Path
    addDir           = $AddDir
    sandbox          = $Sandbox
    isGitRepo        = $isGitRepo
    fallbackToCodex  = $effectiveFallbackToCodex
    fallbackToClaude = $effectiveFallbackToClaude
    promptFile       = $promptCopy
    statusFile       = $statusFile
    stdoutLog        = $stdoutLog
    stderrLog        = $stderrLog
    codexExe         = $codexExe
    claudeExe        = $claudeExe
    dispatchPath     = $dispatchPath
    startedAt        = $startedAt
}
$cfgB64 = [Convert]::ToBase64String($utf8NoBom.GetBytes(($cfg | ConvertTo-Json -Compress)))

$runnerBody = @'
$ErrorActionPreference = 'Continue'
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)
$cfg = [System.Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('__CFG_B64__')) | ConvertFrom-Json

function Write-Status([string]$state, $exitCode, [string]$note = '', [int]$childPid = 0) {
    $obj = [ordered]@{
        jobId         = $cfg.jobId
        engine        = $cfg.engine
        model         = $cfg.model
        effort        = $cfg.effort
        fallbackModel = $cfg.fallbackModel
        pid           = $childPid
        wrapperPid    = $PID
        workDir       = $cfg.workDir
        startedAt     = $cfg.startedAt
        state         = $state
        exitCode      = $exitCode
        finishedAt    = $(if ($state -eq 'RUNNING') { $null } else { (Get-Date).ToUniversalTime().ToString('o') })
        note          = $note
    }
    $json = $obj | ConvertTo-Json -Depth 4
    [System.IO.File]::WriteAllText($cfg.statusFile, $json + "`n", $utf8NoBom)
}

if ($cfg.model -match '(?i)fable' -and $cfg.effort -ne 'medium') {
    Write-Status -state 'FAILED' -exitCode 2 -note 'Forbidden fable without effort=medium'
    exit 2
}

$exe = if ($cfg.engine -eq 'codex') { $cfg.codexExe } else { $cfg.claudeExe }
$argsList = New-Object System.Collections.Generic.List[string]

if ($cfg.engine -eq 'codex') {
    $argsList.Add('exec')
    if (-not [string]::IsNullOrWhiteSpace($cfg.model)) {
        $argsList.Add('-m')
        $argsList.Add($cfg.model)
    }
    if ($cfg.sandbox -eq 'danger-full-access') {
        $argsList.Add('--dangerously-bypass-approvals-and-sandbox')
    } else {
        $argsList.Add('-s')
        $argsList.Add($cfg.sandbox)
    }
    if (-not $cfg.isGitRepo) {
        $argsList.Add('--skip-git-repo-check')
    }
    $argsList.Add('-C')
    $argsList.Add($cfg.workDir)
    if (-not [string]::IsNullOrWhiteSpace($cfg.addDir)) {
        $argsList.Add('--add-dir')
        $argsList.Add($cfg.addDir)
    }
    $argsList.Add('-')
} else {
    $argsList.Add('-p')
    $argsList.Add('--model')
    $argsList.Add($cfg.model)
    if (-not [string]::IsNullOrWhiteSpace($cfg.effort)) {
        $argsList.Add('--effort')
        $argsList.Add($cfg.effort)
    }
    if (-not [string]::IsNullOrWhiteSpace($cfg.fallbackModel)) {
        $argsList.Add('--fallback-model')
        $argsList.Add($cfg.fallbackModel)
    }
    $argsList.Add('--dangerously-skip-permissions')
    if (-not [string]::IsNullOrWhiteSpace($cfg.addDir)) {
        $argsList.Add('--add-dir')
        $argsList.Add($cfg.addDir)
    }
}

$psi = New-Object System.Diagnostics.ProcessStartInfo
$psi.FileName = $exe
$psi.WorkingDirectory = $cfg.workDir
$psi.UseShellExecute = $false
$psi.CreateNoWindow = $true
$psi.RedirectStandardInput = $true
$psi.RedirectStandardOutput = $true
$psi.RedirectStandardError = $true
$psi.StandardOutputEncoding = $utf8NoBom
$psi.StandardErrorEncoding = $utf8NoBom

$quotedArgs = foreach ($a in $argsList) {
    if ($a -match '[\s"]') { '"' + ($a -replace '"', '\"') + '"' } else { $a }
}
$psi.Arguments = $quotedArgs -join ' '

$proc = New-Object System.Diagnostics.Process
$proc.StartInfo = $psi

$outWriter = New-Object System.IO.StreamWriter($cfg.stdoutLog, $false, $utf8NoBom)
$errWriter = New-Object System.IO.StreamWriter($cfg.stderrLog, $false, $utf8NoBom)
$outWriter.AutoFlush = $true
$errWriter.AutoFlush = $true

[void]$proc.Start()
Write-Status -state 'RUNNING' -exitCode $null -childPid $proc.Id

$outTask = $proc.StandardOutput.BaseStream.CopyToAsync($outWriter.BaseStream)
$errTask = $proc.StandardError.BaseStream.CopyToAsync($errWriter.BaseStream)

$promptBytes = [System.IO.File]::ReadAllBytes($cfg.promptFile)
$proc.StandardInput.BaseStream.Write($promptBytes, 0, $promptBytes.Length)
$proc.StandardInput.BaseStream.Flush()
$proc.StandardInput.BaseStream.Close()

$proc.WaitForExit()
try { $outTask.Wait(5000) | Out-Null } catch {}
try { $errTask.Wait(5000) | Out-Null } catch {}
$outWriter.Dispose()
$errWriter.Dispose()

$ec = $proc.ExitCode
$outText = ''
if (Test-Path -LiteralPath $cfg.stdoutLog) {
    $outText = [System.IO.File]::ReadAllText($cfg.stdoutLog, $utf8NoBom)
}
$errText = ''
if (Test-Path -LiteralPath $cfg.stderrLog) {
    $errText = [System.IO.File]::ReadAllText($cfg.stderrLog, $utf8NoBom)
}

$refusalRe = '(?i)(I can''t help with|I cannot fulfill|I''m unable to|I cannot assist with|I cannot help with|copyrighted|against my ethical|safety guidelines|I must refuse|usage limit reached|rate limit)'
$codexQuotaRe = '(?i)(hit your usage limit|try again at|usage_limit_exceeded|quota exceeded|rate limit exceeded)'
$isRefused = ($cfg.engine -eq 'claude') -and ($outText -match $refusalRe -or $errText -match $refusalRe)
$isCodexQuota = ($cfg.engine -eq 'codex') -and ($outText -match $codexQuotaRe -or $errText -match $codexQuotaRe)

if ($isRefused) {
    Write-Status -state 'CLAUDE_REFUSED' -exitCode $ec -note 'Refusal/limit phrase detected' -childPid $proc.Id
    if ($cfg.fallbackToCodex) {
        $fbId = "$($cfg.jobId)-codex-fallback"
        & $cfg.dispatchPath -JobId $fbId -Engine 'codex' -WorkDir $cfg.workDir -PromptFile $cfg.promptFile -AddDir $cfg.addDir -Sandbox $cfg.sandbox -NoFallbackToClaude
    }
} elseif ($isCodexQuota) {
    Write-Status -state 'CODEX_QUOTA_EXHAUSTED' -exitCode $ec -note 'Codex usage limit detected' -childPid $proc.Id
    if ($cfg.fallbackToClaude) {
        $fbId = "$($cfg.jobId)-claude-fallback"
        & $cfg.dispatchPath -JobId $fbId -Engine 'claude' -Model 'opus' -WorkDir $cfg.workDir -PromptFile $cfg.promptFile -AddDir $cfg.addDir -NoFallbackToCodex
    }
} elseif ($ec -ne 0) {
    Write-Status -state 'FAILED' -exitCode $ec -note "Exited with code $ec" -childPid $proc.Id
    if ($cfg.fallbackToCodex) {
        $fbId = "$($cfg.jobId)-codex-fallback"
        & $cfg.dispatchPath -JobId $fbId -Engine 'codex' -WorkDir $cfg.workDir -PromptFile $cfg.promptFile -AddDir $cfg.addDir -Sandbox $cfg.sandbox -NoFallbackToClaude
    }
} else {
    Write-Status -state 'DONE' -exitCode 0 -note '' -childPid $proc.Id
}
'@

$runnerBody = $runnerBody.Replace('__CFG_B64__', $cfgB64)
[System.IO.File]::WriteAllText($runnerScript, $runnerBody, $utf8NoBom)

$initStatus = [ordered]@{
    jobId         = $JobId
    engine        = $Engine
    model         = $Model
    effort        = $Effort
    fallbackModel = $FallbackModel
    pid           = 0
    wrapperPid    = 0
    workDir       = (Resolve-Path -LiteralPath $WorkDir).Path
    startedAt     = $startedAt
    state         = 'STARTING'
    exitCode      = $null
    finishedAt    = $null
    note          = ''
}
[System.IO.File]::WriteAllText($statusFile, ($initStatus | ConvertTo-Json -Depth 4) + "`n", $utf8NoBom)

$cmdLine = "powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$runnerScript`""
$res = Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{
    CommandLine      = $cmdLine
    CurrentDirectory = (Resolve-Path -LiteralPath $WorkDir).Path
}
if ($res.ReturnValue -ne 0) {
    throw "Win32_Process.Create failed with ReturnValue=$($res.ReturnValue) for $JobId"
}

[PSCustomObject]@{
    JobId         = $JobId
    Engine        = $Engine
    Model         = $Model
    Effort        = $Effort
    FallbackModel = $FallbackModel
    WrapperPid    = $res.ProcessId
    JobDir        = $jobDir
}
