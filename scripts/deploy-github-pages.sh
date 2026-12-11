#!/usr/bin/env bash
# deploy-github-pages.sh — build and publish the static site to GitHub Pages
# (free interim hosting; repo zaidabbasi/zaidabbasi.github.io).
# Requires: gh authenticated with repo scope, npm dependencies installed.
set -euo pipefail
cd "$(dirname "$0")/.."

PAGES_REPO="zaidabbasi/zaidabbasi.github.io"
DEPLOY_DIR="$(mktemp -d /tmp/szs-pages-deploy.XXXXXX)"
trap 'rm -rf "$DEPLOY_DIR"' EXIT

echo "==> Building"
npm run build

echo "==> Preparing deploy directory"
cp -R dist/ "$DEPLOY_DIR/"
touch "$DEPLOY_DIR/.nojekyll"   # keep _astro/ assets (Jekyll would skip them)

echo "==> Pushing to $PAGES_REPO"
cd "$DEPLOY_DIR"
git init -q -b main
git config user.name "QiblaCloud Build Agent"
git config user.email "agent@qiblacloud.invalid"
git add -A
git commit -q -m "deploy: school website build from yusrazaid/szs @ $(git -C "$OLDPWD" rev-parse --short HEAD 2>/dev/null || echo unknown)"
git remote add origin "https://github.com/$PAGES_REPO.git"
git push -q -f origin main   # deploy repo only — never the source repo

echo "==> Done. Preview: https://zaidabbasi.github.io"
echo "    Custom domain: repo Settings → Pages → szainabschool.com (after DNS cutover, see DEPLOYMENT.md)"
