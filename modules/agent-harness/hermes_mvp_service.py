from __future__ import annotations

import json
import os
import traceback
from dataclasses import asdict
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from hermes_profiles import get_profile, list_profiles

try:
    from run_agent import AIAgent
except Exception as import_error:  # pragma: no cover
    AIAgent = None
    HERMES_IMPORT_ERROR = import_error
else:
    HERMES_IMPORT_ERROR = None


WORKSPACE_ROOT = Path(__file__).resolve().parents[2]
ENV_FILE = WORKSPACE_ROOT / ".env.hermes-mvp"
DEFAULT_HOST = "127.0.0.1"
DEFAULT_PORT = 8787
DEFAULT_MODEL_ENV = "TAD_OS_HERMES_MODEL"
DEFAULT_PROVIDER_KIND_ENV = "TAD_OS_HERMES_PROVIDER_KIND"
DEFAULT_PROVIDER_BASE_URL_ENV = "TAD_OS_HERMES_PROVIDER_BASE_URL"
DEFAULT_PROVIDER_API_KEY_ENV = "TAD_OS_HERMES_PROVIDER_API_KEY"
DEFAULT_THINKING_TYPE_ENV = "TAD_OS_HERMES_THINKING_TYPE"
SUPPORTED_KEY_ENV_NAMES = (
    DEFAULT_PROVIDER_API_KEY_ENV,
    "ARK_API_KEY",
    "DASHSCOPE_API_KEY",
    "OPENROUTER_API_KEY",
    "OPENAI_API_KEY",
    "ANTHROPIC_API_KEY",
)
KNOWN_REQUEST_ERRORS = {
    "missing_message": 400,
    "missing_model_configuration": 400,
    "missing_model_api_key": 503,
}


def load_simple_env_file() -> None:
    if not ENV_FILE.exists():
        return

    for raw_line in ENV_FILE.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        key = key.strip()
        value = value.strip().strip('"').strip("'")
        if key and key not in os.environ:
            os.environ[key] = value


def normalize_text(value: object) -> str:
    return value.strip() if isinstance(value, str) else ""


def read_request_model_config(request_payload: dict) -> dict:
    model_config = request_payload.get("model_config")
    if isinstance(model_config, dict):
        return model_config
    return {}


def read_json_body(handler: BaseHTTPRequestHandler) -> dict:
    content_length = int(handler.headers.get("Content-Length", "0") or "0")
    raw_body = handler.rfile.read(content_length) if content_length > 0 else b"{}"
    if not raw_body:
        return {}
    parsed = json.loads(raw_body.decode("utf-8"))
    return parsed if isinstance(parsed, dict) else {}


def write_json(handler: BaseHTTPRequestHandler, status_code: int, payload: dict) -> None:
    body = json.dumps(payload, ensure_ascii=False, indent=2).encode("utf-8")
    handler.send_response(status_code)
    handler.send_header("Content-Type", "application/json; charset=utf-8")
    handler.send_header("Content-Length", str(len(body)))
    handler.end_headers()
    handler.wfile.write(body)


def read_default_model(request_payload: dict | None = None) -> str:
    request_payload = request_payload or {}
    model_config = read_request_model_config(request_payload)
    return normalize_text(model_config.get("model")) or normalize_text(os.getenv(DEFAULT_MODEL_ENV))


def read_provider_kind(request_payload: dict | None = None) -> str:
    request_payload = request_payload or {}
    model_config = read_request_model_config(request_payload)
    return normalize_text(model_config.get("provider_kind")) or normalize_text(os.getenv(DEFAULT_PROVIDER_KIND_ENV)) or "openai-compatible"


def read_provider_base_url(request_payload: dict | None = None) -> str:
    request_payload = request_payload or {}
    model_config = read_request_model_config(request_payload)
    return normalize_text(model_config.get("provider_base_url")) or normalize_text(os.getenv(DEFAULT_PROVIDER_BASE_URL_ENV))


def normalize_sdk_base_url(base_url: str) -> str:
    normalized = normalize_text(base_url)
    if not normalized:
        return ""
    if normalized.endswith("/chat/completions"):
        return normalized[: -len("/chat/completions")]
    return normalized


def read_provider_api_key(request_payload: dict | None = None) -> str:
    request_payload = request_payload or {}
    model_config = read_request_model_config(request_payload)
    request_env_name = normalize_text(model_config.get("provider_api_key_env_name"))
    if request_env_name:
      return normalize_text(os.getenv(request_env_name))
    direct_key = normalize_text(model_config.get("provider_api_key"))
    if direct_key:
      return direct_key
    for env_name in SUPPORTED_KEY_ENV_NAMES:
        value = normalize_text(os.getenv(env_name))
        if value:
            return value
    return ""


def read_thinking_type(request_payload: dict | None = None) -> str:
    request_payload = request_payload or {}
    model_config = read_request_model_config(request_payload)
    return normalize_text(model_config.get("thinking_type")) or normalize_text(os.getenv(DEFAULT_THINKING_TYPE_ENV)) or "enabled"


def build_health_payload() -> dict:
    return {
        "ok": True,
        "service": "tad_os_hermes_mvp",
        "workspaceRoot": str(WORKSPACE_ROOT),
        "hermesImportReady": AIAgent is not None,
        "hermesImportError": str(HERMES_IMPORT_ERROR) if HERMES_IMPORT_ERROR else None,
        "providerKind": read_provider_kind(),
        "providerBaseUrl": read_provider_base_url() or None,
        "modelConfigured": bool(read_default_model()),
        "defaultModel": read_default_model() or None,
        "modelKeyConfigured": bool(read_provider_api_key()),
        "thinkingType": read_thinking_type() or None,
        "profiles": list_profiles(),
    }


