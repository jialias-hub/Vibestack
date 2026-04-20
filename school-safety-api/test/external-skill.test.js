const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

const { getPackRegistry, clearPackRegistryCache } = require("../modules/tr/pack-registry");

const projectRoot = path.resolve(__dirname, "..");

function getExternalSkillRecord(skillRuntime) {
  return skillRuntime.getSkillRecord("capability.skill.external_tracewatch_probe.v1");
}

test("外部 skill 应通过 pack manifest + capability registry 注册并完成 load/disable 初始接入", () => {
  clearPackRegistryCache();
  const packBundle = getPackRegistry(projectRoot).getActivePack();
  const skillRuntime = packBundle.skillRuntime;
  const record = getExternalSkillRecord(skillRuntime);

  assert.ok(record);
  assert.equal(record.state, "disabled");
  assert.equal(record.manifest.skillId, "external_tracewatch_probe");
  assert.equal(record.manifest.entry, "skills/external-tracewatch-probe/index.js");
  assert.equal(record.lifecycleLog.includes("loaded"), true);
  assert.equal(packBundle.getSkillCapabilityEntries().some((entry) => entry.capabilityId === "capability.skill.external_tracewatch_probe.v1"), true);
});

test("外部 skill 启用后应能通过真实子进程 stdio 执行，并保留 transport 证据", () => {
  clearPackRegistryCache();
  const packBundle = getPackRegistry(projectRoot).getActivePack();
  const skillRuntime = packBundle.skillRuntime;

  skillRuntime.enableSkill("capability.skill.external_tracewatch_probe.v1", {
    reason: "test_enable_external_skill"
  });

  const results = skillRuntime.invokeHook("tracewatch.eval", {
    requestId: "REQ-EXT-1",
    externalSkillMode: "normal"
  });
  const externalResult = results.find((item) => item.skillCapabilityRef === "capability.skill.external_tracewatch_probe.v1");

  assert.ok(externalResult);
  assert.equal(externalResult.bindingState, "active");
  assert.equal(externalResult.meta.transport, "subprocess_stdio");
  assert.equal(externalResult.meta.adapterBehavior, "normal");
  assert.deepEqual(externalResult.writes, {
    advisory_notes: ["external-skill:tracewatch.eval"]
  });
});

test("外部 skill 的真实子进程超时应触发 degraded，再次超时升级 isolated", () => {
  clearPackRegistryCache();
  const packBundle = getPackRegistry(projectRoot).getActivePack();
  const skillRuntime = packBundle.skillRuntime;

  skillRuntime.enableSkill("capability.skill.external_tracewatch_probe.v1", {
    reason: "test_enable_external_timeout"
  });

  const firstResults = skillRuntime.invokeHook("tracewatch.eval", {
    requestId: "REQ-EXT-TIMEOUT-1",
    externalSkillMode: "timeout"
  });
  const firstExternal = firstResults.find((item) => item.skillCapabilityRef === "capability.skill.external_tracewatch_probe.v1");

  assert.ok(firstExternal);
  assert.equal(firstExternal.bindingState, "dropped");
  assert.equal(getExternalSkillRecord(skillRuntime).state, "degraded");

  skillRuntime.enableSkill("capability.skill.external_tracewatch_probe.v1", {
    reason: "manual_retry_external_timeout"
  });

  const secondResults = skillRuntime.invokeHook("tracewatch.eval", {
    requestId: "REQ-EXT-TIMEOUT-2",
    externalSkillMode: "timeout"
  });
  const secondExternal = secondResults.find((item) => item.skillCapabilityRef === "capability.skill.external_tracewatch_probe.v1");

  assert.ok(secondExternal);
  assert.equal(secondExternal.bindingState, "quarantined");
  assert.equal(getExternalSkillRecord(skillRuntime).state, "isolated");
});

test("外部 skill 越权写保护槽位时必须被隔离，手动停用后不再参与执行", () => {
  clearPackRegistryCache();
  const packBundle = getPackRegistry(projectRoot).getActivePack();
  const skillRuntime = packBundle.skillRuntime;

  skillRuntime.enableSkill("capability.skill.external_tracewatch_probe.v1", {
    reason: "test_enable_external_overreach"
  });

  const overreachResults = skillRuntime.invokeHook("tracewatch.eval", {
    requestId: "REQ-EXT-OVERREACH-1",
    externalSkillMode: "overreach"
  });
  const overreachExternal = overreachResults.find((item) => item.skillCapabilityRef === "capability.skill.external_tracewatch_probe.v1");

  assert.ok(overreachExternal);
  assert.equal(overreachExternal.bindingState, "quarantined");
  assert.equal(getExternalSkillRecord(skillRuntime).state, "isolated");
});

test("外部 skill 手动 disable 后不再参与执行", () => {
  clearPackRegistryCache();
  const packBundle = getPackRegistry(projectRoot).getActivePack();
  const skillRuntime = packBundle.skillRuntime;

  skillRuntime.enableSkill("capability.skill.external_tracewatch_probe.v1", {
    reason: "test_enable_external_disable"
  });
  skillRuntime.disableSkill("capability.skill.external_tracewatch_probe.v1", {
    reason: "manual_disable_external_skill"
  });

  assert.equal(getExternalSkillRecord(skillRuntime).state, "disabled");
  assert.equal(skillRuntime.getHookBindings("tracewatch.eval").some((item) => item.skillCapabilityRef === "capability.skill.external_tracewatch_probe.v1"), false);
});
