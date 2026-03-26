#!/bin/zsh

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
BACKEND_DIR="${ROOT_DIR}/vibestack-backend"
WEB_UI_DIR="${BACKEND_DIR}/web-ui"

RUNTIME_DIR="${TMPDIR:-/tmp}/vibestack-runtime"
mkdir -p "${RUNTIME_DIR}"

BACKEND_PORT=3000
WEBUI_PORT=3010
PLUGIN_PORT=8787

BACKEND_PID_FILE="${RUNTIME_DIR}/backend.pid"
WEBUI_PID_FILE="${RUNTIME_DIR}/webui.pid"
PLUGIN_PID_FILE="${RUNTIME_DIR}/plugin.pid"

BACKEND_LOG="${RUNTIME_DIR}/backend.log"
WEBUI_LOG="${RUNTIME_DIR}/webui.log"
PLUGIN_LOG="${RUNTIME_DIR}/plugin.log"

BACKEND_HEALTH_URL="http://127.0.0.1:${BACKEND_PORT}/health"
WEBUI_HEALTH_URL="http://127.0.0.1:${WEBUI_PORT}"
PLUGIN_HEALTH_URL="http://127.0.0.1:${PLUGIN_PORT}/health"

print_usage() {
  cat <<'EOF'
VibeStack 运行态收口脚本

用法：
  ./scripts/vibestack-runtime.sh start [backend|webui|plugin|all]
  ./scripts/vibestack-runtime.sh stop [backend|webui|plugin|all]
  ./scripts/vibestack-runtime.sh restart [backend|webui|plugin|all]
  ./scripts/vibestack-runtime.sh reset
  ./scripts/vibestack-runtime.sh status
  ./scripts/vibestack-runtime.sh health
  ./scripts/vibestack-runtime.sh logs [backend|webui|plugin]

说明：
  - start：仅启动未运行的服务，不会主动杀掉现有进程
  - stop：停止指定服务
  - restart：先停后起指定服务
  - reset：停止 3000 / 3010 / 8787 三个核心服务后统一重启
  - status：查看端口、PID 与日志位置
  - health：检查后端、WebUI、NLP 插件健康状态
  - logs：查看最近日志
EOF
}

require_cmd() {
  local cmd="$1"
  if ! command -v "${cmd}" >/dev/null 2>&1; then
    echo "缺少命令：${cmd}" >&2
    exit 1
  fi
}

port_pid() {
  local port="$1"
  lsof -tiTCP:"${port}" -sTCP:LISTEN 2>/dev/null | head -n 1 || true
}

is_pid_running() {
  local pid="$1"
  [[ -n "${pid}" ]] && kill -0 "${pid}" 2>/dev/null
}

read_pid_file() {
  local pid_file="$1"
  if [[ -f "${pid_file}" ]]; then
    tr -d '[:space:]' < "${pid_file}"
  fi
}

write_pid_file() {
  local pid_file="$1"
  local pid="$2"
  printf '%s\n' "${pid}" > "${pid_file}"
}

remove_pid_file() {
  local pid_file="$1"
  rm -f "${pid_file}"
}

wait_for_health() {
  local url="$1"
  local name="$2"
  local max_attempts="${3:-20}"
  local attempt=1

  while [[ "${attempt}" -le "${max_attempts}" ]]; do
    if curl -fsS "${url}" >/dev/null 2>&1; then
      echo "✅ ${name} 健康检查通过：${url}"
      return 0
    fi
    sleep 1
    attempt=$((attempt + 1))
  done

  echo "❌ ${name} 健康检查失败：${url}" >&2
  return 1
}

start_backend() {
  local existing_pid
  existing_pid="$(port_pid "${BACKEND_PORT}")"
  if [[ -n "${existing_pid}" ]]; then
    echo "ℹ️ backend 已在运行，PID=${existing_pid}，端口=${BACKEND_PORT}"
    write_pid_file "${BACKEND_PID_FILE}" "${existing_pid}"
    return 0
  fi

  echo "🚀 启动 backend（端口 ${BACKEND_PORT}）"
  (
    cd "${BACKEND_DIR}"
    nohup env HOST=127.0.0.1 PORT="${BACKEND_PORT}" node server.js > "${BACKEND_LOG}" 2>&1 &
    echo $! > "${BACKEND_PID_FILE}"
  )

  wait_for_health "${BACKEND_HEALTH_URL}" "backend"
}

