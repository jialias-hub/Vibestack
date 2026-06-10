from __future__ import annotations

import os
import subprocess
import sys
from pathlib import Path


WORKSPACE_ROOT = Path(__file__).resolve().parents[1]
VENV_ROOT = WORKSPACE_ROOT / ".venv" / "hermes-mvp"
REQUIREMENTS_FILE = WORKSPACE_ROOT / "modules" / "agent-harness" / "requirements-hermes-mvp.txt"
EXAMPLE_ENV_FILE = WORKSPACE_ROOT / "modules" / "agent-harness" / ".env.hermes-mvp.example"
TARGET_ENV_FILE = WORKSPACE_ROOT / ".env.hermes-mvp"


def run_command(command: list[str]) -> None:
    subprocess.run(command, cwd=WORKSPACE_ROOT, check=True)


def ensure_venv() -> Path:
    python_path = VENV_ROOT / "bin" / "python"
    if python_path.exists():
        return python_path

    VENV_ROOT.parent.mkdir(parents=True, exist_ok=True)
    run_command([sys.executable, "-m", "venv", str(VENV_ROOT)])
    return python_path


def ensure_env_example() -> None:
    if TARGET_ENV_FILE.exists():
        return
    TARGET_ENV_FILE.write_text(EXAMPLE_ENV_FILE.read_text(encoding="utf-8"), encoding="utf-8")


def main() -> None:
    pip_path = VENV_ROOT / "bin" / "pip"
    ensure_venv()

    run_command([
        str(pip_path),
        "install",
        "--trusted-host",
        "pypi.org",
        "--trusted-host",
        "pypi.python.org",
        "--trusted-host",
        "files.pythonhosted.org",
        "-r",
        str(REQUIREMENTS_FILE),
    ])
    ensure_env_example()

    print("")
    print("[tad-os-hermes-mvp] 安装完成。")
    print(f"虚拟环境: {VENV_ROOT}")
    print(f"环境文件: {TARGET_ENV_FILE}")
    print("下一步：")
    print("1. 打开 .env.hermes-mvp 填入模型密钥")
    print("2. 运行 npm run hermes:mvp:start")


if __name__ == "__main__":
    main()
