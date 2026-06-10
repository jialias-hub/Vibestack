"use strict";

const {
  WORKBENCH_CHROME_STYLE,
  renderWorkbenchTopNav
} = require("./workbench-chrome");

function renderPlaygroundShell() {
  return `<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>TAD OS Runtime 测试窗口</title>
    <style>
      :root {
        --bg: #f7f2ea;
        --panel: #fffbf4;
        --ink: #1f2933;
        --muted: #66727f;
        --line: rgba(31, 41, 51, 0.14);
        --accent: #9b4a2f;
        --accent-soft: #f6ddcf;
        --ok: #28644a;
        --bad: #9b3f31;
        --workbench-nav-bg: rgba(255, 251, 244, 0.84);
        --workbench-nav-line: rgba(31, 41, 51, 0.12);
        --workbench-nav-mark-bg: #1f2933;
        --workbench-nav-mark-ink: #fffaf4;
        --workbench-nav-muted: #66727f;
        --workbench-nav-pill-bg: rgba(255, 255, 255, 0.72);
        --workbench-nav-pill-line: rgba(31, 41, 51, 0.1);
        --workbench-nav-pill-active-bg: #1f2933;
        --workbench-nav-pill-active-line: #1f2933;
        --workbench-nav-pill-active-ink: #fffaf4;
      }

      * { box-sizing: border-box; }

      body {
        margin: 0;
        min-height: 100vh;
        color: var(--ink);
        font-family: "PingFang SC", "Hiragino Sans GB", "Noto Sans SC", sans-serif;
        background:
          radial-gradient(circle at top left, rgba(155, 74, 47, 0.09), rgba(155, 74, 47, 0) 30%),
          linear-gradient(180deg, #fbf6ee 0%, var(--bg) 58%, #eee5d8 100%);
      }

      .page {
        width: min(1180px, calc(100vw - 32px));
        margin: 0 auto;
        padding: 28px 0 44px;
      }

      ${WORKBENCH_CHROME_STYLE}

      .hero, .panel {
        border: 1px solid var(--line);
        background: rgba(255, 251, 244, 0.92);
        border-radius: 24px;
      }

      .hero {
        padding: clamp(22px, 4vw, 36px);
      }

      .eyebrow {
        display: inline-flex;
        padding: 7px 12px;
        border-radius: 999px;
        color: var(--accent);
        background: var(--accent-soft);
        font-size: 12px;
        font-weight: 800;
        letter-spacing: 0.08em;
      }

      h1 {
        margin: 16px 0 10px;
        font-size: clamp(32px, 5vw, 56px);
        line-height: 1.03;
      }

      p {
        margin: 0;
        color: var(--muted);
        line-height: 1.7;
      }

      .grid {
        display: grid;
        grid-template-columns: minmax(0, 1fr) minmax(320px, 0.72fr);
        gap: 18px;
        margin-top: 18px;
      }

      .panel {
        padding: 18px;
      }

      .panel h2 {
        margin: 0 0 12px;
        font-size: 18px;
      }

      label {
        display: block;
        margin: 14px 0 8px;
        color: var(--muted);
        font-size: 13px;
        font-weight: 700;
      }

      textarea, input {
        width: 100%;
        border: 1px solid var(--line);
        border-radius: 14px;
        padding: 12px 13px;
        color: var(--ink);
        background: #fffdf8;
        font: 14px/1.55 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      }

      textarea {
        min-height: 360px;
        resize: vertical;
      }

      button {
        width: 100%;
        min-height: 46px;
        margin-top: 14px;
        border: 0;
        border-radius: 14px;
        color: #fffaf4;
        background: var(--accent);
        font: inherit;
        font-weight: 800;
        cursor: pointer;
      }

      button:disabled {
        opacity: 0.62;
        cursor: wait;
      }

      .result {
        min-height: 360px;
        white-space: pre-wrap;
        overflow: auto;
        border: 1px solid var(--line);
        border-radius: 14px;
        padding: 14px;
        background: #fffdf8;
        color: var(--muted);
        font: 13px/1.6 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      }

      .status {
        margin-top: 12px;
        font-size: 13px;
        color: var(--muted);
      }

      .status.ok { color: var(--ok); }
      .status.bad { color: var(--bad); }

      @media (max-width: 860px) {
        .grid {
          grid-template-columns: 1fr;
        }
      }
    </style>
  </head>
  <body>
    <main class="page">
      ${renderWorkbenchTopNav({
        activePath: "/playground",
        contextLabel: "合同测试",
        contextNote: "这里只测正式合同，不承担业务工作台职责。"
      })}
      <section class="hero">
        <span class="eyebrow">RUNTIME-V2 CONTRACT PLAYGROUND</span>
        <h1>通用运行期合同测试窗口</h1>
        <p>这个页面只发送你粘贴的正式 runtime-v2 请求合同，不提供任何业务样例、不生成业务字段，也不替 Pack 选择策略。</p>
      </section>

      <section class="grid">
        <form class="panel" id="prepareForm">
          <h2>Prepare 请求</h2>
          <label for="endpointInput">接口路径</label>
          <input id="endpointInput" value="/api/v0/prepare" />
          <label for="payloadInput">JSON 请求体</label>
          <textarea id="payloadInput" spellcheck="false">{
  "requestId": "runtime_v2_contract_probe",
  "contract": {},
  "slots": {},
  "refs": {}
}</textarea>
          <button id="submitButton" type="submit">发送合同</button>
          <div class="status" id="statusText">等待输入正式合同。</div>
        </form>

        <section class="panel">
          <h2>返回结果</h2>
          <div class="result" id="resultBox">暂无结果。</div>
        </section>
      </section>
    </main>

    <script>
      const form = document.getElementById("prepareForm");
      const endpointInput = document.getElementById("endpointInput");
      const payloadInput = document.getElementById("payloadInput");
      const submitButton = document.getElementById("submitButton");
      const statusText = document.getElementById("statusText");
      const resultBox = document.getElementById("resultBox");

      form.addEventListener("submit", async (event) => {
        event.preventDefault();
        submitButton.disabled = true;
        statusText.className = "status";
        statusText.textContent = "正在发送...";

        try {
          const endpoint = endpointInput.value.trim() || "/api/v0/prepare";
          const payload = JSON.parse(payloadInput.value);
          const startedAt = performance.now();
          const response = await fetch(endpoint, {
            method: "POST",
            headers: {
              "content-type": "application/json"
            },
            body: JSON.stringify(payload)
          });
          const text = await response.text();
          const elapsedMs = Math.round(performance.now() - startedAt);
          const parsed = text ? JSON.parse(text) : null;

          statusText.className = response.ok ? "status ok" : "status bad";
          statusText.textContent = "HTTP " + response.status + "，耗时 " + elapsedMs + "ms";
          resultBox.textContent = JSON.stringify(parsed, null, 2);
        } catch (error) {
          statusText.className = "status bad";
          statusText.textContent = "请求失败：" + error.message;
          resultBox.textContent = "";
        } finally {
          submitButton.disabled = false;
        }
      });
    </script>
  </body>
</html>`;
}

module.exports = {
  renderPlaygroundShell
};