start_webui() {
  local existing_pid
  existing_pid="$(port_pid "${WEBUI_PORT}")"
  if [[ -n "${existing_pid}" ]]; then
    echo "ℹ️ webui 已在运行，PID=${existing_pid}，端口=${WEBUI_PORT}"
    write_pid_file "${WEBUI_PID_FILE}" "${existing_pid}"
    return 0
  fi

  echo "🚀 启动 webui（端口 ${WEBUI_PORT}）"
  (
    cd "${WEB_UI_DIR}"
    nohup env HOST=127.0.0.1 PORT="${WEBUI_PORT}" npm run dev > "${WEBUI_LOG}" 2>&1 &
    echo $! > "${WEBUI_PID_FILE}"
  )

  wait_for_health "${WEBUI_HEALTH_URL}" "webui"
}

start_plugin() {
  local existing_pid
  existing_pid="$(port_pid "${PLUGIN_PORT}")"
  if [[ -n "${existing_pid}" ]]; then
    echo "ℹ️ nlp-plugin 已在运行，PID=${existing_pid}，端口=${PLUGIN_PORT}"
    write_pid_file "${PLUGIN_PID_FILE}" "${existing_pid}"
    return 0
  fi

  echo "🚀 启动 nlp-plugin（端口 ${PLUGIN_PORT}）"
  (
    cd "${BACKEND_DIR}"
    nohup python3 -m uvicorn nlp_plugin.app:app --host 127.0.0.1 --port "${PLUGIN_PORT}" --app-dir . > "${PLUGIN_LOG}" 2>&1 &
    echo $! > "${PLUGIN_PID_FILE}"
  )

  wait_for_health "${PLUGIN_HEALTH_URL}" "nlp-plugin"
}

stop_service() {
  local service="$1"
  local port="$2"
  local pid_file="$3"

  local pid=""
  pid="$(read_pid_file "${pid_file}")"

  if [[ -z "${pid}" ]] || ! is_pid_running "${pid}"; then
    pid="$(port_pid "${port}")"
  fi

  if [[ -z "${pid}" ]]; then
    echo "ℹ️ ${service} 当前未运行"
    remove_pid_file "${pid_file}"
    return 0
  fi

  echo "🛑 停止 ${service}，PID=${pid}"
  kill "${pid}" 2>/dev/null || true

  local attempt=1
  while is_pid_running "${pid}" && [[ "${attempt}" -le 10 ]]; do
    sleep 1
    attempt=$((attempt + 1))
  done

  if is_pid_running "${pid}"; then
    echo "⚠️ ${service} 未在预期时间内退出，执行强制停止"
    kill -9 "${pid}" 2>/dev/null || true
  fi

  remove_pid_file "${pid_file}"
}

show_service_status() {
  local name="$1"
  local port="$2"
  local pid_file="$3"
  local log_file="$4"
  local pid
  pid="$(port_pid "${port}")"
  local recorded
  recorded="$(read_pid_file "${pid_file}")"

  if [[ -n "${pid}" ]]; then
    echo "✅ ${name} 运行中 | 端口=${port} | PID=${pid} | 记录PID=${recorded:-无} | 日志=${log_file}"
  else
    echo "❌ ${name} 未运行 | 端口=${port} | 记录PID=${recorded:-无} | 日志=${log_file}"
  fi
}

