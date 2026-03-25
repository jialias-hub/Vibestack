const STORAGE_KEY = "vibestack-monitor-config";
const LOGS_STORAGE_KEY = "vibestack-monitor-logs";
const defaultConfig = {
  baseUrl: "http://127.0.0.1:3000",
  autoRefresh: true,
  llmModel: "",
  llmPrompt: "",
};
const LOG_LIMIT = 200;

const els = {
  baseUrl: document.getElementById("baseUrl"),
  autoRefresh: document.getElementById("autoRefresh"),
  saveConfigBtn: document.getElementById("saveConfigBtn"),
  checkAllBtn: document.getElementById("checkAllBtn"),
  healthStatus: document.getElementById("healthStatus"),
  healthResult: document.getElementById("healthResult"),
  toolExecStatus: document.getElementById("toolExecStatus"),
  toolExecResult: document.getElementById("toolExecResult"),
  pipelineStatus: document.getElementById("pipelineStatus"),
  pipelineResult: document.getElementById("pipelineResult"),
  recommendStatus: document.getElementById("recommendStatus"),
  recommendResult: document.getElementById("recommendResult"),
  summary: document.getElementById("summary"),
  llmModel: document.getElementById("llmModel"),
  llmPrompt: document.getElementById("llmPrompt"),
  saveLlmBtn: document.getElementById("saveLlmBtn"),
  bizPath: document.getElementById("bizPath"),
  bizInput: document.getElementById("bizInput"),
  bizUseLlm: document.getElementById("bizUseLlm"),
  runBizBtn: document.getElementById("runBizBtn"),
  bizResult: document.getElementById("bizResult"),
  kpiTotalRequests: document.getElementById("kpiTotalRequests"),
  kpiSuccessRate: document.getElementById("kpiSuccessRate"),
  kpiAvgLatency: document.getElementById("kpiAvgLatency"),
  kpiLlmRate: document.getElementById("kpiLlmRate"),
  endpointMetricsBody: document.getElementById("endpointMetricsBody"),
  logsBody: document.getElementById("logsBody"),
  clearLogsBtn: document.getElementById("clearLogsBtn"),
};

let timer = null;
let logs = loadLogs();

function getConfig() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return { ...defaultConfig };
  try {
    return { ...defaultConfig, ...JSON.parse(raw) };
  } catch {
    return { ...defaultConfig };
  }
}

function saveConfig() {
  const config = {
    baseUrl: normalizeBaseUrl(els.baseUrl.value),
    autoRefresh: els.autoRefresh.checked,
    llmModel: els.llmModel.value.trim() || defaultConfig.llmModel,
    llmPrompt: els.llmPrompt.value.trim() || defaultConfig.llmPrompt,
  };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
  renderSummary("配置已保存", "ok");
  restartAutoRefresh(config);
}

async function refreshLlmConfig() {
  const config = getConfig();
  try {
    const res = await request("/api/llm-config");
    if (!res.ok || !res.data?.ok) {
      throw new Error(res.data?.error || `请求失败: ${res.status}`);
    }
    els.llmModel.value = res.data.model || "";
    els.llmPrompt.value = res.data.sharedRolePrompt || "";
    return true;
  } catch (err) {
    els.llmModel.value = config.llmModel || "";
    els.llmPrompt.value = config.llmPrompt || "";
    renderSummary(`LLM 配置读取失败：${String(err.message || err)}`, "warn");
    return false;
  }
}

function normalizeBaseUrl(url) {
  return (url || "").trim().replace(/\/+$/, "");
}

function setStatus(element, text, type = "neutral") {
  element.textContent = text;
  element.className = `status ${type}`;
}

function setResult(element, data) {
  if (typeof data === "string") {
    element.textContent = data;
    return;
  }
  element.textContent = JSON.stringify(data, null, 2);
}

function renderSummary(text, type = "neutral") {
  els.summary.textContent = text;
  els.summary.className = `summary ${type}`;
}

