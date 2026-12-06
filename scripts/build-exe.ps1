# 重新打包 LED 大屏（目录版）
# 用法（在 zhongzhou-work/ 目录下）：
#   powershell -ExecutionPolicy Bypass -File scripts\build-exe.ps1

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

$python = (Get-Command python -ErrorAction SilentlyContinue).Source
if (-not $python) { throw "找不到 python，请先安装 Python 3.10+" }

$target = Join-Path $root "dist\中轴寻迹-LED"
$app = Join-Path $target "app"
$stage = Join-Path $root "dist\_build"

Write-Host "== 1/4 复制站点 =="
if (Test-Path $app) { Remove-Item $app -Recurse -Force }
New-Item -ItemType Directory -Force -Path $app | Out-Null

$files = @("index.html", "led.html", "package.json", ".nojekyll")
foreach ($f in $files) {
    if (Test-Path (Join-Path $root $f)) { Copy-Item (Join-Path $root $f) $app -Force }
}
$dirs = @("js", "css", "assets", "scenes", "games", "yanmen", "liu", "echo")
foreach ($d in $dirs) {
    if (Test-Path (Join-Path $root $d)) { Copy-Item (Join-Path $root $d) $app -Recurse -Force }
}
$srcAssets = Join-Path $app "assets\source"
if (Test-Path $srcAssets) { Remove-Item $srcAssets -Recurse -Force }

$count = (Get-ChildItem $app -Recurse -File).Count
$size = [math]::Round(((Get-ChildItem $app -Recurse -File | Measure-Object Length -Sum).Sum / 1MB), 1)
Write-Host "   站点 $count 个文件 / $size MB"

Write-Host "== 2/4 检查 PyInstaller =="
& $python -c "import PyInstaller" 2>$null
if ($LASTEXITCODE -ne 0) {
    Write-Host "   未安装，正在安装…"
    & $python -m pip install --quiet pyinstaller
}

Write-Host "== 3/4 打包（目录版）=="
if (Test-Path $stage) { Remove-Item $stage -Recurse -Force }
Push-Location (Join-Path $root "launcher")
try {
    & $python -m PyInstaller --noconfirm --clean --onedir --noconsole `
        --name "zhongzhou-led" `
        --distpath $stage `
        --workpath (Join-Path $root "launcher\build") `
        launcher.py | Out-Null
} finally {
    Pop-Location
}

$built = Join-Path $stage "zhongzhou-led"
if (-not (Test-Path (Join-Path $built "zhongzhou-led.exe"))) { throw "打包失败，没有生成 exe" }

Write-Host "== 4/4 组装发布目录 =="
$oldInternal = Join-Path $target "_internal"
if (Test-Path $oldInternal) { Remove-Item $oldInternal -Recurse -Force }
Get-ChildItem $built | ForEach-Object {
    Copy-Item $_.FullName -Destination $target -Recurse -Force
}
Copy-Item (Join-Path $root "launcher\start-kiosk.bat") $target -Force
Copy-Item (Join-Path $root "launcher\start-browser.bat") $target -Force
Copy-Item (Join-Path $root "launcher\使用说明.md") $target -Force

$exe = Join-Path $target "zhongzhou-led.exe"
$total = [math]::Round(((Get-ChildItem $target -Recurse -File | Measure-Object Length -Sum).Sum / 1MB), 1)
Write-Host ""
Write-Host "完成：$target"
Write-Host "   exe: $(Split-Path -Leaf $exe) ($([math]::Round((Get-Item $exe).Length/1MB,1)) MB)"
Write-Host "   整包: $total MB"
