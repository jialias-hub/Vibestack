#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SEARXNG_DIR="${ROOT_DIR}/tmp/vendor/searxng"
VENV_DIR="${SEARXNG_DIR}/.venv"
SETTINGS_PATH="${ROOT_DIR}/tmp/searxng-local/settings.yml"
HOST="${SEARXNG_HOST:-127.0.0.1}"
PORT="${SEARXNG_PORT:-8890}"
PIP_FLAGS=(
  --trusted-host pypi.org
  --trusted-host files.pythonhosted.org
  --trusted-host pypi.python.org
)

if [ ! -d "${SEARXNG_DIR}" ]; then
  echo "缺少 searxng 源码目录: ${SEARXNG_DIR}" >&2
  exit 1
fi

mkdir -p "$(dirname "${SETTINGS_PATH}")"

if [ ! -d "${VENV_DIR}" ]; then
  python3 -m venv "${VENV_DIR}"
fi

if ! "${VENV_DIR}/bin/python" -c "import searx" >/dev/null 2>&1; then
  "${VENV_DIR}/bin/pip" install "${PIP_FLAGS[@]}" -U pip setuptools wheel pyyaml msgspec typing-extensions pybind11
  "${VENV_DIR}/bin/pip" install "${PIP_FLAGS[@]}" --use-pep517 --no-build-isolation -e "${SEARXNG_DIR}"
fi

export SEARXNG_SETTINGS_PATH="${SETTINGS_PATH}"
export SEARXNG_BIND_ADDRESS="${HOST}"
export SEARXNG_PORT="${PORT}"
export SEARXNG_SECRET="${SEARXNG_SECRET:-tad-os-local-searxng-secret}"
export SEARXNG_LIMITER="false"
export SEARXNG_IMAGE_PROXY="false"

cd "${SEARXNG_DIR}"
exec "${VENV_DIR}/bin/python" -m searx.webapp