def build_agent(profile_id: str, request_payload: dict):
    profile = get_profile(profile_id)
    request_disabled = request_payload.get("disabled_toolsets")
    request_enabled = request_payload.get("enabled_toolsets")
    request_iterations = request_payload.get("max_iterations")
    system_prompt_appendix = normalize_text(request_payload.get("system_prompt_appendix"))
    model = normalize_text(request_payload.get("model")) or read_default_model(request_payload)
    provider_kind = read_provider_kind(request_payload)
    provider_base_url = normalize_sdk_base_url(read_provider_base_url(request_payload))
    provider_api_key = read_provider_api_key(request_payload)
    thinking_type = normalize_text(request_payload.get("thinking_type")) or read_thinking_type(request_payload)

    if not model:
        raise RuntimeError("missing_model_configuration")
    if AIAgent is None:
        raise RuntimeError(f"hermes_import_failed:{HERMES_IMPORT_ERROR}")
    if not provider_api_key:
        raise RuntimeError("missing_model_api_key")

    system_prompt = profile.system_prompt
    if system_prompt_appendix:
        system_prompt = f"{system_prompt}\n\n补充要求：\n{system_prompt_appendix}"

    disabled_toolsets = (
        tuple(item for item in request_disabled if isinstance(item, str) and item.strip())
        if isinstance(request_disabled, list)
        else profile.disabled_toolsets
    )
    enabled_toolsets = (
        tuple(item for item in request_enabled if isinstance(item, str) and item.strip())
        if isinstance(request_enabled, list)
        else profile.enabled_toolsets
    )
    max_iterations = int(request_iterations) if isinstance(request_iterations, int) and request_iterations > 0 else profile.max_iterations

    agent = AIAgent(
        model=model,
        base_url=provider_base_url or None,
        api_key=provider_api_key,
        provider=provider_kind or None,
        quiet_mode=True,
        skip_memory=True,
        skip_context_files=True,
        ephemeral_system_prompt=system_prompt,
        request_overrides={
            "extra_body": {
                "thinking": {
                    "type": thinking_type
                }
            }
        } if thinking_type else None,
        enabled_toolsets=list(enabled_toolsets) if enabled_toolsets else None,
        disabled_toolsets=list(disabled_toolsets) if disabled_toolsets else None,
        max_iterations=max_iterations,
    )
    return agent, profile, model, disabled_toolsets, enabled_toolsets, max_iterations


def run_agent_request(request_payload: dict) -> dict:
    profile_id = normalize_text(request_payload.get("profile")) or "generic_assistant"
    message = normalize_text(request_payload.get("message"))
    conversation_history = request_payload.get("conversation_history")
    conversation_history = conversation_history if isinstance(conversation_history, list) else []

    if not message:
        raise ValueError("missing_message")

    agent, profile, model, disabled_toolsets, enabled_toolsets, max_iterations = build_agent(profile_id, request_payload)
    result = agent.run_conversation(
        user_message=message,
        conversation_history=conversation_history,
    )

    final_response = None
    if isinstance(result, dict):
        final_response = result.get("final_response") or result.get("response")
    if not isinstance(final_response, str) or not final_response.strip():
        final_response = str(result)

    return {
        "ok": True,
        "service": "tad_os_hermes_mvp",
        "profile": asdict(profile),
        "model": model,
        "disabledToolsets": list(disabled_toolsets),
        "enabledToolsets": list(enabled_toolsets),
        "maxIterations": max_iterations,
        "modelConfig": read_request_model_config(request_payload),
        "message": message,
        "conversationHistoryCount": len(conversation_history),
        "finalResponse": final_response,
        "rawResult": result if isinstance(result, dict) else {"value": str(result)},
    }


class HermesMvpRequestHandler(BaseHTTPRequestHandler):
    server_version = "TadOsHermesMvp/0.1"

    def do_GET(self) -> None:  # noqa: N802
        if self.path == "/health":
            write_json(self, 200, build_health_payload())
            return
        if self.path == "/profiles":
            write_json(self, 200, {"ok": True, "profiles": list_profiles()})
            return
        write_json(self, 404, {"ok": False, "error": "not_found"})

    def do_POST(self) -> None:  # noqa: N802
        if self.path != "/run":
            write_json(self, 404, {"ok": False, "error": "not_found"})
            return

        try:
            payload = read_json_body(self)
            result = run_agent_request(payload)
            write_json(self, 200, result)
        except ValueError as error:
            write_json(self, 400, {"ok": False, "error": str(error)})
        except RuntimeError as error:
            error_text = str(error)
            status_code = KNOWN_REQUEST_ERRORS.get(error_text)
            if status_code is not None:
                write_json(self, status_code, {"ok": False, "error": error_text})
                return
            write_json(
                self,
                500,
                {
                    "ok": False,
                    "error": error_text,
                    "traceback": traceback.format_exc(),
                },
            )
        except Exception as error:  # pragma: no cover
            write_json(
                self,
                500,
                {
                    "ok": False,
                    "error": str(error),
                    "traceback": traceback.format_exc(),
                },
            )

    def log_message(self, format_string: str, *args) -> None:
        return


def main() -> None:
    load_simple_env_file()
    host = normalize_text(os.getenv("TAD_OS_HERMES_HOST")) or DEFAULT_HOST
    port_text = normalize_text(os.getenv("TAD_OS_HERMES_PORT"))
    port = int(port_text) if port_text.isdigit() else DEFAULT_PORT
    server = ThreadingHTTPServer((host, port), HermesMvpRequestHandler)
    print(f"[tad-os-hermes-mvp] listening on http://{host}:{port}")
    server.serve_forever()


if __name__ == "__main__":
    main()
