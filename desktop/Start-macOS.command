#!/bin/bash
set -e
cd -- "$(dirname -- "$0")"
if ! command -v npm >/dev/null; then
  echo '请先安装 Node.js 22.12 或更新版本。https://nodejs.org/'
  read -r -p '按回车关闭。'
  exit 1
fi
if [ ! -f node_modules/electron/path.txt ]; then
  npm ci --ignore-scripts --no-audit --no-fund
  node node_modules/electron/install.js
fi
exec npm start

