# Build the Psalter Android app (APK) on this computer. Same steps as codemagic.yaml.
# Run:  double-click "Build Android APK.cmd" in the project folder (or: powershell -File scripts\build-apk.ps1)
# Output: release\Psalter-android.apk  (signed with the church key, so it installs over the old app)
#
# Needs (one time): Java 17 (Microsoft OpenJDK) and the Android SDK in %LOCALAPPDATA%\Android\Sdk.
# The signing key stays in Documents\Psalter-signing: it is read here, never copied into the project.

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

function Say($t) { Write-Host "`n== $t" -ForegroundColor Cyan }
function Run($exe, [string[]]$a) { & $exe @a; if ($LASTEXITCODE -ne 0) { throw "$exe failed (exit $LASTEXITCODE)" } }

# ---- tools
$jdk = Get-ChildItem 'C:\Program Files\Microsoft' -Directory -Filter 'jdk-17*' -ErrorAction SilentlyContinue | Sort-Object Name | Select-Object -Last 1
if (-not $jdk) { throw 'Java 17 not found. Install it: winget install Microsoft.OpenJDK.17' }
$env:JAVA_HOME = $jdk.FullName
$sdk = Join-Path $env:LOCALAPPDATA 'Android\Sdk'
if (-not (Test-Path "$sdk\platforms")) { throw "Android SDK not found in $sdk" }
$env:ANDROID_HOME = $sdk; $env:ANDROID_SDK_ROOT = $sdk
$env:Path = "$($jdk.FullName)\bin;$env:Path"
$bt = Get-ChildItem "$sdk\build-tools" -Directory | Sort-Object { [version]($_.Name -replace '[^\d.]', '') } | Select-Object -Last 1

# ---- signing key (private folder outside the project)
$keyDir = @(
  (Join-Path $env:USERPROFILE 'Documents\Psalter-signing'),
  (Join-Path ([Environment]::GetFolderPath('MyDocuments')) 'Psalter-signing')
) | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $keyDir) { $keyDir = Join-Path $env:USERPROFILE 'Documents\Psalter-signing' }
$ks = Join-Path $keyDir 'psalter-release.keystore'
$info = Join-Path $keyDir 'READ ME - keep this safe.txt'
$signed = (Test-Path $ks) -and (Test-Path $info)
if ($signed) {
  $txt = Get-Content $info -Raw
  $pick = { param($label) if ($txt -match "(?m)^\s*$label\s*:\s*(.+?)\s*$") { $Matches[1] } else { $null } }
  $env:PS_KS_PASS = & $pick 'Keystore password'
  $env:PS_KEY_PASS = & $pick 'Key password'
  $alias = & $pick 'Key alias'
  if (-not $env:PS_KS_PASS -or -not $alias) { $signed = $false; Write-Warning 'Could not read the key passwords: making a test-signed APK.' }
  if (-not $env:PS_KEY_PASS) { $env:PS_KEY_PASS = $env:PS_KS_PASS }
} else { Write-Warning "No signing key in $keyDir : making a test-signed APK (phones must uninstall the old app first)." }

# Version: minutes since 2026-01-01, so every build is newer than the last (here, Codemagic or GitHub).
$ver = (Get-Content "$root\package.json" -Raw | ConvertFrom-Json).version
$code = [int][math]::Floor(([DateTimeOffset]::UtcNow.ToUnixTimeSeconds() - 1767225600) / 60)

Say 'Building the app files'
Run 'npm.cmd' @('run', 'build', '-w', '@psalter/web')

Say 'Making the Android project'
Set-Location "$root\mobile"
if (-not (Test-Path 'node_modules\@capacitor\cli')) { Run 'npm.cmd' @('install', '--no-audit', '--no-fund') }
foreach ($d in 'www', 'android') { if (Test-Path $d) { Remove-Item -Recurse -Force $d } }
Copy-Item -Recurse "$root\apps\web\dist" 'www'
Remove-Item -Force 'www\psalter-hub.zip' -ErrorAction SilentlyContinue
Run 'npx.cmd' @('cap', 'add', 'android')

