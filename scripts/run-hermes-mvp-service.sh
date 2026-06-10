#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
VENV_PYTHON="$ROOT_DIR/.venv/hermes-mvp/bin/python"
SERVICE_FILE="$ROOT_DIR/modules/agent-harness/hermes_mvp_service.py"

if [ ! -x "$VENV_PYTHON" ]; then
  echo "[tad-os-hermes-mvp] 未找到虚拟环境，请先运行 npm run hermes:mvp:setup"
  exit 1
fi

exec "$VENV_PYTHON" "$SERVICE_FILE"