function loadLogs() {
  const raw = localStorage.getItem(LOGS_STORAGE_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function persistLogs() {
  localStorage.setItem(LOGS_STORAGE_KEY, JSON.stringify(logs));
}

function addLog(entry) {
  logs.unshift(entry);
  if (logs.length > LOG_LIMIT) {
    logs = logs.slice(0, LOG_LIMIT);
  }
  persistLogs();
  renderLogs();
  renderUsageBoard();
}

function formatTime(ts) {
  const d = new Date(ts);
  return d.toLocaleTimeString("zh-CN", { hour12: false });
}

function renderLogs() {
  if (!logs.length) {
    els.logsBody.innerHTML = '<tr><td colspan="8" class="dim">暂无业务日志</td></tr>';
    return;
  }
  els.logsBody.innerHTML = logs
    .map((item) => {
      const statusText = item.status === "ERR" ? "ERR" : String(item.status);
      const llmText = item.llmUsed ? "是" : "否";
      const inputText = (item.userInput || "").slice(0, 80);
      const outputText = (item.responseText || "").slice(0, 120);
      return `
        <tr>
          <td>${formatTime(item.ts)}</td>
          <td>${item.path}</td>
          <td title="${escapeHtml(item.userInput || "")}">${escapeHtml(inputText)}</td>
          <td>${statusText}</td>
          <td>${item.durationMs} ms</td>
          <td>${llmText}</td>
          <td>${escapeHtml(item.model || "-")}</td>
          <td title="${escapeHtml(item.responseText || "")}">${escapeHtml(outputText)}</td>
        </tr>
      `;
    })
    .join("");
}

function aggregateMetrics() {
  const total = logs.length;
  if (!total) {
    return {
      total,
      successRate: 0,
      avgLatency: 0,
      llmRate: 0,
      byEndpoint: [],
    };
  }

  let successCount = 0;
  let llmCount = 0;
  let latencySum = 0;
  const map = new Map();

  for (const item of logs) {
    if (item.ok) successCount += 1;
    if (item.llmUsed) llmCount += 1;
    latencySum += item.durationMs;
    const key = item.path;
    if (!map.has(key)) {
      map.set(key, {
        path: key,
        count: 0,
        success: 0,
        llm: 0,
        latencySum: 0,
      });
    }
    const v = map.get(key);
    v.count += 1;
    if (item.ok) v.success += 1;
    if (item.llmUsed) v.llm += 1;
    v.latencySum += item.durationMs;
  }

  const byEndpoint = [...map.values()]
    .map((v) => ({
      path: v.path,
      count: v.count,
      successRate: (v.success / v.count) * 100,
      avgLatency: v.latencySum / v.count,
      llmRate: (v.llm / v.count) * 100,
    }))
    .sort((a, b) => b.count - a.count);

  return {
    total,
    successRate: (successCount / total) * 100,
    avgLatency: latencySum / total,
    llmRate: (llmCount / total) * 100,
    byEndpoint,
  };
}

function renderUsageBoard() {
  const m = aggregateMetrics();
  els.kpiTotalRequests.textContent = String(m.total);
  els.kpiSuccessRate.textContent = `${m.successRate.toFixed(1)}%`;
  els.kpiAvgLatency.textContent = `${Math.round(m.avgLatency)} ms`;
  els.kpiLlmRate.textContent = `${m.llmRate.toFixed(1)}%`;

  if (!m.byEndpoint.length) {
    els.endpointMetricsBody.innerHTML =
      '<tr><td colspan="5" class="dim">暂无业务请求统计</td></tr>';
    return;
  }

  els.endpointMetricsBody.innerHTML = m.byEndpoint
    .map((item) => {
      return `
        <tr>
          <td>${item.path}</td>
          <td>${item.count}</td>
          <td>${item.successRate.toFixed(1)}%</td>
          <td>${Math.round(item.avgLatency)} ms</td>
          <td>${item.llmRate.toFixed(1)}%</td>
        </tr>
      `;
    })
    .join("");
}

function escapeHtml(text) {
  return String(text)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

async function request(path, options = {}, trackingMeta = null) {
  const config = getConfig();
  const url = `${normalizeBaseUrl(config.baseUrl)}${path}`;
  const startedAt = Date.now();
  try {
    const response = await fetch(url, options);
    const text = await response.text();
    let data;
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
    const durationMs = Date.now() - startedAt;
    if (trackingMeta) {
      addLog({
        ts: Date.now(),
        path,
        status: response.status,
        ok: response.ok,
        durationMs,
        llmUsed: !!trackingMeta.llmUsed,
        model: trackingMeta.model || "",
        userInput: trackingMeta.userInput || "",
        responseText: typeof data === "string" ? data : JSON.stringify(data),
      });
    }
    return { ok: response.ok, status: response.status, data, url, durationMs };
  } catch (err) {
    const durationMs = Date.now() - startedAt;
    if (trackingMeta) {
      addLog({
        ts: Date.now(),
        path,
        status: "ERR",
        ok: false,
        durationMs,
        llmUsed: !!trackingMeta.llmUsed,
        model: trackingMeta.model || "",
        userInput: trackingMeta.userInput || "",
        responseText: String(err.message || err),
      });
    }
    throw err;
  }
}

async function checkHealth() {
  setStatus(els.healthStatus, "检查中...", "neutral");
  try {
    const res = await request("/health");
    if (res.ok) {
      setStatus(els.healthStatus, `正常 (${res.status})`, "ok");
    } else {
      setStatus(els.healthStatus, `异常 (${res.status})`, "bad");
    }
    setResult(els.healthResult, res.data);
    return res.ok;
  } catch (err) {
    setStatus(els.healthStatus, "请求失败", "bad");
    setResult(els.healthResult, String(err.message || err));
    return false;
  }
}

async function checkToolExec() {
  setStatus(els.toolExecStatus, "检查中...", "neutral");
  try {
    const res = await request("/api/v1/tool-exec", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        tool: "github_search",
        requirement: "customer support saas",
        minStars: 100,
      }),
    });
    setStatus(
      els.toolExecStatus,
      `${res.ok ? "可用" : "失败"} (${res.status})`,
      res.ok ? "ok" : "warn"
    );
    setResult(els.toolExecResult, res.data);
    return res.ok;
  } catch (err) {
    setStatus(els.toolExecStatus, "请求失败", "bad");
    setResult(els.toolExecResult, String(err.message || err));
    return false;
  }
}