show_health() {
  local overall_ok=0

  if curl -fsS "${BACKEND_HEALTH_URL}" >/dev/null 2>&1; then
    echo "✅ backend 健康：${BACKEND_HEALTH_URL}"
  elif [[ -n "$(port_pid "${BACKEND_PORT}")" ]]; then
    echo "⚠️ backend HTTP 校验失败，但端口 ${BACKEND_PORT} 正在监听：${BACKEND_HEALTH_URL}"
  else
    echo "❌ backend 异常：${BACKEND_HEALTH_URL}"
    overall_ok=1
  fi

  if curl -fsS "${WEBUI_HEALTH_URL}" >/dev/null 2>&1; then
    echo "✅ webui 可访问：${WEBUI_HEALTH_URL}"
  elif [[ -n "$(port_pid "${WEBUI_PORT}")" ]]; then
    echo "⚠️ webui HTTP 校验失败，但端口 ${WEBUI_PORT} 正在监听：${WEBUI_HEALTH_URL}"
  else
    echo "❌ webui 异常：${WEBUI_HEALTH_URL}"
    overall_ok=1
  fi

  if curl -fsS "${PLUGIN_HEALTH_URL}" >/dev/null 2>&1; then
    echo "✅ nlp-plugin 健康：${PLUGIN_HEALTH_URL}"
  elif [[ -n "$(port_pid "${PLUGIN_PORT}")" ]]; then
    echo "⚠️ nlp-plugin HTTP 校验失败，但端口 ${PLUGIN_PORT} 正在监听：${PLUGIN_HEALTH_URL}"
  else
    echo "❌ nlp-plugin 异常：${PLUGIN_HEALTH_URL}"
    overall_ok=1
  fi

  return "${overall_ok}"
}

show_logs() {
  local service="${1:-}"
  case "${service}" in
    backend)
      tail -n 80 "${BACKEND_LOG}" 2>/dev/null || echo "暂无 backend 日志"
      ;;
    webui)
      tail -n 80 "${WEBUI_LOG}" 2>/dev/null || echo "暂无 webui 日志"
      ;;
    plugin)
      tail -n 80 "${PLUGIN_LOG}" 2>/dev/null || echo "暂无 nlp-plugin 日志"
      ;;
    *)
      echo "请指定日志服务：backend | webui | plugin" >&2
      exit 1
      ;;
  esac
}

start_target() {
  local target="${1:-all}"
  case "${target}" in
    backend) start_backend ;;
    webui) start_webui ;;
    plugin) start_plugin ;;
    all)
      start_backend
      start_plugin
      start_webui
      ;;
    *)
      echo "未知服务：${target}" >&2
      exit 1
      ;;
  esac
}

stop_target() {
  local target="${1:-all}"
  case "${target}" in
    backend) stop_service "backend" "${BACKEND_PORT}" "${BACKEND_PID_FILE}" ;;
    webui) stop_service "webui" "${WEBUI_PORT}" "${WEBUI_PID_FILE}" ;;
    plugin) stop_service "nlp-plugin" "${PLUGIN_PORT}" "${PLUGIN_PID_FILE}" ;;
    all)
      stop_service "webui" "${WEBUI_PORT}" "${WEBUI_PID_FILE}"
      stop_service "backend" "${BACKEND_PORT}" "${BACKEND_PID_FILE}"
      stop_service "nlp-plugin" "${PLUGIN_PORT}" "${PLUGIN_PID_FILE}"
      ;;
    *)
      echo "未知服务：${target}" >&2
      exit 1
      ;;
  esac
}

restart_target() {
  local target="${1:-all}"
  stop_target "${target}"
  start_target "${target}"
}

reset_all() {
  echo "♻️ 执行运行态重置：停止并重启 backend / plugin / webui"
  stop_target all
  start_target all
}

main() {
  require_cmd "curl"
  require_cmd "lsof"
  require_cmd "kill"

  local command="${1:-}"
  local target="${2:-all}"

  case "${command}" in
    start)
      start_target "${target}"
      ;;
    stop)
      stop_target "${target}"
      ;;
    restart)
      restart_target "${target}"
      ;;
    reset)
      reset_all
      ;;
    status)
      show_service_status "backend" "${BACKEND_PORT}" "${BACKEND_PID_FILE}" "${BACKEND_LOG}"
      show_service_status "webui" "${WEBUI_PORT}" "${WEBUI_PID_FILE}" "${WEBUI_LOG}"
      show_service_status "nlp-plugin" "${PLUGIN_PORT}" "${PLUGIN_PID_FILE}" "${PLUGIN_LOG}"
      ;;
    health)
      show_health
      ;;
    logs)
      show_logs "${2:-}"
      ;;
    ""|-h|--help|help)
      print_usage
      ;;
    *)
      echo "未知命令：${command}" >&2
      print_usage
      exit 1
      ;;
  esac
}

main "$@"