# Icons: the Psalter logo. (The icon generator uses a native module Windows may block, so copy the PNG instead.)
$icon = "$root\apps\web\public\icon-512.png"
$res = 'android\app\src\main\res'
Get-ChildItem $res -Recurse -Filter 'ic_launcher*.png' | ForEach-Object { Copy-Item $icon $_.FullName -Force }
Remove-Item -Recurse -Force "$res\mipmap-anydpi-v26" -ErrorAction SilentlyContinue
Get-ChildItem $res -Recurse -Filter 'splash.png' | ForEach-Object {
  # Plain navy splash (the app shows its own animated logo right after).
  Add-Type -AssemblyName System.Drawing
  $img = [System.Drawing.Image]::FromFile($_.FullName); $w = $img.Width; $h = $img.Height; $img.Dispose()
  $bmp = New-Object System.Drawing.Bitmap $w, $h
  $g = [System.Drawing.Graphics]::FromImage($bmp); $g.Clear([System.Drawing.ColorTranslator]::FromHtml('#14233D'))
  $logo = [System.Drawing.Image]::FromFile($icon); $s = [math]::Min($w, $h) * 0.35
  $g.DrawImage($logo, [float](($w - $s) / 2), [float](($h - $s) / 2), [float]$s, [float]$s)
  $logo.Dispose(); $g.Dispose(); $bmp.Save($_.FullName, [System.Drawing.Imaging.ImageFormat]::Png); $bmp.Dispose()
}

# Permissions: microphone (tuner), camera (QR pairing), keep screen on, local Wi-Fi (hub).
$man = 'android\app\src\main\AndroidManifest.xml'
$perm = @('RECORD_AUDIO', 'MODIFY_AUDIO_SETTINGS', 'CAMERA', 'WAKE_LOCK', 'ACCESS_NETWORK_STATE') | ForEach-Object { "    <uses-permission android:name=`"android.permission.$_`" />" }
$m = Get-Content $man -Raw
$m = $m -replace '(<uses-permission android:name="android.permission.INTERNET" />)', ("`$1`n" + ($perm -join "`n"))
[IO.File]::WriteAllText((Resolve-Path $man), $m)

$gradle = 'android\app\build.gradle'
$gtxt = Get-Content $gradle -Raw
$gtxt = $gtxt -replace 'versionCode 1(\r?\n)', "versionCode $code`$1" -replace 'versionName "1.0"', "versionName `"$ver`""
$gtxt += "`nandroid { lint { checkReleaseBuilds false; abortOnError false } }`n"
[IO.File]::WriteAllText((Resolve-Path $gradle), $gtxt)

# Psalter's own Android code (tablet hub), replacing the generated MainActivity.
$java = 'android\app\src\main\java\church\psalter\app'
New-Item -ItemType Directory -Force $java | Out-Null
Copy-Item 'native\church\psalter\app\*.java' $java -Force
Run 'npx.cmd' @('cap', 'sync', 'android')

Say 'Building the APK (the first time downloads Gradle: a few minutes)'
Set-Location "$root\mobile\android"
New-Item -ItemType Directory -Force "$root\release" | Out-Null
$out = "$root\release\Psalter-android.apk"
if ($signed) {
  Run '.\gradlew.bat' @('assembleRelease', '--no-daemon')
  Run "$($bt.FullName)\zipalign.exe" @('-f', '-p', '4', 'app\build\outputs\apk\release\app-release-unsigned.apk', 'aligned.apk')
  Run "$($bt.FullName)\apksigner.bat" @('sign', '--ks', $ks, '--ks-pass', 'env:PS_KS_PASS', '--ks-key-alias', $alias, '--key-pass', 'env:PS_KEY_PASS', '--out', $out, 'aligned.apk')
  Run "$($bt.FullName)\apksigner.bat" @('verify', $out)
} else {
  Run '.\gradlew.bat' @('assembleDebug', '--no-daemon')
  Copy-Item 'app\build\outputs\apk\debug\app-debug.apk' $out -Force
}
Remove-Item Env:PS_KS_PASS, Env:PS_KEY_PASS -ErrorAction SilentlyContinue
Set-Location $root

$mb = [math]::Round((Get-Item $out).Length / 1MB, 1)
Write-Host "`nDone: $out ($mb MB, version $ver, build $code$(if ($signed) { ', signed with the church key' } else { ', test-signed' }))" -ForegroundColor Green
Write-Host 'Send it to the phone (USB, Messenger, Drive...) and tap it to install.'
if (-not $env:PSALTER_NO_OPEN) { Start-Process explorer.exe "/select,`"$out`"" }
