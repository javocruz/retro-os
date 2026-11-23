#!/bin/bash
# Preflight: catch toolchain problems before building (run once after scaffolding).
# Warns; exits 1 only on hard blockers.
fail=0
warn() { echo "WARN  $*"; }
ok() { echo "ok    $*"; }
d=$(cd "$(dirname "$0")/.." && pwd -P)
pinned=""
[ -f "$d/.npmrc" ] && pinned=$(sed -n 's/^use-node-version=//p' "$d/.npmrc")
[ -z "$pinned" ] && [ -f "$d/.nvmrc" ] && pinned=$(tr -d 'v \n' < "$d/.nvmrc")
[ -z "$pinned" ] && [ -f "$d/.node-version" ] && pinned=$(tr -d 'v \n' < "$d/.node-version")
if [ -n "$pinned" ]; then
  ok "Node pinned for this project: $pinned (pnpm/nvm will use it here)"
elif command -v node >/dev/null; then
  v=$(node -v | sed 's/^v//'); major=${v%%.*}
  if [ "$major" -lt 20 ]; then
    warn "Node $v: current Next.js/Vite/Playwright need Node 20+. Per-project fix (no global change): add 'use-node-version=22.12.0' to .npmrc (pnpm downloads it), or upgrade globally."
  else ok "Node $v"; fi
else warn "Node not installed"; fi
command -v pnpm >/dev/null && ok "pnpm $(pnpm -v)" || warn "pnpm not installed (npm i -g pnpm)"
command -v uv >/dev/null && ok "uv $(uv --version | cut -d' ' -f2)" || true
# Stray JS files in parent folders confuse Next's root detection and tsc's type lookup.
p=$(dirname "$d")
while [ "$p" != "/" ]; do
  for f in package.json package-lock.json pnpm-lock.yaml yarn.lock node_modules; do
    [ -e "$p/$f" ] && warn "$p/$f exists above the project: it can leak into builds. Fix: list types explicitly in tsconfig (compilerOptions.types), set outputFileTracingRoot for Next, or move it."
  done
  p=$(dirname "$p")
done
ls "$HOME/Library/Caches/ms-playwright" >/dev/null 2>&1 && ok "Playwright browsers cached: $(ls "$HOME/Library/Caches/ms-playwright" | tr '\n' ' ')" || warn "No Playwright browsers cached (pnpm exec playwright install chromium)"
exit $fail
