# Build the Psalter Windows app (release\Psalter-Windows.zip) on this computer.
# Run: double-click "Build Windows app.cmd" in the project folder.
#
# Psalter.exe is an Electron shell that doesn't change between versions: this keeps the shell from the
# last Psalter-Windows.zip and puts the newest app files, hub and start-up code inside it.
# (A brand-new shell needs: cd desktop; npm install; npx electron-builder --win, as in .github/workflows/apps.yml.)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root
function Say($t) { Write-Host "`n== $t" -ForegroundColor Cyan }
function Run($exe, [string[]]$a) { & $exe @a; if ($LASTEXITCODE -ne 0) { throw "$exe failed (exit $LASTEXITCODE)" } }

$zip = "$root\release\Psalter-Windows.zip"
$work = "$root\release\.windows-build"
if (-not (Test-Path $zip)) { throw "No $zip to take Psalter.exe from. Build one once with electron-builder (see the note at the top)." }

Say 'Building the app files'
Run 'npm.cmd' @('run', 'build', '-w', '@psalter/web')

Say 'Unpacking Psalter.exe from the last version'
if (Test-Path $work) { Remove-Item -Recurse -Force $work }
Expand-Archive $zip $work
$app = "$work\Psalter\resources\app"
if (-not (Test-Path "$work\Psalter\Psalter.exe")) { throw 'Psalter.exe not found in the old zip.' }

Say 'Putting in the new version'
Remove-Item -Recurse -Force "$app\app"
Copy-Item -Recurse "$root\apps\web\dist" "$app\app"
Remove-Item -Force "$app\app\psalter-hub.zip" -ErrorAction SilentlyContinue
Copy-Item "$root\desktop\main.cjs" "$app\main.cjs" -Force
Copy-Item "$root\tools\psalter-hub\hub.mjs" "$app\hub.mjs" -Force
Copy-Item "$root\apps\web\public\icon-512.png" "$app\icon.png" -Force
$stamp = [int][math]::Floor(([DateTimeOffset]::UtcNow.ToUnixTimeSeconds() - 1767225600) / 60)
$pkg = Get-Content "$root\desktop\package.json" -Raw | ConvertFrom-Json
$ver = (Get-Content "$root\package.json" -Raw | ConvertFrom-Json).version
$pkg.version = $ver
[IO.File]::WriteAllText("$app\package.json", ($pkg | ConvertTo-Json -Depth 10))

Say 'Zipping'
$tmp = "$root\release\Psalter-Windows.new.zip"
if (Test-Path $tmp) { Remove-Item -Force $tmp }
Add-Type -AssemblyName System.IO.Compression.FileSystem
[IO.Compression.ZipFile]::CreateFromDirectory($work, $tmp, [IO.Compression.CompressionLevel]::Optimal, $false)
Move-Item -Force $tmp $zip
# The unzipped copy next to it, ready to run on this laptop. If Psalter is open from there, don't touch it.
$dest = "$root\release\Psalter-Windows"
$open = Get-Process Psalter -ErrorAction SilentlyContinue | Where-Object { $_.Path -like "$dest\*" }
if ($open) {
  $dest = "$root\release\Psalter-Windows-new"
  if (Test-Path $dest) { Remove-Item -Recurse -Force $dest }
}
elseif (Test-Path $dest) { Remove-Item -Recurse -Force $dest }
Move-Item $work $dest

$mb = [math]::Round((Get-Item $zip).Length / 1MB)
Write-Host "`nDone: $zip ($mb MB, version $ver, build $stamp)" -ForegroundColor Green
if ($open) {
  Write-Host "Psalter is open, so the new version is in $dest\Psalter. Save your work, close Psalter, then run Psalter.exe from there (or run this again with Psalter closed to replace the old folder)." -ForegroundColor Yellow
} else {
  Write-Host "On this laptop: run $dest\Psalter\Psalter.exe"
}
if (-not $env:PSALTER_NO_OPEN) { Start-Process explorer.exe "/select,`"$zip`"" }
