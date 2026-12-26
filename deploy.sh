#!/bin/sh
# Собирает приложение и публикует dist в ветку gh-pages (GitHub Pages).
set -e
cd "$(dirname "$0")"
npm run build
url=$(git remote get-url origin)
name=$(git config user.name)
email=$(git config user.email)
rev=$(git rev-parse --short HEAD)
rm -rf dist/.git
cd dist
touch .nojekyll
git init -q -b gh-pages
git add -A
git -c user.name="$name" -c user.email="$email" commit -q -m "Deploy $rev"
git push -q --force "$url" gh-pages
rm -rf .git
