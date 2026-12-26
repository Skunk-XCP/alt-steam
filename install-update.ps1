$ErrorActionPreference = 'Stop'
$stage = [IO.Path]::GetFullPath($env:ALT_STAGE)
$root = [IO.Path]::GetDirectoryName($stage)
if ([IO.Path]::GetFileName($stage) -cnotmatch '^\.alt-update-[a-zA-Z0-9]{6}$') { throw 'Invalid staging path' }
$exe = [IO.Path]::Combine($root, 'Alt Steam.exe')
$parent = Get-Process -Id ([int]$env:ALT_PARENT)
if ($parent.Path -ne $exe) { throw 'Invalid launcher' }
$archive = [IO.Path]::Combine($stage, 'update.zip')
$sha = [Security.Cryptography.SHA256]::Create()
$stream = [IO.File]::OpenRead($archive)
try {
    if ([BitConverter]::ToString($sha.ComputeHash($stream)).Replace('-', '') -ne $env:ALT_DIGEST) { throw 'Invalid digest' }
} finally { $stream.Dispose(); $sha.Dispose() }
Add-Type -AssemblyName System.IO.Compression.FileSystem
$zip = [IO.Compression.ZipFile]::OpenRead($archive)
try {
    $total = 0L
    foreach ($entry in $zip.Entries) {
        $total += $entry.Length
        if ($total -gt 1GB -or $entry.FullName -cnotmatch '^Alt Steam/(?:[a-zA-Z0-9_@-][a-zA-Z0-9_@. -]*/)*[a-zA-Z0-9_@. -]*$' -or
            $entry.FullName -match '(^|/)\.{1,2}(/|$)') { throw 'Invalid archive' }
    }
} finally { $zip.Dispose() }
[IO.Compression.ZipFile]::ExtractToDirectory($archive, $stage)
$source = [IO.Path]::Combine($stage, 'Alt Steam')
$metadata = Get-Content -Raw -LiteralPath ([IO.Path]::Combine($source, 'resources/app/package.json')) | ConvertFrom-Json
if ($metadata.name -cne 'alt-steam' -or $metadata.version -cne $env:ALT_VERSION -or
    ![IO.File]::Exists([IO.Path]::Combine($source, 'Alt Steam.exe'))) { throw 'Wrong version' }

# Only replace packaged files. Keep unrelated files and the Windows profile intact.
$files = Get-ChildItem -LiteralPath $source -Recurse -File
$changes = [Collections.Stack]::new()
$backup = [IO.Path]::Combine($stage, 'backup')
[void][IO.Directory]::CreateDirectory($backup)
[IO.File]::WriteAllText([IO.Path]::Combine($stage,'ready'), 'ready')
if (!$parent.WaitForExit(60000)) { exit 1 }
function Start-AltSteamWindow([string]$Mode) {
    # Electron can exit early while Windows releases the previous instance.
    for ($attempt = 1; $attempt -le 2; $attempt++) {
        try {
            $client = Start-Process -FilePath $exe -WorkingDirectory $root -ArgumentList $Mode -WindowStyle Normal -PassThru
        } catch {
            if ($attempt -eq 2) { throw }
            Start-Sleep -Milliseconds 1200
            continue
        }
        for ($i = 0; $i -lt 100; $i++) {
            $client.Refresh()
            if ($client.HasExited) { break }
            if ($client.MainWindowHandle -ne [IntPtr]::Zero) { return }
            Start-Sleep -Milliseconds 200
        }
        if (!$client.HasExited) {
            # A second launch asks the running instance to show its window.
            # Never replace the files of a client that is still starting.
            Start-Process -FilePath $exe -WorkingDirectory $root -ArgumentList $Mode -WindowStyle Normal -ErrorAction SilentlyContinue
            return
        }
        if ($attempt -eq 1) { Start-Sleep -Milliseconds 1200 }
    }
    throw 'Client exited before showing a window'
}
$clean = $false
try {
    foreach ($file in $files) {
        $relative = $file.FullName.Substring($source.Length + 1)
        $target = [IO.Path]::Combine($root, $relative)
        $folder = [IO.Path]::GetDirectoryName($target)
        for ($p = $folder; $p -ne $root; $p = [IO.Path]::GetDirectoryName($p)) {
            if ([IO.Directory]::Exists($p) -and ([IO.File]::GetAttributes($p) -band [IO.FileAttributes]::ReparsePoint)) { throw 'Linked directory' }
        }
        [void][IO.Directory]::CreateDirectory($folder)
        $old = $null
        if ([IO.File]::Exists($target)) {
            $old = [IO.Path]::Combine($backup, [string]$changes.Count)
            [IO.File]::Replace($file.FullName, $target, $old)
        } else {
            [IO.File]::Move($file.FullName, $target)
        }
        $changes.Push(@{Target=$target; Old=$old})
    }
    Start-AltSteamWindow '--updated'
    $clean = $true
} catch {
    while ($changes.Count) {
        $change = $changes.Pop()
        if ($change.Old) { [IO.File]::Replace($change.Old, $change.Target, $change.Old + '.failed') }
        else { [IO.File]::Delete($change.Target) }
    }
    $clean = $true
    Start-AltSteamWindow '--update-failed'
} finally {
    if ($clean) { [IO.Directory]::Delete($stage, $true) }
}
