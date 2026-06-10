"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const { buildResearchQueriesForItem } = require("../api/workbench-hermes-orchestration");

test("中文补证查询会把短句改写为主题加目标词", () => {
  const queries = buildResearchQueriesForItem({
    statement: "防溺水不可忽视。",
    queryHints: ["防溺水不可忽视。", "2025年秋季学期“1530”安全教育记录表"],
    expectedEvidence: ["官方指南", "官网原文"]
  }, 3);

  assert.equal(Array.isArray(queries), true);
  assert.equal(queries.length > 0, true);
  assert.equal(queries[0].includes("防溺水"), true);
  assert.equal(queries.some((entry) => entry.includes("官方") || entry.includes("指南") || entry.includes("官网")), true);
  assert.equal(queries.includes("防溺水不可忽视。"), false);
});

test("政策类补证查询会加入公开权威域提示", () => {
  const queries = buildResearchQueriesForItem({
    statement: "校园安全要求需进一步核查。",
    queryHints: ["校园安全要求需进一步核查。", "校园安全"],
    expectedEvidence: ["官方办法", "公开政策"]
  }, 4);

  assert.equal(queries.some((entry) => entry.includes("site:gov.cn")), true);
});

test("中文内部定义补证在缺少显式目标词时会补入公开依据导向", () => {
  const queries = buildResearchQueriesForItem({
    acquisitionMode: "internal_definition_first",
    statement: "预防校园欺凌不可忘。",
    queryHints: ["预防校园欺凌不可忘。", "2025年秋季学期“1530”安全教育记录表"]
  }, 3);

  assert.equal(queries.some((entry) => entry.includes("指南")), true);
});

test("配置中国辖区策略后会自动加入中国与权威站点限制", () => {
  const queries = buildResearchQueriesForItem({
    statement: "校园欺凌预防要求需核验。",
    queryHints: ["校园欺凌预防要求需核验。", "校园欺凌 预防"],
    expectedEvidence: ["教育主管部门文件"],
    searchPolicy: {
      jurisdiction: "cn",
      sourceBias: "official_first"
    }
  }, 4);

  assert.equal(queries.some((entry) => entry.includes("中国")), true);
  assert.equal(queries.some((entry) => entry.includes("site:gov.cn")), true);
  assert.equal(queries.some((entry) => entry.includes("site:edu.cn")), true);
});

test("结构化表头查询会改写成边界与权威导向，不再原样搜索内部列名", () => {
  const queries = buildResearchQueriesForItem({
    acquisitionMode: "internal_definition_first",
    statement: "|风险等级|信号类型|适配规则|执行要求|",
    sourceLabel: "风险优先级与适配规则",
    reason: "这条候选与其他候选的适用范围是否冲突，需要人工澄清？",
    queryHints: ["|风险等级|信号类型|适配规则|执行要求|", "风险优先级与适配规则"],
    expectedEvidence: ["业务边界定义", "适用场景说明", "生效条件说明"],
    searchPolicy: {
      jurisdiction: "cn",
      sourceBias: "official_first"
    }
  }, 4);

  assert.equal(queries.some((entry) => entry.includes("|风险等级|信号类型|适配规则|执行要求|")), false);
  assert.equal(queries.some((entry) => entry.includes("适用范围") || entry.includes("适用场景")), true);
  assert.equal(queries.some((entry) => entry.includes("生效条件")), true);
  assert.equal(queries.some((entry) => entry.includes("site:gov.cn")), true);
});

test("自定义搜索策略会把必含词和站点提示带入查询", () => {
  const queries = buildResearchQueriesForItem({
    statement: "未成年人网络保护要求需核查。",
    queryHints: ["未成年人网络保护要求需核查。"],
    expectedEvidence: ["主管部门公开通知"],
    webSearchPolicy: {
      requiredTerms: ["教育部", "公开通知"],
      preferredSiteFilters: ["site:moe.gov.cn"]
    }
  }, 5);

  assert.equal(queries.some((entry) => entry.includes("教育部")), true);
  assert.equal(queries.some((entry) => entry.includes("公开通知")), true);
  assert.equal(queries.some((entry) => entry.includes("site:moe.gov.cn")), true);
});

test("超长材料句不会原样进入查询，而会压成较短主题词", () => {
  const queries = buildResearchQueriesForItem({
    acquisitionMode: "internal_definition_first",
    statement: "系列产品国内外竞争对手分析表 竞企分析 卓异环境竞争分析 企业代表 产品 优劣势 产品 优劣势 瑞士SULZER、北洋化工等 昂贵的合金、碳纤维材料、金属材料等 优势：先发优势 劣势：进口价格高、周期长，国产耐腐蚀性差、寿命低、分离效率低。",
    sourceLabel: "卓异环境商业计划书",
    reason: "这条候选与其他候选的适用范围是否冲突，需要人工澄清？",
    expectedEvidence: ["业务边界定义", "适用场景说明", "生效条件说明"]
  }, 3);

  assert.equal(Array.isArray(queries), true);
  assert.equal(queries.length > 0, true);
  assert.equal(queries.every((entry) => entry.length <= 72), true);
  assert.equal(
    queries.some((entry) => entry.includes("卓异环境商业计划书") || entry.includes("适用范围")),
    true
  );
  assert.equal(
    queries.some((entry) => entry.includes("瑞士SULZER、北洋化工等 昂贵的合金、碳纤维材料")),
    false
  );
});
