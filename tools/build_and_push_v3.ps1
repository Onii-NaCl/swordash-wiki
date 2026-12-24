$ErrorActionPreference = 'Stop'
$WikiDir = 'D:\_CNTT\_Project\Swordash\anti\Swordash\wiki_web'
$PushScript = 'C:\Users\PC\.gemini\antigravity\brain\895477d4-7b88-4efd-8c34-a353d07fa558\scratch\push_wiki_v2_diff.js'

Write-Host '=== [1/5] Extract Spine 4.1 assets + favicon.jpg (read-only) ===' -ForegroundColor Cyan
python "$WikiDir\tools\extract_spine_web_assets.py"

Write-Host '=== [2/5] Install @esotericsoftware/spine-webgl@4.1.56 ===' -ForegroundColor Cyan
npm --prefix $WikiDir install --save-exact @esotericsoftware/spine-webgl@4.1.56 --fetch-retries=5

Write-Host '=== [3/5] TypeScript check ===' -ForegroundColor Cyan
npm --prefix $WikiDir run typecheck

Write-Host '=== [4/5] Production build ===' -ForegroundColor Cyan
npm --prefix $WikiDir run build

Write-Host '=== [5/5] Push to GitHub Onii-NaCl/swordash-wiki ===' -ForegroundColor Cyan
node $PushScript

Write-Host 'DONE! GitHub Pages will deploy automatically.' -ForegroundColor Green