async function checkPipeline() {
  setStatus(els.pipelineStatus, "检查中...", "neutral");
  try {
    const res = await request("/api/v1/vibestack", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        requirement: "customer support saas",
        minStars: 100,
      }),
    });
    setStatus(
      els.pipelineStatus,
      `${res.ok ? "可用" : "失败"} (${res.status})`,
      res.ok ? "ok" : "warn"
    );
    setResult(els.pipelineResult, res.data);
    return res.ok;
  } catch (err) {
    setStatus(els.pipelineStatus, "请求失败", "bad");
    setResult(els.pipelineResult, String(err.message || err));
    return false;
  }
}

async function checkRecommend() {
  setStatus(els.recommendStatus, "检查中...", "neutral");
  try {
    const res = await request("/api/recommend", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        query: "customer support saas",
        limit: 10,
        enableLLM: true,
        uiFilters: {},
      }),
    });
    setStatus(
      els.recommendStatus,
      `${res.ok ? "可用" : "失败"} (${res.status})`,
      res.ok ? "ok" : "warn"
    );
    setResult(els.recommendResult, res.data);
    return res.ok;
  } catch (err) {
    setStatus(els.recommendStatus, "请求失败", "bad");
    setResult(els.recommendResult, String(err.message || err));
    return false;
  }
}

async function checkAll() {
  renderSummary("正在执行检查...", "neutral");
  const [health, toolExec, pipeline, recommend] = await Promise.all([
    checkHealth(),
    checkToolExec(),
    checkPipeline(),
    checkRecommend(),
  ]);

  const okCount = [health, toolExec, pipeline, recommend].filter(Boolean).length;
  if (okCount === 4) {
    renderSummary("全部接口正常", "ok");
  } else if (okCount >= 2) {
    renderSummary(`部分可用（${okCount}/4）`, "warn");
  } else {
    renderSummary(`异常较多（${okCount}/4）`, "bad");
  }
}

async function runBusinessRequest() {
  const config = getConfig();
  const path = els.bizPath.value;
  const userInput = (els.bizInput.value || "").trim();
  const llmUsed = els.bizUseLlm.checked;
  if (!userInput) {
    setResult(els.bizResult, "请输入用户需求后再发送。");
    return;
  }

  let body = {};
  if (path === "/api/recommend") {
    body = { query: userInput, limit: 10, enableLLM: llmUsed, uiFilters: {} };
  } else if (path === "/api/prompt") {
    body = { requirement: userInput, model: config.llmModel, systemPrompt: config.llmPrompt };
  } else if (path === "/api/refine-query") {
    body = { requirement: userInput };
  } else {
    body = { requirement: userInput, minStars: 100 };
  }

  setResult(els.bizResult, "请求中...");
  try {
    const res = await request(
      path,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      },
      { llmUsed, model: config.llmModel, userInput }
    );
    setResult(els.bizResult, {
      url: res.url,
      status: res.status,
      ok: res.ok,
      data: res.data,
    });
  } catch (err) {
    setResult(els.bizResult, String(err.message || err));
  }
}

function restartAutoRefresh(config) {
  if (timer) clearInterval(timer);
  if (config.autoRefresh) {
    timer = setInterval(() => {
      checkAll().catch(() => {});
    }, 10_000);
  }
}

function init() {
  const config = getConfig();
  els.baseUrl.value = config.baseUrl;
  els.autoRefresh.checked = config.autoRefresh;
  els.llmModel.value = "";
  els.llmPrompt.value = "";
  restartAutoRefresh(config);

  els.saveConfigBtn.addEventListener("click", saveConfig);
  els.checkAllBtn.addEventListener("click", () => {
    checkAll().catch((err) => renderSummary(String(err.message || err), "bad"));
  });
  els.saveLlmBtn.addEventListener("click", () => {
    refreshLlmConfig().catch((err) => renderSummary(String(err.message || err), "bad"));
  });
  els.runBizBtn.addEventListener("click", () => {
    runBusinessRequest().catch((err) => setResult(els.bizResult, String(err.message || err)));
  });
  els.clearLogsBtn.addEventListener("click", () => {
    logs = [];
    persistLogs();
    renderLogs();
    renderUsageBoard();
  });

  renderLogs();
  renderUsageBoard();
  refreshLlmConfig().catch((err) => renderSummary(String(err.message || err), "bad"));
  checkAll().catch((err) => renderSummary(String(err.message || err), "bad"));
}

init();
