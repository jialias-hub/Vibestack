"use strict";

const {
  WORKBENCH_CHROME_STYLE,
  renderWorkbenchTopNav
} = require("./workbench-chrome");

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function serializeInline(value) {
  return JSON.stringify(value ?? null)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

function renderSchoolSafetyRuntimeWorkbenchShell({ bootModel = {} } = {}) {
  return `<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>School Safety v2 运行期工作台</title>
    <style>
      :root {
        --bg: #f4efe6;
        --panel: rgba(255, 251, 244, 0.94);
        --panel-strong: #fffdf8;
        --ink: #1f2a37;
        --muted: #5b6573;
        --line: rgba(31, 42, 55, 0.12);
        --accent: #a44a2f;
        --accent-soft: #f8dccf;
        --ok: #216647;
        --ok-soft: #dff4e8;
        --warn: #9b6b11;
        --warn-soft: #fff0c7;
        --bad: #8d2f25;
        --bad-soft: #fde2dc;
        --shadow: 0 18px 44px rgba(31, 42, 55, 0.08);
        --workbench-nav-bg: rgba(255, 251, 244, 0.84);
        --workbench-nav-line: rgba(31, 42, 55, 0.12);
        --workbench-nav-mark-bg: #1f2a37;
        --workbench-nav-mark-ink: #fffaf4;
        --workbench-nav-muted: #5b6573;
        --workbench-nav-pill-bg: rgba(255, 255, 255, 0.72);
        --workbench-nav-pill-line: rgba(31, 42, 55, 0.1);
        --workbench-nav-pill-active-bg: #1f2a37;
        --workbench-nav-pill-active-line: #1f2a37;
        --workbench-nav-pill-active-ink: #fffaf4;
      }

      * { box-sizing: border-box; }

      body {
        margin: 0;
        color: var(--ink);
        background:
          radial-gradient(circle at top left, rgba(164, 74, 47, 0.12), transparent 28%),
          linear-gradient(180deg, #fbf7f0 0%, var(--bg) 52%, #ebe1d4 100%);
        font-family: "PingFang SC", "Hiragino Sans GB", "Noto Sans SC", sans-serif;
      }

      .page {
        width: min(1420px, calc(100vw - 28px));
        margin: 0 auto;
        padding: 24px 0 42px;
      }

      ${WORKBENCH_CHROME_STYLE}

      .hero,
      .panel,
      .result-card {
        border: 1px solid var(--line);
        background: var(--panel);
        border-radius: 24px;
        box-shadow: var(--shadow);
      }

      .hero {
        padding: 24px;
      }

      .eyebrow {
        display: inline-flex;
        align-items: center;
        padding: 6px 12px;
        border-radius: 999px;
        background: var(--accent-soft);
        color: var(--accent);
        font-size: 12px;
        font-weight: 800;
        letter-spacing: 0.08em;
      }

      h1 {
        margin: 16px 0 10px;
        font-size: clamp(30px, 5vw, 54px);
        line-height: 1.02;
      }

      p {
        margin: 0;
        color: var(--muted);
        line-height: 1.7;
      }

      .hero-grid {
        display: grid;
        grid-template-columns: 1.4fr 0.9fr;
        gap: 16px;
        margin-top: 18px;
      }

      .hero-card {
        border: 1px solid var(--line);
        border-radius: 18px;
        background: rgba(255,255,255,0.62);
        padding: 16px;
      }

      .hero-card h2 {
        margin: 0 0 10px;
        font-size: 16px;
      }

      .hero-card ul {
        margin: 0;
        padding-left: 18px;
        color: var(--muted);
        line-height: 1.7;
      }

      .layout {
        display: grid;
        grid-template-columns: minmax(360px, 440px) minmax(0, 1fr);
        gap: 18px;
        margin-top: 18px;
      }

      .panel {
        padding: 18px;
      }

      .panel h2,
      .result-card h2 {
        margin: 0 0 12px;
        font-size: 18px;
      }

      .field-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 12px;
      }

      .field-grid.single {
        grid-template-columns: 1fr;
      }

      .field {
        display: flex;
        flex-direction: column;
        gap: 8px;
      }

      .field label {
        color: var(--muted);
        font-size: 13px;
        font-weight: 700;
      }

      input,
      select,
      textarea {
        width: 100%;
        border: 1px solid var(--line);
        border-radius: 14px;
        background: var(--panel-strong);
        color: var(--ink);
        padding: 11px 12px;
        font: inherit;
      }

      textarea {
        min-height: 84px;
        resize: vertical;
      }

      .theme-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 10px;
      }

      .theme-option {
        display: flex;
        align-items: flex-start;
        gap: 8px;
        min-height: 68px;
        padding: 10px;
        border: 1px solid var(--line);
        border-radius: 14px;
        background: rgba(255,255,255,0.76);
      }

      .theme-option input {
        width: auto;
        margin-top: 3px;
      }

      .theme-option strong {
        display: block;
        font-size: 14px;
      }

      .theme-option small {
        display: block;
        margin-top: 4px;
        color: var(--muted);
        line-height: 1.45;
      }

      .actions {
        display: flex;
        gap: 10px;
        margin-top: 14px;
      }

      button {
        border: 0;
        border-radius: 14px;
        min-height: 46px;
        padding: 0 16px;
        font: inherit;
        font-weight: 800;
        cursor: pointer;
      }

      .primary {
        flex: 1;
        background: var(--accent);
        color: #fffaf4;
      }

      .secondary {
        background: rgba(255,255,255,0.88);
        color: var(--ink);
        border: 1px solid var(--line);
      }

      button:disabled {
        opacity: 0.64;
        cursor: wait;
      }

      .hint {
        margin-top: 12px;
        font-size: 12px;
        color: var(--muted);
        line-height: 1.6;
      }

      .results {
        display: grid;
        gap: 16px;
      }

      .result-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 16px;
      }

      .result-card {
        padding: 18px;
      }

      .chips {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        margin-bottom: 12px;
      }

      .chip {
        display: inline-flex;
        align-items: center;
        padding: 6px 10px;
        border-radius: 999px;
        font-size: 12px;
        font-weight: 700;
      }

      .chip.ok { background: var(--ok-soft); color: var(--ok); }
      .chip.warn { background: var(--warn-soft); color: var(--warn); }
      .chip.bad { background: var(--bad-soft); color: var(--bad); }

      .draft-box,
      .mono-box {
        min-height: 150px;
        border: 1px solid var(--line);
        border-radius: 16px;
        background: var(--panel-strong);
        padding: 14px;
      }

      .draft-box {
        white-space: pre-wrap;
        line-height: 1.8;
      }

      .mono-box {
        white-space: pre-wrap;
        overflow: auto;
        color: var(--muted);
        font: 12px/1.65 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      }

      .summary-grid {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 12px;
      }

      .metric {
        border: 1px solid var(--line);
        border-radius: 16px;
        background: rgba(255,255,255,0.72);
        padding: 12px;
      }

      .metric span {
        display: block;
        color: var(--muted);
        font-size: 12px;
      }

      .metric strong {
        display: block;
        margin-top: 6px;
        font-size: 22px;
        line-height: 1.1;
      }

      .status-line {
        margin-bottom: 12px;
        color: var(--muted);
        font-size: 13px;
      }

      @media (max-width: 1120px) {
        .layout,
        .hero-grid,
        .result-grid {
          grid-template-columns: 1fr;
        }
        .summary-grid {
          grid-template-columns: repeat(2, minmax(0, 1fr));
        }
      }

      @media (max-width: 720px) {
        .field-grid,
        .theme-grid,
        .summary-grid {
          grid-template-columns: 1fr;
        }
        .actions {
          flex-direction: column;
        }
      }
    </style>
  </head>
  <body>
    <main class="page">
      ${renderWorkbenchTopNav({
        activePath: "/school-safety-v2-workbench",
        contextLabel: "运行验证",
        contextNote: "当前这页接的是业务运行验证层，不代表平台总工作台。"
      })}
      <section class="hero">
        <span class="eyebrow">SCHOOL SAFETY V2 RUNTIME WORKBENCH</span>
        <h1>业务工作台可以直接试跑当前 Pack</h1>
        <p>这个页面不绕旧链，不走脚本兼容层，直接把业务字段编译成 \`school-safety-v2\` 的正式请求，再跑 \`prepare + main-chain\`。业务方改完 Pack 后，刷新页面就能立刻看首稿、终稿、checker 和耗时。</p>
        <div class="hero-grid">
          <section class="hero-card">
            <h2>当前适合拿来做什么</h2>
            <ul>
              <li>比对不同主题、多主题、年级、日期节点的实际生成效果</li>
              <li>看首稿 prompt、draft check、repair、终稿是否和预期一致</li>
              <li>验证标题格式、开场、尾句、天气模拟等 Pack 调整是否生效</li>
            </ul>
          </section>
          <section class="hero-card">
            <h2>边界说明</h2>
            <ul>
              <li>这是工作台观测视图，不改公开主响应合同</li>
              <li>主链仍然保持通用，业务语义只在 Pack 和工作台输入层</li>
              <li>天气既可以走模拟预设，也可以显式走真实天气严格模式；真实天气失败时会直接亮出诊断，不会装作没事</li>
            </ul>
          </section>
        </div>
      </section>

      <section class="layout">
        <form class="panel" id="runForm">
          <h2>试跑参数</h2>
          <div class="field-grid">
            <div class="field">
              <label for="packKindInput">内容位形</label>
              <select id="packKindInput"></select>
            </div>
            <div class="field">
              <label for="recipientModeInput">输出对象</label>
              <select id="recipientModeInput"></select>
            </div>
            <div class="field">
              <label for="gradeInput">年级</label>
              <input id="gradeInput" value="3" placeholder="如 3 / 三年级 / 初二 / 高二" />
            </div>
            <div class="field">
              <label for="requestTimeInput">请求时间</label>
              <input id="requestTimeInput" type="datetime-local" />
            </div>
            <div class="field">
              <label for="provinceInput">省份</label>
              <input id="provinceInput" value="广东省" />
            </div>
            <div class="field">
              <label for="cityInput">城市</label>
              <input id="cityInput" value="广州市" />
            </div>
            <div class="field">
              <label for="districtInput">区县</label>
              <input id="districtInput" value="" />
            </div>
            <div class="field">
              <label for="weatherPresetInput">天气模拟</label>
              <select id="weatherPresetInput"></select>
            </div>
          </div>

          <div class="field" style="margin-top: 14px;">
            <label>主题选择</label>
            <div class="theme-grid" id="themeGrid"></div>
          </div>

          <div class="field" style="margin-top: 14px;">
            <label for="notesInput">补充说明</label>
            <textarea id="notesInput" placeholder="这里先留作观察备注，不会进入正式请求。比如：关注标题、开场、天气开头是否更自然。"></textarea>
          </div>

          <div class="field-grid" style="margin-top: 14px;">
            <div class="field">
              <label for="sampleNameInput">样例名</label>
              <input id="sampleNameInput" placeholder="比如：广州三年级雨天交通" />
            </div>
            <div class="field">
              <label for="savedSampleSelect">已保存样例</label>
              <select id="savedSampleSelect"></select>
            </div>
          </div>

          <div class="actions">
            <button class="primary" id="runButton" type="submit">直接试跑正式链</button>
            <button class="secondary" id="resetButton" type="button">恢复默认值</button>
          </div>
          <div class="actions">
            <button class="secondary" id="saveSampleButton" type="button">保存当前样例</button>
            <button class="secondary" id="loadSampleButton" type="button">载入已选样例</button>
            <button class="secondary" id="rerunSampleButton" type="button">一键复跑已选样例</button>
            <button class="secondary" id="deleteSampleButton" type="button">删除已选样例</button>
          </div>
          <div class="actions">
            <button class="secondary" id="exportResultButton" type="button">导出本轮结果到 test-results</button>
          </div>
          <div class="hint" id="statusText">等待试跑。当前页面会显示最终文案、首稿 prompt、checker 结果和主要耗时。</div>
        </form>

        <section class="results">
          <div class="result-card">
            <h2>运行摘要</h2>
            <div class="status-line" id="summaryLine">还没有结果。</div>
            <div class="chips" id="summaryChips"></div>
            <div class="summary-grid" id="metricGrid"></div>
          </div>

          <div class="result-grid">
            <article class="result-card">
              <h2>最终稿</h2>
              <div class="draft-box" id="finalDraftBox">暂无结果。</div>
            </article>
            <article class="result-card">
              <h2>首稿</h2>
              <div class="draft-box" id="firstDraftBox">暂无结果。</div>
            </article>
          </div>

          <div class="result-grid">
            <article class="result-card">
              <h2>首稿 Prompt</h2>
              <div class="mono-box" id="promptBox">暂无结果。</div>
            </article>
            <article class="result-card">
              <h2>Draft Check / Repair</h2>
              <div class="mono-box" id="checkBox">暂无结果。</div>
            </article>
          </div>

          <article class="result-card">
            <h2>结果对比</h2>
            <div class="mono-box" id="compareBox">暂无对比。</div>
          </article>

          <article class="result-card">
            <h2>原始观测 JSON</h2>
            <div class="mono-box" id="rawBox">暂无结果。</div>
          </article>
        </section>
      </section>
    </main>

    <script>
      const BOOT = ${serializeInline(bootModel)};
      const RUN_ENDPOINT = "/api/v0/school-safety-v2/workbench/run";
      const SAVE_RESULT_ENDPOINT = "/api/v0/school-safety-v2/workbench/save-result";
      const SAMPLE_STORAGE_KEY = "schoolSafetyV2Workbench.samples.v1";
      const LAST_RESULT_STORAGE_KEY = "schoolSafetyV2Workbench.lastResult.v1";

      const form = document.getElementById("runForm");
      const packKindInput = document.getElementById("packKindInput");
      const recipientModeInput = document.getElementById("recipientModeInput");
      const gradeInput = document.getElementById("gradeInput");
      const requestTimeInput = document.getElementById("requestTimeInput");
      const provinceInput = document.getElementById("provinceInput");
      const cityInput = document.getElementById("cityInput");
      const districtInput = document.getElementById("districtInput");
      const weatherPresetInput = document.getElementById("weatherPresetInput");
      const notesInput = document.getElementById("notesInput");
      const sampleNameInput = document.getElementById("sampleNameInput");
      const savedSampleSelect = document.getElementById("savedSampleSelect");
      const themeGrid = document.getElementById("themeGrid");
      const runButton = document.getElementById("runButton");
      const resetButton = document.getElementById("resetButton");
      const saveSampleButton = document.getElementById("saveSampleButton");
      const loadSampleButton = document.getElementById("loadSampleButton");
      const rerunSampleButton = document.getElementById("rerunSampleButton");
      const deleteSampleButton = document.getElementById("deleteSampleButton");
      const exportResultButton = document.getElementById("exportResultButton");
      const statusText = document.getElementById("statusText");
      const summaryLine = document.getElementById("summaryLine");
      const summaryChips = document.getElementById("summaryChips");
      const metricGrid = document.getElementById("metricGrid");
      const finalDraftBox = document.getElementById("finalDraftBox");
      const firstDraftBox = document.getElementById("firstDraftBox");
      const promptBox = document.getElementById("promptBox");
      const checkBox = document.getElementById("checkBox");
      const compareBox = document.getElementById("compareBox");
      const rawBox = document.getElementById("rawBox");
      let currentResult = null;
      let currentPayload = null;

      function buildOptionHtml(options, selectedValue) {
        return (options || []).map((option) => {
          const selected = option.value === selectedValue ? " selected" : "";
          return '<option value="' + option.value + '"' + selected + '>' + option.label + '</option>';
        }).join("");
      }

      function nowForInput() {
        const now = new Date();
        const offset = now.getTimezoneOffset();
        const local = new Date(now.getTime() - offset * 60000);
        return local.toISOString().slice(0, 16);
      }

      function safeParseJson(text, fallbackValue) {
        try {
          return JSON.parse(text);
        } catch (_error) {
          return fallbackValue;
        }
      }

      function loadSavedSamples() {
        return safeParseJson(localStorage.getItem(SAMPLE_STORAGE_KEY) || "[]", [])
          .filter((item) => item && typeof item === "object" && item.id && item.name && item.payload);
      }

      function writeSavedSamples(samples) {
        localStorage.setItem(SAMPLE_STORAGE_KEY, JSON.stringify(samples || []));
      }

      function loadLastResultSnapshot() {
        return safeParseJson(localStorage.getItem(LAST_RESULT_STORAGE_KEY) || "null", null);
      }

      function writeLastResultSnapshot(snapshot) {
        localStorage.setItem(LAST_RESULT_STORAGE_KEY, JSON.stringify(snapshot || null));
      }

      function buildSavedSampleOptions(selectedId) {
        const samples = loadSavedSamples();
        const head = '<option value="">请选择已保存样例</option>';
        return head + samples.map((sample) => {
          const selected = sample.id === selectedId ? " selected" : "";
          return '<option value="' + sample.id + '"' + selected + '>' + sample.name + '</option>';
        }).join("");
      }

      function refreshSavedSampleSelect(selectedId) {
        savedSampleSelect.innerHTML = buildSavedSampleOptions(selectedId || savedSampleSelect.value || "");
      }

      function bootForm() {
        packKindInput.innerHTML = buildOptionHtml(BOOT.packKinds, BOOT.defaults.packKind);
        renderRecipientModeOptions(BOOT.defaults.recipientMode);
        weatherPresetInput.innerHTML = buildOptionHtml(BOOT.weatherPresets, BOOT.defaults.weatherPreset);
        requestTimeInput.value = BOOT.defaults.requestTimeLocal || nowForInput();
        renderThemeOptions();
        refreshSavedSampleSelect("");
      }

      function listAllowedRecipientModesForPackKind(packKind) {
        const packKindOption = (BOOT.packKinds || []).find((item) => item.value === packKind);
        const allowedModes = Array.isArray(packKindOption?.allowedRecipientModes) ? packKindOption.allowedRecipientModes : [];
        if (allowedModes.length > 0) {
          return allowedModes;
        }
        return (BOOT.recipientModes || []).map((item) => item.value);
      }

      function renderRecipientModeOptions(preferredValue) {
        const allowedValues = listAllowedRecipientModesForPackKind(packKindInput.value);
        const options = (BOOT.recipientModes || []).filter((item) => allowedValues.includes(item.value));
        const fallbackValue = options[0]?.value || "";
        const selectedValue = options.some((item) => item.value === preferredValue)
          ? preferredValue
          : (options.some((item) => item.value === recipientModeInput.value) ? recipientModeInput.value : fallbackValue);
        recipientModeInput.innerHTML = buildOptionHtml(options, selectedValue);
        recipientModeInput.value = selectedValue;
      }

      function listThemeOptionsByPackKind(packKind) {
        const scenarioOptions = (BOOT.scenarios || []).filter((item) => (
          Array.isArray(item.supportedPackKinds) ? item.supportedPackKinds.includes(packKind) : true
        )).map((item) => ({
          ...item,
          selectionKind: "scenario"
        }));
        const educationEventOptions = (BOOT.educationEventThemes || []).filter((item) => (
          Array.isArray(item.supportedPackKinds) ? item.supportedPackKinds.includes(packKind) : true
        ));
        return scenarioOptions.concat(educationEventOptions);
      }

      function renderThemeOptions() {
        const activePackKind = packKindInput.value;
        const currentScenarioIds = new Set(readSelectedScenarioIds());
        const currentThemeIds = new Set(readSelectedThemeIds());
        const options = listThemeOptionsByPackKind(activePackKind);
        themeGrid.innerHTML = options.map((item) => {
          const isEducationEventTheme = item.selectionKind === "education_event_theme";
          const checked = isEducationEventTheme
            ? currentThemeIds.has(item.value)
            : (
              currentScenarioIds.size === 0 && currentThemeIds.size === 0
                ? item.value === BOOT.defaults.selectedScenarioIds[0]
                : currentScenarioIds.has(item.value)
            );
          const badge = isEducationEventTheme
            ? '<small style="display:inline-block;margin-top:6px;color:#a44a2f;font-weight:700;">教育节点主题</small>'
            : "";
          return [
            '<label class="theme-option">',
            '<input type="checkbox" data-selection-kind="' + item.selectionKind + '" data-selection-value="' + item.value + '"' + (checked ? ' checked' : '') + ' />',
            '<span><strong>' + item.label + '</strong><small>' + (item.description || item.value) + '</small>' + badge + '</span>',
            '</label>'
          ].join("");
        }).join("");
      }

      function readSelectedScenarioIds() {
        return Array.from(themeGrid.querySelectorAll('input[type=\"checkbox\"]:checked'))
          .filter((input) => input.getAttribute("data-selection-kind") === "scenario")
          .map((input) => input.getAttribute("data-selection-value"))
          .filter(Boolean);
      }

      function readSelectedThemeIds() {
        return Array.from(themeGrid.querySelectorAll('input[type=\"checkbox\"]:checked'))
          .filter((input) => input.getAttribute("data-selection-kind") === "education_event_theme")
          .map((input) => input.getAttribute("data-selection-value"))
          .filter(Boolean);
      }

      function resetForm() {
        packKindInput.value = BOOT.defaults.packKind;
        renderRecipientModeOptions(BOOT.defaults.recipientMode);
        gradeInput.value = BOOT.defaults.grade;
        requestTimeInput.value = BOOT.defaults.requestTimeLocal || nowForInput();
        provinceInput.value = BOOT.defaults.province;
        cityInput.value = BOOT.defaults.city;
        districtInput.value = BOOT.defaults.district;
        weatherPresetInput.value = BOOT.defaults.weatherPreset;
        notesInput.value = "";
        sampleNameInput.value = "";
        renderThemeOptions();
      }

      function setSelectedSelections({ selectedScenarioIds, selectedThemeIds }) {
        const selectedScenarioSet = new Set((selectedScenarioIds || []).filter(Boolean));
        const selectedThemeSet = new Set((selectedThemeIds || []).filter(Boolean));
        Array.from(themeGrid.querySelectorAll('input[type=\"checkbox\"]')).forEach((input) => {
          const kind = input.getAttribute("data-selection-kind");
          const value = input.getAttribute("data-selection-value");
          input.checked = kind === "education_event_theme"
            ? selectedThemeSet.has(value)
            : selectedScenarioSet.has(value);
        });
      }

      function applyPayload(payload) {
        packKindInput.value = payload.packKind || BOOT.defaults.packKind;
        renderRecipientModeOptions(payload.recipientMode || BOOT.defaults.recipientMode);
        gradeInput.value = payload.grade || BOOT.defaults.grade;
        requestTimeInput.value = payload.requestTimeLocal || BOOT.defaults.requestTimeLocal || nowForInput();
        provinceInput.value = payload.province || "";
        cityInput.value = payload.city || "";
        districtInput.value = payload.district || "";
        weatherPresetInput.value = payload.weatherPreset || BOOT.defaults.weatherPreset;
        notesInput.value = payload.notes || "";
        renderThemeOptions();
        setSelectedSelections({
          selectedScenarioIds: payload.selectedScenarioIds || BOOT.defaults.selectedScenarioIds,
          selectedThemeIds: payload.selectedThemeIds || BOOT.defaults.selectedThemeIds
        });
      }

      function findSavedSample(sampleId) {
        return loadSavedSamples().find((item) => item.id === sampleId) || null;
      }

      function buildPayload() {
        const selectedScenarioIds = readSelectedScenarioIds();
        const selectedThemeIds = readSelectedThemeIds();
        return {
          packKind: packKindInput.value,
          recipientMode: recipientModeInput.value,
          selectedScenarioIds: selectedScenarioIds.length > 0 ? selectedScenarioIds : BOOT.defaults.selectedScenarioIds,
          selectedThemeIds,
          grade: gradeInput.value.trim() || BOOT.defaults.grade,
          province: provinceInput.value.trim(),
          city: cityInput.value.trim(),
          district: districtInput.value.trim(),
          weatherPreset: weatherPresetInput.value,
          requestTimeLocal: requestTimeInput.value,
          notes: notesInput.value.trim()
        };
      }

      function buildComparisonText(current, baselineSnapshot) {
        if (!current) {
          return "暂无当前结果。";
        }
        if (!baselineSnapshot || !baselineSnapshot.result) {
          return "暂无可对比的基线。可以先保存样例，或先跑两轮再比较。";
        }

        const baseline = baselineSnapshot.result;
        const currentTitle = current.finalDraft?.title || "";
        const baselineTitle = baseline.finalDraft?.title || "";
        const currentBody = current.finalDraft?.body || "";
        const baselineBody = baseline.finalDraft?.body || "";
        const currentElapsed = current.timings?.totalElapsedMs;
        const baselineElapsed = baseline.timings?.totalElapsedMs;
        const currentWeather = current.admittedFacts?.weather?.condition || current.weatherResolution?.value?.condition || "无";
        const baselineWeather = baseline.admittedFacts?.weather?.condition || baseline.weatherResolution?.value?.condition || "无";

        return [
          "对比基线：" + (baselineSnapshot.name || "上一轮结果"),
          "当前摘要：" + (current.summaryText || "无"),
          "基线摘要：" + (baseline.summaryText || "无"),
          "",
          "标题变化：" + (currentTitle === baselineTitle ? "一致" : "已变化"),
          "当前标题：" + (currentTitle || "无"),
          "基线标题：" + (baselineTitle || "无"),
          "",
          "天气变化：" + currentWeather + " / " + baselineWeather,
          "draft check：" + (current.draftCheck?.status || "unknown") + " / " + (baseline.draftCheck?.status || "unknown"),
          "总耗时：" + (currentElapsed == null ? "--" : currentElapsed + "ms") + " / " + (baselineElapsed == null ? "--" : baselineElapsed + "ms"),
          "",
          "当前终稿：",
          currentBody || "无",
          "",
          "基线终稿：",
          baselineBody || "无"
        ].join("\\n");
      }

      function renderComparison(current, preferredBaseline) {
        compareBox.textContent = buildComparisonText(current, preferredBaseline || loadLastResultSnapshot());
      }

      function saveCurrentSample() {
        const samples = loadSavedSamples();
        const existingId = savedSampleSelect.value;
        const sampleName = sampleNameInput.value.trim();
        const payload = buildPayload();
        const sampleId = existingId || ("sample_" + Date.now());
        const nextSample = {
          id: sampleId,
          name: sampleName || ("样例 " + new Date().toLocaleString("zh-CN")),
          payload,
          lastResult: currentResult ? {
            savedAt: new Date().toISOString(),
            payload: currentPayload,
            result: currentResult
          } : (findSavedSample(existingId)?.lastResult || null)
        };
        const nextSamples = samples.filter((item) => item.id !== sampleId);
        nextSamples.unshift(nextSample);
        writeSavedSamples(nextSamples);
        sampleNameInput.value = nextSample.name;
        refreshSavedSampleSelect(sampleId);
        statusText.textContent = "样例已保存，可以随时一键复跑。";
      }

      function loadSelectedSampleIntoForm() {
        const sample = findSavedSample(savedSampleSelect.value);
        if (!sample) {
          statusText.textContent = "还没有选中可载入的样例。";
          return;
        }
        sampleNameInput.value = sample.name || "";
        applyPayload(sample.payload || {});
        renderComparison(currentResult, sample.lastResult || null);
        statusText.textContent = "已载入样例，可以直接复跑。";
      }

      async function runAndRender(payload, comparisonBaseline) {
        runButton.disabled = true;
        rerunSampleButton.disabled = true;
        statusText.textContent = "正在跑正式链...";
        try {
          const previousLastSnapshot = comparisonBaseline || loadLastResultSnapshot();
          const result = await runWorkbench(payload);
          currentPayload = payload;
          currentResult = result;
          writeLastResultSnapshot({
            name: "上一轮结果",
            savedAt: new Date().toISOString(),
            payload,
            result
          });
          statusText.textContent = "试跑完成，可以继续调整 Pack 再看下一轮结果。";
          summaryLine.textContent = (result.summaryText || "本轮已完成。") + (payload.notes ? " 备注：" + payload.notes : "");
          renderChips(result);
          renderMetrics(result);
          finalDraftBox.textContent = joinDraft(result.finalDraft);
          firstDraftBox.textContent = joinDraft(result.firstDraft);
          promptBox.textContent = renderPrompt(result);
          checkBox.textContent = renderCheck(result);
          renderComparison(result, comparisonBaseline || previousLastSnapshot);
          rawBox.textContent = JSON.stringify(result, null, 2);
        } catch (error) {
          currentPayload = payload;
          currentResult = null;
          statusText.textContent = "试跑失败：" + error.message;
          summaryLine.textContent = "本轮没有生成成功，请先看错误。";
          summaryChips.innerHTML = '<span class="chip bad">请求失败</span>';
          metricGrid.innerHTML = "";
          finalDraftBox.textContent = "暂无结果。";
          firstDraftBox.textContent = "暂无结果。";
          promptBox.textContent = "";
          checkBox.textContent = error.message;
          compareBox.textContent = "本轮请求失败，暂无有效对比。";
          rawBox.textContent = "";
        } finally {
          runButton.disabled = false;
          rerunSampleButton.disabled = false;
        }
      }

      function renderChips(result) {
        const chips = [];
        const draftCheckStatus = result?.draftCheck?.status || "unknown";
        const deliveryStatus = result?.deliveryStatus || "unknown";
        const postFinisherStatus = result?.postFinisherCheck?.checkResult?.status || result?.postFinisherCheck?.status || "unknown";
        const failurePhase = result?.failureSummary?.phase || "";
        chips.push('<span class="chip ' + (result?.formalStatus === "completed" ? 'ok' : 'bad') + '">主链 ' + (result?.formalStatus || 'unknown') + '</span>');
        chips.push('<span class="chip ' + (deliveryStatus === "deliverable" ? 'ok' : deliveryStatus === "blocked" ? 'bad' : 'warn') + '">交付 ' + deliveryStatus + '</span>');
        chips.push('<span class="chip ' + (draftCheckStatus === "pass" ? 'ok' : draftCheckStatus === "fail" ? 'bad' : 'warn') + '">draft check ' + draftCheckStatus + '</span>');
        chips.push('<span class="chip ' + (postFinisherStatus === "pass" ? 'ok' : postFinisherStatus === "fail" ? 'bad' : 'warn') + '">post-finisher ' + postFinisherStatus + '</span>');
        if (failurePhase && failurePhase !== "completed") {
          chips.push('<span class="chip bad">失败阶段 ' + failurePhase + '</span>');
        }
        if (result?.admittedFacts?.weather?.condition) {
          chips.push('<span class="chip warn">天气 ' + result.admittedFacts.weather.condition + '</span>');
        }
        if (result?.weatherResolution?.mode === "real_strict") {
          chips.push('<span class="chip ' + (result?.weatherResolution?.sourceState === "verified" ? 'ok' : 'bad') + '">真实天气 ' + (result?.weatherResolution?.sourceState || 'unknown') + '</span>');
        }
        if (Array.isArray(result?.admittedFacts?.educationEvents) && result.admittedFacts.educationEvents.length > 0) {
          chips.push('<span class="chip ok">教育节点 ' + result.admittedFacts.educationEvents.map((item) => item.eventName).join("、") + '</span>');
        }
        summaryChips.innerHTML = chips.join("");
      }

      function renderMetrics(result) {
        const metrics = [
          ["prepare", result?.timings?.prepareElapsedMs],
          ["main chain", result?.timings?.runMainChainElapsedMs],
          ["总耗时", result?.timings?.totalElapsedMs],
          ["年段", result?.selection?.gradeBandLabel]
        ];
        metricGrid.innerHTML = metrics.map(([label, value]) => (
          '<div class="metric"><span>' + label + '</span><strong>' + (value == null ? '--' : String(value) + (typeof value === 'number' ? 'ms' : '')) + '</strong></div>'
        )).join("");
      }

      function joinDraft(draft) {
        if (!draft) return "暂无结果。";
        const title = draft.title || "";
        const body = draft.body || "";
        return [title, body].filter(Boolean).join("\\n");
      }

      function renderPrompt(result) {
        const prompt = result?.firstDraftPrompt || {};
        return [
          "system:",
          prompt.system || "",
          "",
          "user:",
          prompt.user || ""
        ].join("\\n");
      }

      function renderCheck(result) {
        return JSON.stringify({
          failureSummary: result?.failureSummary || null,
          weatherResolution: result?.weatherResolution || null,
          firstDraftExecution: result?.firstDraftExecution || null,
          draftCheck: result?.draftCheck || null,
          draftCheckExecution: result?.draftCheckExecution || null,
          postFinisherCheck: result?.postFinisherCheck || null,
          repair: result?.repair || null,
          finalGuardrail: result?.finalGuardrail || null
        }, null, 2);
      }

      async function runWorkbench(payload) {
        const response = await fetch(RUN_ENDPOINT, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(payload)
        });
        const body = await response.json();
        if (!response.ok) {
          throw new Error((body?.details || []).join("；") || body?.error || "请求失败");
        }
        return body;
      }

      async function saveWorkbenchResult(sampleName, payload, result) {
        const response = await fetch(SAVE_RESULT_ENDPOINT, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            sampleName,
            payload,
            result
          })
        });
        const body = await response.json();
        if (!response.ok) {
          throw new Error((body?.details || []).join("；") || body?.error || "保存失败");
        }
        return body;
      }

      form.addEventListener("submit", async (event) => {
        event.preventDefault();
        await runAndRender(buildPayload());
      });

      packKindInput.addEventListener("change", () => {
        renderRecipientModeOptions();
        renderThemeOptions();
      });
      resetButton.addEventListener("click", resetForm);
      saveSampleButton.addEventListener("click", saveCurrentSample);
      loadSampleButton.addEventListener("click", loadSelectedSampleIntoForm);
      rerunSampleButton.addEventListener("click", async () => {
        const sample = findSavedSample(savedSampleSelect.value);
        if (!sample) {
          statusText.textContent = "还没有选中可复跑的样例。";
          return;
        }
        sampleNameInput.value = sample.name || "";
        applyPayload(sample.payload || {});
        await runAndRender(buildPayload(), sample.lastResult || null);
      });
      deleteSampleButton.addEventListener("click", () => {
        const sampleId = savedSampleSelect.value;
        if (!sampleId) {
          statusText.textContent = "还没有选中可删除的样例。";
          return;
        }
        const nextSamples = loadSavedSamples().filter((item) => item.id !== sampleId);
        writeSavedSamples(nextSamples);
        refreshSavedSampleSelect("");
        statusText.textContent = "已删除选中的样例。";
      });
      exportResultButton.addEventListener("click", async () => {
        if (!currentResult || !currentPayload) {
          statusText.textContent = "还没有可导出的本轮结果，请先试跑。";
          return;
        }
        exportResultButton.disabled = true;
        try {
          const body = await saveWorkbenchResult(
            sampleNameInput.value.trim() || summaryLine.textContent || "school_safety_v2_workbench",
            currentPayload,
            currentResult
          );
          const saved = body?.saved || {};
          statusText.textContent = "结果已导出：" + [saved.jsonPath, saved.mdPath].filter(Boolean).join(" | ");
        } catch (error) {
          statusText.textContent = "导出失败：" + error.message;
        } finally {
          exportResultButton.disabled = false;
        }
      });
      savedSampleSelect.addEventListener("change", () => {
        const sample = findSavedSample(savedSampleSelect.value);
        if (sample) {
          sampleNameInput.value = sample.name || "";
          renderComparison(currentResult, sample.lastResult || null);
        }
      });

      bootForm();
      resetForm();
      renderComparison(null, null);
    </script>
  </body>
</html>`;
}

module.exports = {
  renderSchoolSafetyRuntimeWorkbenchShell
};
