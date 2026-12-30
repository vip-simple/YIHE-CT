#!/usr/bin/env bash
# 本地一键演示：构建 → 迁移本地 D1 → 灌演示数据 → 起本地服务。
# 只影响本地（.wrangler 里的本地库），不碰线上。
set -euo pipefail
cd "$(dirname "$0")/.."

echo "==> 1/5 构建（含类型检查）"
npm run build

echo "==> 2/5 单元测试"
npm test || true

echo "==> 3/5 迁移本地 D1"
npx wrangler d1 migrations apply yihe-db --local

echo "==> 4/5 灌入演示数据"
node scripts/seed-local-d1.mjs
npx wrangler d1 execute yihe-db --local --file .wrangler/tmp-seed.sql

echo "==> 5/5 启动服务（本地 Functions + D1 :8788，前端 :5176）"
npm run pages:dev &
PAGES_PID=$!
sleep 4
VITE_API_TARGET=http://127.0.0.1:8788 npm run dev &
VITE_PID=$!

cleanup() { kill "$PAGES_PID" "$VITE_PID" 2>/dev/null || true; }
trap cleanup EXIT

echo
echo "=============================================================="
echo "  打开浏览器访问  http://localhost:5176"
echo "  登录账号        admin / admin123"
echo "  Ctrl+C 退出并关闭两个服务"
echo "=============================================================="
wait
