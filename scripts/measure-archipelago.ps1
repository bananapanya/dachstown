#requires -Version 7.2
# Measure the release app and its own WebView2 processes at the minimum window size.
param(
    [string]$Executable = (Join-Path $PSScriptRoot "../src-tauri/target/release/dachstown.exe"),
    [ValidateRange(3,60)][int]$SampleSeconds = 5
)
$ErrorActionPreference = "Stop"
Add-Type -AssemblyName UIAutomationClient,UIAutomationTypes
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class DachsMeasureWindow {
    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    static extern IntPtr FindWindowEx(IntPtr parent, IntPtr after, string cls, string title);
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr window, out uint pid);
    [DllImport("user32.dll")] static extern bool IsIconic(IntPtr window);
    public static bool Minimized(uint pid) {
        IntPtr window = IntPtr.Zero;
        while ((window = FindWindowEx(IntPtr.Zero, window, null, "DachsTown")) != IntPtr.Zero) {
            GetWindowThreadProcessId(window, out uint owner);
            if (owner == pid && IsIconic(window)) return true;
        }
        return false;
    }
}
'@
$binary = (Resolve-Path -LiteralPath $Executable).Path
$folder = Join-Path ([IO.Path]::GetTempPath()) ("dachstown-measure-" + [guid]::NewGuid().ToString("N"))
[void](New-Item -ItemType Directory -Path $folder)
@{ theme="archipelago"; time="day"; mode="window"; board=$true; hotkey=$false; auto_update=$false; alert=$false; done=$false } |
    ConvertTo-Json | Set-Content -Encoding utf8NoBOM -LiteralPath (Join-Path $folder "options.json")
'{}' | Set-Content -Encoding utf8NoBOM -LiteralPath (Join-Path $folder "town.json")
$info = [Diagnostics.ProcessStartInfo]::new($binary)
$info.UseShellExecute = $false
$info.WindowStyle = [Diagnostics.ProcessWindowStyle]::Hidden
$info.Environment["DACHSTOWN_DATA"] = $folder
$info.Environment["CLAUDE_CONFIG_DIR"] = Join-Path $folder "claude"
$info.Environment["CODEX_HOME"] = Join-Path $folder "codex"
$info.Environment["WEBVIEW2_USER_DATA_FOLDER"] = Join-Path $folder "webview"
$app = [Diagnostics.Process]::Start($info)

function Find-Control([string[]]$Names) {
    $element = [System.Windows.Automation.AutomationElement]
    $process = [System.Windows.Automation.PropertyCondition]::new($element::ProcessIdProperty,$app.Id)
    $until = [datetime]::UtcNow.AddSeconds(30)
    do {
        $window = $element::RootElement.FindFirst([System.Windows.Automation.TreeScope]::Children,$process)
        if ($window) {
            $items = $window.FindAll([System.Windows.Automation.TreeScope]::Descendants,[System.Windows.Automation.Condition]::TrueCondition)
            foreach ($item in $items) {
                if ($item.Current.Name -in $Names) { return $item }
            }
        }
        Start-Sleep -Milliseconds 200
    } while (!$app.HasExited -and [datetime]::UtcNow -lt $until)
    throw "Window control unavailable: $($Names -join ' / ')"
}
function Press-Control($Control) {
    $Control.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern).Invoke()
}
function Read-Processes {
    $web = Get-CimInstance Win32_Process -Filter "Name='msedgewebview2.exe'" -Property ProcessId,ParentProcessId
    $ids = [Collections.Generic.List[int]]::new()
    $ids.Add($app.Id)
    for ($i=0; $i -lt $ids.Count; $i++) {
        foreach ($child in $web) {
            if ($child.ParentProcessId -eq $ids[$i]) { $ids.Add($child.ProcessId) }
        }
    }
    $data = @{}
    foreach ($p in Get-Process -Id $ids.ToArray() -ErrorAction SilentlyContinue) {
        $data[$p.Id] = @{ cpu=$p.TotalProcessorTime.TotalSeconds; memory=$p.PrivateMemorySize64 }
    }
    return $data
}
function Measure-Scene([string]$Name) {
    Start-Sleep -Seconds 5
    $previous = Read-Processes
    $clock = [Diagnostics.Stopwatch]::StartNew()
    $appTime = $webTime = $appMemory = $webMemory = 0.0
    for ($n=0; $n -lt 3; $n++) {
        Start-Sleep -Seconds $SampleSeconds
        $next = Read-Processes
        foreach ($id in $next.Keys) {
            $delta = if ($previous.ContainsKey($id)) { [Math]::Max(0.0,$next[$id].cpu - $previous[$id].cpu) } else { 0.0 }
            if ($id -eq $app.Id) { $appTime += $delta; $appMemory += $next[$id].memory }
            else { $webTime += $delta; $webMemory += $next[$id].memory }
        }
        $previous = $next
    }
    $capacity = $clock.Elapsed.TotalSeconds * [Environment]::ProcessorCount
    [pscustomobject]@{
        Scene=$Name
        AppCpuPct=[Math]::Round(100*$appTime/$capacity,2)
        WebViewCpuPct=[Math]::Round(100*$webTime/$capacity,2)
        TotalCpuPct=[Math]::Round(100*($appTime+$webTime)/$capacity,2)
        AppPrivateMiB=[Math]::Round($appMemory/3/1MB,1)
        WebViewPrivateMiB=[Math]::Round($webMemory/3/1MB,1)
    }
}
try {
    $compact = Find-Control @("최소 크기로","Resize to minimum")
    if ($compact.Current.IsEnabled) {
        Press-Control $compact
        $null = Find-Control @("이전 창 크기로","Restore window size")
    }
    $null = Find-Control @("고지대 마을로","Village")
    Measure-Scene "Lookout"
    Press-Control (Find-Control @("고지대 마을로","Village"))
    $null = Find-Control @("전망대로","Lookout")
    Measure-Scene "Village"
    Press-Control (Find-Control @("최소화","Minimize"))
    $deadline = [datetime]::UtcNow.AddSeconds(8)
    while (![DachsMeasureWindow]::Minimized($app.Id)) {
        if ([datetime]::UtcNow -gt $deadline) { throw "Window did not minimize." }
        Start-Sleep -Milliseconds 100
    }
    Measure-Scene "Hidden"
} finally {
    if (!$app.HasExited) { $app.Kill(); $app.WaitForExit() }
    $app.Dispose()
    # Remove only the unique benchmark profile created by this invocation.
    $tempRoot = [IO.Path]::TrimEndingDirectorySeparator([IO.Path]::GetFullPath([IO.Path]::GetTempPath()))
    if ([IO.Path]::GetDirectoryName([IO.Path]::GetFullPath($folder)) -eq $tempRoot -and
        [IO.Path]::GetFileName($folder) -match '^dachstown-measure-[a-f0-9]{32}$') {
        Remove-Item -LiteralPath $folder -Recurse -Force -ErrorAction SilentlyContinue
    }
}
