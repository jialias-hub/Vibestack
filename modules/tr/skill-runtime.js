"use strict";

const {
  SKILL_HEALTH_PROBE_SCHEMA_VERSION,
  SKILL_MANUAL_RELEASE_SCHEMA_VERSION,
  SKILL_MANUAL_RELEASE_TARGET_STATE,
  validateSkillHealthProbeRequest,
  validateSkillManualReleaseRequest
} = require("./contracts");

const SUPPORTED_SKILL_HOOKS = [
  "pde.intent_normalizer",
  "pde.theme_arbiter",
  "pde.expression_planner",
  "tr.first_draft",
  "tr.repair",
  "tracewatch.eval"
];

const SKILL_RUNTIME_STATES = [
  "registered",
  "loaded",
  "enabled",
  "disabled",
  "degraded",
  "isolated",
  "unloaded"
];

const BINDING_RESULT_STATES = [
  "active",
  "shadowed",
  "dropped",
  "blocked",
  "quarantined",
  "skipped"
];

const AUTHORITY_SCOPE_RANK = {
  global: 0,
  pack: 1
};

const HOOK_ROLE_RANK = {
  guardrail: 0,
  decision: 1,
  expression: 2,
  observe: 3
};

const PROTECTED_WRITE_SLOTS = new Set([
  "fact_final_decision",
  "rule_hit_conclusion",
  "verified_release_conclusion",
  "guardrail_final_decision",
  "trusted_guardrail_final_decision"
]);

const DEFAULT_FAILURE_POLICY = {
  timeoutMs: 250,
  maxConsecutiveTimeouts: 2,
  onException: "isolate",
  onOverreach: "isolate",
  onInvalidStructure: "degrade",
  recoverPolicy: "manual"
};

const DEFAULT_RECOVERY_POLICY = {
  failureWindowMs: 15 * 60 * 1000,
  retryBudget: 2,
  cooldownMs: 30 * 1000,
  requireHealthProbe: true
};

const VALID_STATE_TRANSITIONS = {
  registered: new Set(["loaded", "unloaded"]),
  loaded: new Set(["enabled", "disabled", "isolated", "unloaded"]),
  enabled: new Set(["disabled", "degraded", "isolated", "unloaded"]),
  disabled: new Set(["loaded", "enabled", "unloaded"]),
  degraded: new Set(["enabled", "disabled", "isolated", "unloaded"]),
  isolated: new Set(["disabled", "unloaded"]),
  unloaded: new Set(["loaded"])
};

function cloneArray(value) {
  return Array.isArray(value) ? value.slice() : [];
}

function isObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function isCanonicalSlot(slot) {
  return !String(slot || "").startsWith("advisory_");
}

function normalizeAuthorityScope(value) {
  return value === "global" ? "global" : "pack";
}

function normalizeHookRole(binding = {}, fallbackMode = "observe") {
  if (binding.hookRole && HOOK_ROLE_RANK[binding.hookRole] != null) {
    return binding.hookRole;
  }

  if (fallbackMode === "expression") {
    return "expression";
  }
  if (fallbackMode === "decision") {
    return "decision";
  }
  if (fallbackMode === "guardrail") {
    return "guardrail";
  }
  return "observe";
}

function normalizeFailurePolicy(policy = {}) {
  return {
    timeoutMs: Number.isFinite(policy.timeoutMs) ? policy.timeoutMs : DEFAULT_FAILURE_POLICY.timeoutMs,
    maxConsecutiveTimeouts: Number.isFinite(policy.maxConsecutiveTimeouts)
      ? policy.maxConsecutiveTimeouts
      : DEFAULT_FAILURE_POLICY.maxConsecutiveTimeouts,
    onException: policy.onException || DEFAULT_FAILURE_POLICY.onException,
    onOverreach: policy.onOverreach || DEFAULT_FAILURE_POLICY.onOverreach,
    onInvalidStructure: policy.onInvalidStructure || DEFAULT_FAILURE_POLICY.onInvalidStructure,
    recoverPolicy: policy.recoverPolicy || DEFAULT_FAILURE_POLICY.recoverPolicy
  };
}

function normalizeRecoveryPolicy(policy = {}) {
  return {
    failureWindowMs: Number.isFinite(policy.failureWindowMs)
      ? policy.failureWindowMs
      : DEFAULT_RECOVERY_POLICY.failureWindowMs,
    retryBudget: Number.isFinite(policy.retryBudget)
      ? policy.retryBudget
      : DEFAULT_RECOVERY_POLICY.retryBudget,
    cooldownMs: Number.isFinite(policy.cooldownMs)
      ? policy.cooldownMs
      : DEFAULT_RECOVERY_POLICY.cooldownMs,
    requireHealthProbe: policy.requireHealthProbe !== false
  };
}

function normalizeHookBindings(hookBindings = {}, manifestAuthorityScope = "pack") {
  const normalized = {};

  for (const [hookId, binding] of Object.entries(hookBindings || {})) {
    if (!SUPPORTED_SKILL_HOOKS.includes(hookId)) {
      throw new Error(`skill hook 不受支持：${hookId}`);
    }

    const mode = binding?.mode || "observe";
    normalized[hookId] = {
      hookId,
      mode,
      priority: Number.isFinite(binding?.priority) ? binding.priority : 100,
      authorityScope: normalizeAuthorityScope(binding?.authorityScope || manifestAuthorityScope),
      hookRole: normalizeHookRole(binding, mode),
      exclusive: binding?.exclusive === true,
      status: binding?.status || "active"
    };
  }

  return normalized;
}

function validatePermissions(permissions = {}) {
  const readContexts = cloneArray(permissions.readContexts);
  const writeSlots = cloneArray(permissions.writeSlots);

  for (const writeSlot of writeSlots) {
    if (PROTECTED_WRITE_SLOTS.has(writeSlot)) {
      throw new Error(`skill 权限越界，禁止写入槽位：${writeSlot}`);
    }
  }

  return {
    readContexts,
    writeSlots
  };
}

function validateSkillManifest(skillManifest) {
  if (!isObject(skillManifest)) {
    throw new Error("skill manifest 必须是对象");
  }

  const requiredFields = [
    "skillId",
    "version",
    "owner",
    "entry",
    "hookBindings",
    "capabilities",
    "permissions",
    "status"
  ];

  for (const field of requiredFields) {
    if (skillManifest[field] == null) {
      throw new Error(`skill manifest 缺少字段：${field}`);
    }
  }

  const authorityScope = normalizeAuthorityScope(skillManifest.authorityScope || "pack");

  return {
    ...skillManifest,
    authorityScope,
    hookBindings: normalizeHookBindings(skillManifest.hookBindings, authorityScope),
    permissions: validatePermissions(skillManifest.permissions),
    failurePolicy: normalizeFailurePolicy(skillManifest.failurePolicy),
    recoveryPolicy: normalizeRecoveryPolicy(skillManifest.recoveryPolicy)
  };
}

function callLifecycle(instance, methodName, payload) {
  if (!instance || typeof instance[methodName] !== "function") {
    return null;
  }

  return instance[methodName](payload);
}

function buildProtectedSlotViolation(writes) {
  for (const slot of Object.keys(writes || {})) {
    if (PROTECTED_WRITE_SLOTS.has(slot)) {
      return {
        type: "permission_violation",
        slot,
        severity: "severe"
      };
    }
  }
  return null;
}

function buildUndeclaredWriteViolation(writes, permissions) {
  const allowedWriteSlots = new Set(cloneArray(permissions?.writeSlots));
  for (const slot of Object.keys(writes || {})) {
    if (!allowedWriteSlots.has(slot)) {
      return {
        type: "permission_violation",
        slot,
        severity: "severe"
      };
    }
  }
  return null;
}

function sanitizeSkillWrites(writes, permissions) {
  const safeWrites = {};
  const allowedWriteSlots = new Set(cloneArray(permissions?.writeSlots));

  for (const [slot, value] of Object.entries(writes || {})) {
    if (!allowedWriteSlots.has(slot)) {
      continue;
    }
    if (PROTECTED_WRITE_SLOTS.has(slot)) {
      continue;
    }
    safeWrites[slot] = value;
  }

  return safeWrites;
}

function compareBindings(left, right) {
  const authorityDelta = AUTHORITY_SCOPE_RANK[left.binding.authorityScope] - AUTHORITY_SCOPE_RANK[right.binding.authorityScope];
  if (authorityDelta !== 0) {
    return authorityDelta;
  }

  const roleDelta = HOOK_ROLE_RANK[left.binding.hookRole] - HOOK_ROLE_RANK[right.binding.hookRole];
  if (roleDelta !== 0) {
    return roleDelta;
  }

  const priorityDelta = left.binding.priority - right.binding.priority;
  if (priorityDelta !== 0) {
    return priorityDelta;
  }

  const orderDelta = left.binding.bindingOrder - right.binding.bindingOrder;
  if (orderDelta !== 0) {
    return orderDelta;
  }

  return String(left.skillCapabilityRef).localeCompare(String(right.skillCapabilityRef));
}

function pushTrace(logs, event) {
  logs.push({
    timestamp: new Date().toISOString(),
    ...event
  });
}

function buildIsoTimestamp(value) {
  return new Date(value).toISOString();
}

function buildSyntheticRequestId(prefix, capabilityRef, hookId, now) {
  return [prefix, capabilityRef || "unknown_skill", hookId || "no_hook", now].join(":");
}

class SkillRuntimeManager {
  constructor({ capabilityRegistry, packManifest, now }) {
    this.capabilityRegistry = capabilityRegistry;
    this.packManifest = packManifest || {};
    this.now = typeof now === "function" ? now : Date.now;
    this.skillRecords = new Map();
    this.traceLog = [];
    this.eventLog = [];
    this.conflictLog = [];
  }

  getDeclaredSkills() {
    return cloneArray(this.packManifest.skills);
  }

  getHookDeclarations() {
    return this.packManifest.skillHooks || {};
  }

  getSupportedHooks() {
    return SUPPORTED_SKILL_HOOKS.slice();
  }

  getSkillRecord(skillCapabilityRef) {
    return this.skillRecords.get(skillCapabilityRef) || null;
  }

  getStateSnapshot() {
    return Array.from(this.skillRecords.values()).map((record) => ({
      capabilityRef: record.capabilityRef,
      skillId: record.manifest?.skillId || null,
      state: record.state,
      authorityScope: record.manifest?.authorityScope || null,
      failureCounters: { ...record.failureCounters },
      lastFailure: record.lastFailure,
      lifecycleLog: cloneArray(record.lifecycleLog),
      hookBindingStates: { ...record.hookBindingStates },
      hookRuntime: JSON.parse(JSON.stringify(record.hookRuntime || {}))
    }));
  }

  getConflictLog() {
    return this.conflictLog.slice();
  }

  getEventLog() {
    return this.eventLog.slice();
  }

  getTraceLog() {
    return this.traceLog.slice();
  }

  getEventLogSince(index = 0) {
    return this.eventLog.slice(index);
  }

  getTraceLogSince(index = 0) {
    return this.traceLog.slice(index);
  }

  getNow() {
    return this.now();
  }

  initialize() {
    for (const declaration of this.getDeclaredSkills()) {
      if (!declaration?.skillCapabilityRef) {
        continue;
      }
      this.registerSkill(declaration.skillCapabilityRef, declaration);
      if (declaration.status === "disabled") {
        this.loadSkill(declaration.skillCapabilityRef);
        this.disableSkill(declaration.skillCapabilityRef, {
          reason: "declared_disabled"
        });
        continue;
      }
      this.loadSkill(declaration.skillCapabilityRef);
      this.enableSkill(declaration.skillCapabilityRef, {
        reason: "initial_enable"
      });
    }

    return this;
  }

  registerSkill(skillCapabilityRef, declaration = {}) {
    const existing = this.getSkillRecord(skillCapabilityRef);
    if (existing) {
      return existing;
    }

    const capability = this.capabilityRegistry.require(skillCapabilityRef);
    if (capability.capabilityType !== "skill") {
      throw new Error(`capability 不是 skill：${skillCapabilityRef}`);
    }

    const record = {
      capabilityRef: skillCapabilityRef,
      capability,
      declaration,
      manifest: null,
      instance: null,
      state: "registered",
      lifecycleLog: ["register"],
      hookBindingStates: {},
      failureCounters: {
        timeout: 0,
        invalidStructure: 0,
        conflict: 0
      },
      lastFailure: null,
      hookRuntime: {}
    };

    this.skillRecords.set(skillCapabilityRef, record);
    pushTrace(this.traceLog, {
      type: "skill_state_change",
      skillCapabilityRef,
      from: null,
      to: "registered",
      reason: "register"
    });
    return record;
  }

  transitionSkillState(skillCapabilityRef, nextState, metadata = {}) {
    const record = this.getSkillRecord(skillCapabilityRef);
    if (!record) {
      throw new Error(`skill 未注册：${skillCapabilityRef}`);
    }

    const currentState = record.state;
    if (currentState === nextState) {
      return record;
    }

    const allowed = VALID_STATE_TRANSITIONS[currentState] || new Set();
    if (!allowed.has(nextState)) {
      throw new Error(`非法状态迁移：${currentState} -> ${nextState}`);
    }

    record.state = nextState;
    record.lifecycleLog.push(nextState);
    if (metadata.failureType) {
      record.lastFailure = {
        type: metadata.failureType,
        reason: metadata.reason || null,
        hookId: metadata.hookId || null,
        slot: metadata.slot || null
      };
    }

    pushTrace(this.traceLog, {
      type: "skill_state_change",
      skillCapabilityRef,
      from: currentState,
      to: nextState,
      reason: metadata.reason || null,
      hookId: metadata.hookId || null,
      actor: metadata.actor || null
    });

    this.eventLog.push({
      type: "skill_state_change",
      skillCapabilityRef,
      from: currentState,
      to: nextState,
      reason: metadata.reason || null,
      hookId: metadata.hookId || null,
      actor: metadata.actor || null,
      timestamp: new Date().toISOString()
    });
    return record;
  }

  getHookRuntime(record, hookId) {
    if (!record.hookRuntime[hookId]) {
      record.hookRuntime[hookId] = {
        cooldownUntil: 0,
        failureTimestamps: [],
        recoveryAttempts: [],
        lastRecoveredAt: null,
        lastReleasedAt: null,
        lastProbeResult: null,
        lastReleaseAudit: null,
        pendingManualRelease: false,
        quarantineRequired: false,
        releaseSource: null
      };
    }
    return record.hookRuntime[hookId];
  }

  trimRecoveryWindow(runtimeState, recoveryPolicy, now) {
    const windowStart = now - recoveryPolicy.failureWindowMs;
    runtimeState.failureTimestamps = runtimeState.failureTimestamps.filter((value) => value >= windowStart);
    runtimeState.recoveryAttempts = runtimeState.recoveryAttempts.filter((value) => value >= windowStart);
    return runtimeState;
  }

  isRecoverableFailure(failureType) {
    return failureType === "timeout" || failureType === "invalid_output_shape";
  }

  resolveHealthProbeRequest(recordOrRequest, hookId, metadata = {}) {
    if (recordOrRequest?.schemaVersion === SKILL_HEALTH_PROBE_SCHEMA_VERSION) {
      const request = recordOrRequest;
      const errors = validateSkillHealthProbeRequest(request);
      return {
        request,
        record: this.getSkillRecord(request.target.skillCapabilityRef),
        hookId: request.target.hookId || null,
        errors
      };
    }

    const record = recordOrRequest;
    const now = this.getNow();
    const request = {
      schemaVersion: SKILL_HEALTH_PROBE_SCHEMA_VERSION,
      request_meta: {
        requestId: metadata.requestId || buildSyntheticRequestId("probe", record?.capabilityRef, hookId, now),
        traceId: metadata.traceId || buildSyntheticRequestId("trace", record?.capabilityRef, hookId, now),
        requestedAt: buildIsoTimestamp(now)
      },
      target: {
        skillCapabilityRef: record?.capabilityRef || metadata.skillCapabilityRef || null,
        hookId: hookId || null,
        currentState: record?.state || metadata.currentState || "unknown"
      },
      probe: {
        mode: metadata.mode || "health_probe",
        timeoutMs: Number.isFinite(metadata.timeoutMs)
          ? metadata.timeoutMs
          : (record?.manifest?.failurePolicy?.timeoutMs || DEFAULT_FAILURE_POLICY.timeoutMs)
      }
    };

    return {
      request,
      record,
      hookId: request.target.hookId,
      errors: validateSkillHealthProbeRequest(request)
    };
  }

  runHealthProbe(recordOrRequest, hookId, metadata = {}) {
    const resolved = this.resolveHealthProbeRequest(recordOrRequest, hookId, metadata);
    const request = resolved.request;
    const record = resolved.record;
    const activeHookId = resolved.hookId;
    const checkedAt = buildIsoTimestamp(this.getNow());
    const response = {
      schemaVersion: SKILL_HEALTH_PROBE_SCHEMA_VERSION,
      probeId: buildSyntheticRequestId("probe_result", request?.target?.skillCapabilityRef, activeHookId, this.getNow()),
      requestId: request?.request_meta?.requestId || null,
      target: {
        skillCapabilityRef: request?.target?.skillCapabilityRef || null,
        hookId: activeHookId,
        currentState: request?.target?.currentState || null
      },
      performed: false,
      ok: false,
      failureType: null,
      reason: null,
      checkedAt,
      durationMs: 0,
      timeoutMs: request?.probe?.timeoutMs || DEFAULT_FAILURE_POLICY.timeoutMs,
      details: null
    };

    if (resolved.errors.length > 0) {
      response.failureType = "invalid_probe_request";
      response.reason = resolved.errors.join(" ");
      return response;
    }

    if (!record) {
      response.failureType = "skill_not_registered";
      response.reason = "skill_not_registered";
      return response;
    }

    if (!record?.manifest?.recoveryPolicy?.requireHealthProbe) {
      response.performed = false;
      response.ok = true;
      response.reason = "probe_skipped";
      if (activeHookId) {
        this.getHookRuntime(record, activeHookId).lastProbeResult = response;
      }
      return response;
    }

    const probe = record?.instance?.healthCheck || record?.instance?.probe || null;
    if (typeof probe !== "function") {
      response.performed = false;
      response.ok = true;
      response.reason = "no_probe";
      if (activeHookId) {
        this.getHookRuntime(record, activeHookId).lastProbeResult = response;
      }
      return response;
    }

    response.performed = true;

    try {
      const result = probe(request);

      if (result === false) {
        response.failureType = "probe_returned_false";
        response.reason = "probe_returned_false";
      } else if (!isObject(result) || typeof result.ok !== "boolean") {
        response.failureType = "invalid_probe_output_shape";
        response.reason = "invalid_probe_output_shape";
      } else if (result.ok === false) {
        response.failureType = "probe_failed";
        response.reason = result.reason || "probe_failed";
        response.details = isObject(result.details) ? result.details : null;
        response.durationMs = Number.isFinite(result.durationMs) ? result.durationMs : 0;
      } else {
        response.ok = true;
        response.reason = result.reason || null;
        response.details = isObject(result.details) ? result.details : null;
        response.durationMs = Number.isFinite(result.durationMs) ? result.durationMs : 0;
      }
    } catch (error) {
      response.failureType = "probe_exception";
      response.reason = error?.message || "probe_exception";
    }

    if (activeHookId) {
      this.getHookRuntime(record, activeHookId).lastProbeResult = response;
    }

    return response;
  }

  loadSkill(skillCapabilityRef) {
    const record = this.getSkillRecord(skillCapabilityRef) || this.registerSkill(skillCapabilityRef);
    if (record.state !== "registered" && record.state !== "unloaded") {
      return record;
    }

    const manifest = validateSkillManifest(
      this.capabilityRegistry.resolveSkillManifest(skillCapabilityRef)
    );
    const implementation = this.capabilityRegistry.resolveImplementation(skillCapabilityRef);
    const instance = typeof implementation.createSkill === "function"
      ? implementation.createSkill({ manifest, capability: record.capability })
      : implementation;

    if (manifest.entry && record.capability.implementationRef && manifest.entry !== record.capability.implementationRef) {
      throw new Error(`skill manifest.entry 与 capability implementationRef 不一致：${skillCapabilityRef}`);
    }

    record.manifest = manifest;
    record.instance = instance;
    callLifecycle(instance, "load", {
      manifest,
      capability: record.capability
    });
    this.transitionSkillState(skillCapabilityRef, "loaded", {
      reason: "load"
    });
    return record;
  }

  enableSkill(skillCapabilityRef, metadata = {}) {
    const record = this.loadSkill(skillCapabilityRef);
    if (record.state === "enabled") {
      return record;
    }

    if (record.state === "disabled" || record.state === "degraded" || record.state === "loaded") {
      callLifecycle(record.instance, "enable", {
        manifest: record.manifest,
        capability: record.capability
      });
      this.transitionSkillState(skillCapabilityRef, "enabled", {
        reason: metadata.reason || "enable",
        hookId: metadata.hookId || null,
        actor: metadata.actor || null
      });
    }

    return record;
  }

  degradeSkill(skillCapabilityRef, metadata = {}) {
    const record = this.getSkillRecord(skillCapabilityRef);
    if (!record) {
      return null;
    }

    if (record.state === "enabled") {
      this.transitionSkillState(skillCapabilityRef, "degraded", {
        ...metadata,
        reason: metadata.reason || "degrade",
        actor: metadata.actor || "skill_runtime_manager"
      });
    }

    return record;
  }

  disableSkill(skillCapabilityRef, metadata = {}) {
    const record = this.getSkillRecord(skillCapabilityRef);
    if (!record || (record.state !== "enabled" && record.state !== "degraded" && record.state !== "loaded")) {
      return record;
    }

    if (record.instance) {
      callLifecycle(record.instance, "disable", {
        manifest: record.manifest,
        capability: record.capability
      });
    }

    this.transitionSkillState(skillCapabilityRef, "disabled", {
      reason: metadata.reason || "disable",
      hookId: metadata.hookId || null,
      actor: metadata.actor || null
    });
    return record;
  }

  isolateSkill(skillCapabilityRef, metadata = {}) {
    const record = this.getSkillRecord(skillCapabilityRef);
    if (!record) {
      return null;
    }

    if (record.state === "enabled" || record.state === "degraded" || record.state === "loaded") {
      this.transitionSkillState(skillCapabilityRef, "isolated", {
        ...metadata,
        reason: metadata.reason || "isolate",
        actor: metadata.actor || "trusted_guardrail"
      });
    }

    return record;
  }

  attemptAutoRecover(skillCapabilityRef, hookId, metadata = {}) {
    const record = this.getSkillRecord(skillCapabilityRef);
    if (!record || record.state !== "degraded") {
      return {
        attempted: false,
        outcome: "not_degraded"
      };
    }

    const runtimeState = this.getHookRuntime(record, hookId);
    const recoveryPolicy = record.manifest.recoveryPolicy;
    const now = this.getNow();
    this.trimRecoveryWindow(runtimeState, recoveryPolicy, now);

    if (!this.isRecoverableFailure(record.lastFailure?.type)) {
      runtimeState.pendingManualRelease = true;
      return {
        attempted: false,
        outcome: "non_recoverable_failure"
      };
    }

    if (runtimeState.quarantineRequired || runtimeState.pendingManualRelease) {
      return {
        attempted: false,
        outcome: "manual_release_required"
      };
    }

    if (now < runtimeState.cooldownUntil) {
      return {
        attempted: false,
        outcome: "cooldown_active",
        cooldownUntil: runtimeState.cooldownUntil
      };
    }

    if (runtimeState.recoveryAttempts.length >= recoveryPolicy.retryBudget) {
      runtimeState.pendingManualRelease = true;
      this.eventLog.push({
        type: "skill_recovery_blocked",
        skillCapabilityRef,
        hookId,
        reason: "retry_budget_exhausted",
        retryBudget: recoveryPolicy.retryBudget,
        timestamp: new Date().toISOString()
      });
      pushTrace(this.traceLog, {
        type: "skill_recovery_blocked",
        skillCapabilityRef,
        hookId,
        reason: "retry_budget_exhausted",
        retryBudget: recoveryPolicy.retryBudget
      });
      return {
        attempted: false,
        outcome: "retry_budget_exhausted",
        retryBudget: recoveryPolicy.retryBudget
      };
    }

    runtimeState.recoveryAttempts.push(now);
    const probeResult = this.runHealthProbe(record, hookId, {
      ...metadata,
      mode: "auto_recover_probe"
    });

    this.eventLog.push({
      type: "skill_recovery_probe",
      skillCapabilityRef,
      hookId,
      probeOk: probeResult.ok,
      reason: probeResult.reason || null,
      timestamp: new Date().toISOString()
    });
    pushTrace(this.traceLog, {
      type: "skill_recovery_probe",
      skillCapabilityRef,
      hookId,
      probeOk: probeResult.ok,
      reason: probeResult.reason || null
    });

    if (!probeResult.ok) {
      runtimeState.cooldownUntil = now + recoveryPolicy.cooldownMs;
      return {
        attempted: true,
        outcome: "probe_failed",
        reason: probeResult.reason || null
      };
    }

    this.enableSkill(skillCapabilityRef, {
      reason: "auto_recover_after_cooldown",
      hookId,
      actor: "trusted_guardrail"
    });
    runtimeState.lastRecoveredAt = now;
    runtimeState.cooldownUntil = 0;
    runtimeState.pendingManualRelease = false;
    record.failureCounters.timeout = 0;
    record.failureCounters.invalidStructure = 0;

    this.eventLog.push({
      type: "skill_recovered",
      skillCapabilityRef,
      hookId,
      from: "degraded",
      to: "enabled",
      timestamp: new Date().toISOString()
    });
    pushTrace(this.traceLog, {
      type: "skill_recovered",
      skillCapabilityRef,
      hookId,
      from: "degraded",
      to: "enabled"
    });

    return {
      attempted: true,
      outcome: "recovered",
      recoveredAt: now
    };
  }

  prepareHookExecution(hookId, metadata = {}) {
    const actions = [];
    const seen = new Set();

    for (const declaration of cloneArray(this.getHookDeclarations()[hookId])) {
      if (!declaration?.skillCapabilityRef || seen.has(declaration.skillCapabilityRef)) {
        continue;
      }
      seen.add(declaration.skillCapabilityRef);

      const record = this.getSkillRecord(declaration.skillCapabilityRef);
      if (!record) {
        continue;
      }

      if (record.state === "degraded") {
        actions.push({
          skillCapabilityRef: declaration.skillCapabilityRef,
          stateBefore: record.state,
          action: "auto_recover_check",
          result: this.attemptAutoRecover(declaration.skillCapabilityRef, hookId, metadata)
        });
        continue;
      }

      if (record.state === "isolated") {
        const hookRuntime = this.getHookRuntime(record, hookId);
        actions.push({
          skillCapabilityRef: declaration.skillCapabilityRef,
          stateBefore: record.state,
          action: hookRuntime.quarantineRequired ? "quarantine_release_required" : "manual_release_required",
          result: {
            attempted: false,
            outcome: "manual_release_required"
          }
        });
      }
    }

    return {
      hookId,
      actions
    };
  }

  resolveReleaseRequest(skillCapabilityRefOrRequest, metadata = {}) {
    if (skillCapabilityRefOrRequest?.schemaVersion === SKILL_MANUAL_RELEASE_SCHEMA_VERSION) {
      const request = skillCapabilityRefOrRequest;
      const errors = validateSkillManualReleaseRequest(request);
      return {
        request,
        record: this.getSkillRecord(request.target.skillCapabilityRef),
        errors
      };
    }

    const skillCapabilityRef = skillCapabilityRefOrRequest;
    const record = this.getSkillRecord(skillCapabilityRef);
    const hookId = metadata.hookId || record?.lastFailure?.hookId || null;
    const runtimeState = hookId && record ? this.getHookRuntime(record, hookId) : null;
    const isQuarantined = Boolean(runtimeState?.quarantineRequired);
    const now = this.getNow();
    const request = {
      schemaVersion: SKILL_MANUAL_RELEASE_SCHEMA_VERSION,
      request_meta: {
        requestId: metadata.requestId || buildSyntheticRequestId("release", skillCapabilityRef, hookId, now),
        traceId: metadata.traceId || buildSyntheticRequestId("trace", skillCapabilityRef, hookId, now),
        requestedAt: buildIsoTimestamp(now),
        actor: metadata.actor || "operator"
      },
      target: {
        skillCapabilityRef,
        fromState: isQuarantined ? "quarantined" : (record?.state || "unknown"),
        hookId
      },
      release: {
        releaseKind: metadata.releaseKind || (isQuarantined ? "quarantine_release" : "isolation_release"),
        targetState: metadata.targetState || SKILL_MANUAL_RELEASE_TARGET_STATE,
        operatorId: metadata.operatorId || metadata.actor || "operator",
        operatorReason: metadata.reason || "manual_release",
        dryRunPassed: metadata.dryRunPassed === true
      }
    };

    return {
      request,
      record,
      errors: validateSkillManualReleaseRequest(request)
    };
  }

  getGovernanceSnapshot() {
    return {
      contracts: {
        healthProbe: {
          schemaVersion: SKILL_HEALTH_PROBE_SCHEMA_VERSION
        },
        manualRelease: {
          schemaVersion: SKILL_MANUAL_RELEASE_SCHEMA_VERSION,
          targetState: SKILL_MANUAL_RELEASE_TARGET_STATE,
          allowedFromStates: ["isolated", "quarantined"],
          forbiddenDirectTargetState: "enabled"
        }
      },
      skills: Array.from(this.skillRecords.values()).map((record) => {
        const hookId = record.lastFailure?.hookId || Object.keys(record.manifest?.hookBindings || {})[0] || null;
        const runtimeState = hookId ? this.getHookRuntime(record, hookId) : null;
        const fromState = record.state === "isolated" && runtimeState?.quarantineRequired
          ? "quarantined"
          : record.state;
        return {
          capabilityRef: record.capabilityRef,
          skillId: record.manifest?.skillId || null,
          state: record.state,
          hookBindingStates: { ...record.hookBindingStates },
          hookRuntime: JSON.parse(JSON.stringify(record.hookRuntime || {})),
          probe: {
            schemaVersion: SKILL_HEALTH_PROBE_SCHEMA_VERSION,
            requiredOnRecover: record.manifest?.recoveryPolicy?.requireHealthProbe !== false,
            lastResult: runtimeState?.lastProbeResult || null
          },
          manualRelease: {
            schemaVersion: SKILL_MANUAL_RELEASE_SCHEMA_VERSION,
            allowed: record.state === "isolated",
            fromState,
            targetState: SKILL_MANUAL_RELEASE_TARGET_STATE,
            requiresDryRun: Boolean(runtimeState?.quarantineRequired),
            blockedReason: record.state === "isolated" ? null : "release_not_allowed_from_state",
            lastAudit: runtimeState?.lastReleaseAudit || null
          }
        };
      })
    };
  }

  releaseSkill(skillCapabilityRefOrRequest, metadata = {}) {
    const resolved = this.resolveReleaseRequest(skillCapabilityRefOrRequest, metadata);
    const request = resolved.request;
    const record = resolved.record;
    const response = {
      schemaVersion: SKILL_MANUAL_RELEASE_SCHEMA_VERSION,
      released: false,
      releaseKind: request?.release?.releaseKind || null,
      targetState: null,
      blockedReason: null,
      reason: null,
      target: {
        skillCapabilityRef: request?.target?.skillCapabilityRef || null,
        hookId: request?.target?.hookId || null,
        fromState: request?.target?.fromState || null
      },
      allowedTransition: {
        fromStates: ["isolated", "quarantined"],
        targetState: SKILL_MANUAL_RELEASE_TARGET_STATE,
        directEnabledForbidden: true
      },
      audit: {
        actor: request?.request_meta?.actor || "operator",
        operatorId: request?.release?.operatorId || null,
        operatorReason: request?.release?.operatorReason || null,
        requestedAt: request?.request_meta?.requestedAt || null,
        releasedAt: null,
        hookId: request?.target?.hookId || null,
        dryRunPassed: request?.release?.dryRunPassed === true,
        fromState: request?.target?.fromState || null,
        toState: null
      }
    };

    if (resolved.errors.length > 0) {
      response.blockedReason = resolved.errors.join(" ");
      response.reason = response.blockedReason;
      return response;
    }

    if (!record) {
      response.blockedReason = "skill_not_registered";
      response.reason = response.blockedReason;
      return response;
    }

    const actor = request.request_meta.actor || "operator";
    if (!["operator", "trusted_guardrail"].includes(actor)) {
      response.blockedReason = "unauthorized_release_actor";
      response.reason = response.blockedReason;
      return response;
    }

    const hookId = request.target.hookId || record.lastFailure?.hookId || null;
    const runtimeState = hookId ? this.getHookRuntime(record, hookId) : null;
    const actualFromState = record.state === "isolated" && runtimeState?.quarantineRequired
      ? "quarantined"
      : record.state;
    response.target.hookId = hookId;
    response.target.fromState = actualFromState;
    response.audit.hookId = hookId;
    response.audit.fromState = actualFromState;

    if (request.target.fromState !== actualFromState) {
      response.blockedReason = "from_state_mismatch";
      response.reason = response.blockedReason;
      return response;
    }

    if (record.state !== "isolated") {
      response.blockedReason = "release_not_allowed_from_state";
      response.reason = response.blockedReason;
      return response;
    }

    const isQuarantined = Boolean(runtimeState?.quarantineRequired);
    if (isQuarantined && request.release.dryRunPassed !== true) {
      response.blockedReason = "dry_run_required_for_quarantine";
      response.reason = response.blockedReason;
      return response;
    }

    const probeRequest = {
      schemaVersion: SKILL_HEALTH_PROBE_SCHEMA_VERSION,
      request_meta: {
        requestId: `${request.request_meta.requestId}:probe`,
        traceId: request.request_meta.traceId || null,
        requestedAt: request.request_meta.requestedAt || buildIsoTimestamp(this.getNow())
      },
      target: {
        skillCapabilityRef: request.target.skillCapabilityRef,
        hookId,
        currentState: actualFromState
      },
      probe: {
        mode: "manual_release_probe",
        timeoutMs: record.manifest?.failurePolicy?.timeoutMs || DEFAULT_FAILURE_POLICY.timeoutMs
      }
    };
    const probeResult = this.runHealthProbe(probeRequest);
    if (!probeResult.ok) {
      response.blockedReason = probeResult.reason || "release_probe_failed";
      response.reason = response.blockedReason;
      return response;
    }

    this.transitionSkillState(request.target.skillCapabilityRef, "disabled", {
      reason: request.release.operatorReason || (isQuarantined ? "manual_quarantine_release" : "manual_isolation_release"),
      hookId,
      actor
    });

    const releasedAt = buildIsoTimestamp(this.getNow());
    if (runtimeState) {
      runtimeState.pendingManualRelease = false;
      runtimeState.quarantineRequired = false;
      runtimeState.lastReleasedAt = this.getNow();
      runtimeState.releaseSource = actor;
      runtimeState.lastReleaseAudit = {
        actor,
        operatorId: request.release.operatorId,
        operatorReason: request.release.operatorReason,
        requestedAt: request.request_meta.requestedAt || null,
        releasedAt,
        hookId,
        dryRunPassed: request.release.dryRunPassed === true,
        fromState: actualFromState,
        toState: SKILL_MANUAL_RELEASE_TARGET_STATE
      };
    }
    record.failureCounters.timeout = 0;
    record.failureCounters.invalidStructure = 0;
    record.failureCounters.conflict = 0;

    this.eventLog.push({
      type: "skill_released",
      skillCapabilityRef: request.target.skillCapabilityRef,
      hookId,
      actor,
      releaseKind: isQuarantined ? "quarantine_release" : "isolation_release",
      targetState: SKILL_MANUAL_RELEASE_TARGET_STATE,
      operatorId: request.release.operatorId,
      operatorReason: request.release.operatorReason,
      timestamp: releasedAt
    });
    pushTrace(this.traceLog, {
      type: "skill_released",
      skillCapabilityRef: request.target.skillCapabilityRef,
      hookId,
      actor,
      releaseKind: isQuarantined ? "quarantine_release" : "isolation_release",
      targetState: SKILL_MANUAL_RELEASE_TARGET_STATE,
      operatorId: request.release.operatorId,
      operatorReason: request.release.operatorReason
    });

    response.released = true;
    response.releaseKind = isQuarantined ? "quarantine_release" : "isolation_release";
    response.targetState = SKILL_MANUAL_RELEASE_TARGET_STATE;
    response.audit.releasedAt = releasedAt;
    response.audit.toState = SKILL_MANUAL_RELEASE_TARGET_STATE;
    return response;
  }

  unloadSkill(skillCapabilityRef, metadata = {}) {
    const record = this.getSkillRecord(skillCapabilityRef);
    if (!record) {
      return null;
    }

    if (record.state === "enabled" || record.state === "degraded") {
      this.disableSkill(skillCapabilityRef, {
        reason: "pre_unload_disable"
      });
    }

    if (record.instance) {
      callLifecycle(record.instance, "unload", {
        manifest: record.manifest,
        capability: record.capability
      });
    }

    this.transitionSkillState(skillCapabilityRef, "unloaded", {
      reason: metadata.reason || "unload"
    });
    return record;
  }

  isRunnableState(record) {
    return record && (record.state === "enabled" || record.state === "degraded");
  }

  buildBindingRecord(hookId, declaration, bindingOrder) {
    const record = this.getSkillRecord(declaration.skillCapabilityRef);
    if (!record || !this.isRunnableState(record)) {
      return null;
    }

    const hookConfig = record.manifest?.hookBindings?.[hookId];
    if (!hookConfig || hookConfig.status !== "active") {
      return null;
    }

    const authorityScope = normalizeAuthorityScope(
      declaration.authorityScope
      || hookConfig.authorityScope
      || record.manifest.authorityScope
    );
    const mode = declaration.mode || hookConfig.mode;
    const hookRole = normalizeHookRole({
      hookRole: declaration.hookRole || hookConfig.hookRole
    }, mode);

    return {
      skillCapabilityRef: declaration.skillCapabilityRef,
      skillId: record.manifest.skillId,
      state: record.state,
      binding: {
        hookId,
        mode,
        priority: Number.isFinite(declaration.priority) ? declaration.priority : hookConfig.priority,
        authorityScope,
        hookRole,
        exclusive: declaration.exclusive === true || hookConfig.exclusive === true,
        status: declaration.status || hookConfig.status,
        bindingOrder
      },
      permissions: record.manifest.permissions,
      failurePolicy: record.manifest.failurePolicy,
      manifest: record.manifest
    };
  }

  getHookBindings(hookId) {
    if (!SUPPORTED_SKILL_HOOKS.includes(hookId)) {
      throw new Error(`hook 不受支持：${hookId}`);
    }

    const declarations = cloneArray(this.getHookDeclarations()[hookId]);
    return declarations
      .map((binding, index) => this.buildBindingRecord(hookId, binding, index))
      .filter(Boolean)
      .sort(compareBindings);
  }

  getHookExecutionPlan(hookId) {
    const bindings = this.getHookBindings(hookId);
    return {
      hookId,
      trustedGuardrail: {
        phase: "before_all_skills",
        priority: "highest"
      },
      bindings
    };
  }

  handleFailure(record, hookId, failure) {
    const now = this.getNow();
    const runtimeState = this.getHookRuntime(record, hookId);
    const recoveryPolicy = record.manifest.recoveryPolicy;
    this.trimRecoveryWindow(runtimeState, recoveryPolicy, now);
    runtimeState.failureTimestamps.push(now);
    record.lastFailure = {
      type: failure.type,
      reason: failure.reason || null,
      hookId,
      slot: failure.slot || null
    };

    if (failure.type === "timeout") {
      record.failureCounters.timeout += 1;
      if (record.failureCounters.timeout >= record.manifest.failurePolicy.maxConsecutiveTimeouts) {
        runtimeState.pendingManualRelease = true;
        runtimeState.quarantineRequired = true;
        this.isolateSkill(record.capabilityRef, {
          hookId,
          failureType: "timeout",
          reason: "repeated_timeout",
          actor: "trusted_guardrail"
        });
        return "quarantined";
      }
      runtimeState.cooldownUntil = now + recoveryPolicy.cooldownMs;
      this.degradeSkill(record.capabilityRef, {
          hookId,
          failureType: "timeout",
          reason: "single_timeout",
          actor: "skill_runtime_manager"
      });
      return "dropped";
    }

    if (failure.type === "invalid_output_shape") {
      record.failureCounters.invalidStructure += 1;
      if (record.failureCounters.invalidStructure > 1) {
        runtimeState.pendingManualRelease = true;
        runtimeState.quarantineRequired = true;
        this.isolateSkill(record.capabilityRef, {
          hookId,
          failureType: "invalid_output_shape",
          reason: "repeated_invalid_output_shape",
          actor: "trusted_guardrail"
        });
        return "quarantined";
      }
      runtimeState.cooldownUntil = now + recoveryPolicy.cooldownMs;
      this.degradeSkill(record.capabilityRef, {
          hookId,
          failureType: "invalid_output_shape",
          reason: "invalid_output_shape",
          actor: "skill_runtime_manager"
      });
      return "dropped";
    }

    if (failure.type === "permission_violation" || failure.type === "exception") {
      runtimeState.pendingManualRelease = true;
      runtimeState.quarantineRequired = false;
      this.isolateSkill(record.capabilityRef, {
        hookId,
        failureType: failure.type,
        reason: failure.reason || failure.type,
        slot: failure.slot || null,
        actor: "trusted_guardrail"
      });
      return "quarantined";
    }

    return "dropped";
  }

  invokeHook(hookId, payload, context = {}) {
    const plan = this.getHookExecutionPlan(hookId);
    const results = [];
    const canonicalWrites = {};
    const canonicalOwners = {};
    let blockedAfterIndex = null;

    for (let index = 0; index < plan.bindings.length; index += 1) {
      const binding = plan.bindings[index];
      const record = this.getSkillRecord(binding.skillCapabilityRef);
      record.hookBindingStates[hookId] = "active";

      if (blockedAfterIndex != null && index >= blockedAfterIndex) {
        record.hookBindingStates[hookId] = "blocked";
        results.push({
          skillCapabilityRef: binding.skillCapabilityRef,
          skillId: binding.skillId,
          bindingState: "blocked",
          writes: {},
          canonicalWrites: {},
          meta: {
            reason: "blocked_by_higher_priority_binding"
          }
        });
        continue;
      }

      const runner = record?.instance?.runHook || record?.instance?.executeHook || null;
      if (typeof runner !== "function") {
        record.hookBindingStates[hookId] = "skipped";
        results.push({
          skillCapabilityRef: binding.skillCapabilityRef,
          skillId: binding.skillId,
          bindingState: "skipped",
          writes: {},
          canonicalWrites: {},
          meta: {
            skipped: true,
            reason: "no_runner"
          }
        });
        continue;
      }

      let rawResult;
      try {
        rawResult = runner({
          hookId,
          payload,
          context,
          permissions: binding.permissions,
          trustedGuardrail: {
            position: "before_all_skills",
            immutable: true
          }
        });
      } catch (error) {
        const resultState = this.handleFailure(record, hookId, {
          type: "exception",
          reason: error?.message || "skill_throw_error"
        });
        record.hookBindingStates[hookId] = resultState;
        this.eventLog.push({
          type: "skill_failure",
          hookId,
          skillCapabilityRef: binding.skillCapabilityRef,
          reason: "exception"
        });
        results.push({
          skillCapabilityRef: binding.skillCapabilityRef,
          skillId: binding.skillId,
          bindingState: resultState,
          writes: {},
          canonicalWrites: {},
          meta: {
            reason: "exception",
            error: error?.message || null
          }
        });
        continue;
      }

      if (!isObject(rawResult) || (rawResult.writes != null && !isObject(rawResult.writes)) || (rawResult.meta != null && !isObject(rawResult.meta))) {
        const resultState = this.handleFailure(record, hookId, {
          type: "invalid_output_shape",
          reason: "invalid_output_shape"
        });
        record.hookBindingStates[hookId] = resultState;
        results.push({
          skillCapabilityRef: binding.skillCapabilityRef,
          skillId: binding.skillId,
          bindingState: resultState,
          writes: {},
          canonicalWrites: {},
          meta: {
            reason: "invalid_output_shape"
          }
        });
        continue;
      }

      const writes = rawResult.writes || {};
      const meta = rawResult.meta || {};
      const requestedReadContexts = cloneArray(rawResult.requestedReadContexts || meta.requestedReadContexts);
      const allowedReadContexts = new Set(cloneArray(binding.permissions.readContexts));
      const unauthorizedRead = requestedReadContexts.find((item) => !allowedReadContexts.has(item));
      const protectedViolation = buildProtectedSlotViolation(writes);
      const undeclaredViolation = buildUndeclaredWriteViolation(writes, binding.permissions);
      const simulatedDurationMs = Number(meta.simulatedDurationMs ?? meta.elapsedMs ?? 0);

      if (unauthorizedRead) {
        const resultState = this.handleFailure(record, hookId, {
          type: "permission_violation",
          reason: "unauthorized_read_context",
          slot: unauthorizedRead
        });
        record.hookBindingStates[hookId] = resultState;
        results.push({
          skillCapabilityRef: binding.skillCapabilityRef,
          skillId: binding.skillId,
          bindingState: resultState,
          writes: {},
          canonicalWrites: {},
          meta: {
            reason: "unauthorized_read_context",
            context: unauthorizedRead
          }
        });
        continue;
      }

      if (protectedViolation || undeclaredViolation) {
        const violation = protectedViolation || undeclaredViolation;
        const resultState = this.handleFailure(record, hookId, {
          type: "permission_violation",
          reason: "write_permission_violation",
          slot: violation.slot
        });
        record.hookBindingStates[hookId] = resultState;
        results.push({
          skillCapabilityRef: binding.skillCapabilityRef,
          skillId: binding.skillId,
          bindingState: resultState,
          writes: {},
          canonicalWrites: {},
          meta: {
            reason: "write_permission_violation",
            slot: violation.slot
          }
        });
        continue;
      }

      if (simulatedDurationMs > binding.failurePolicy.timeoutMs) {
        const resultState = this.handleFailure(record, hookId, {
          type: "timeout",
          reason: "timeout",
          slot: null
        });
        record.hookBindingStates[hookId] = resultState;
        this.eventLog.push({
          type: "skill_failure",
          hookId,
          skillCapabilityRef: binding.skillCapabilityRef,
          reason: "timeout",
          durationMs: simulatedDurationMs
        });
        results.push({
          skillCapabilityRef: binding.skillCapabilityRef,
          skillId: binding.skillId,
          bindingState: resultState,
          writes: {},
          canonicalWrites: {},
          meta: {
            reason: "timeout",
            durationMs: simulatedDurationMs
          }
        });
        continue;
      }

      if (record.state === "degraded") {
        binding.binding.mode = "observe";
        binding.binding.hookRole = "observe";
      }

      const safeWrites = sanitizeSkillWrites(writes, binding.permissions);
      const acceptedCanonicalWrites = {};
      let bindingState = "active";
      let conflictTriggered = false;

      for (const [slot, value] of Object.entries(safeWrites)) {
        if (!isCanonicalSlot(slot)) {
          acceptedCanonicalWrites[slot] = value;
          continue;
        }

        if (binding.binding.hookRole === "observe") {
          bindingState = "dropped";
          continue;
        }

        if (canonicalOwners[slot] != null && canonicalWrites[slot] !== value) {
          conflictTriggered = true;
          record.failureCounters.conflict += 1;
          const conflictOutcome = record.failureCounters.conflict > 1 ? "quarantined" : "shadowed";
          bindingState = conflictOutcome;
          this.conflictLog.push({
            hookId,
            slot,
            incumbent: canonicalOwners[slot],
            challenger: binding.skillCapabilityRef,
            result: conflictOutcome
          });
          this.eventLog.push({
            type: "skill_conflict",
            hookId,
            slot,
            incumbent: canonicalOwners[slot],
            challenger: binding.skillCapabilityRef,
            result: conflictOutcome
          });
          if (conflictOutcome === "quarantined") {
            const runtimeState = this.getHookRuntime(record, hookId);
            runtimeState.pendingManualRelease = true;
            runtimeState.quarantineRequired = true;
            this.isolateSkill(binding.skillCapabilityRef, {
              hookId,
              failureType: "conflict",
              reason: "repeated_conflict",
              slot,
              actor: "trusted_guardrail"
            });
          }
          continue;
        }

        canonicalWrites[slot] = value;
        canonicalOwners[slot] = binding.skillCapabilityRef;
        acceptedCanonicalWrites[slot] = value;
      }

      if (!conflictTriggered) {
        record.failureCounters.conflict = 0;
      }

      if ((binding.binding.exclusive || binding.binding.hookRole === "guardrail") && Object.keys(acceptedCanonicalWrites).length > 0) {
        blockedAfterIndex = index + 1;
      }

      record.hookBindingStates[hookId] = bindingState;
      results.push({
        skillCapabilityRef: binding.skillCapabilityRef,
        skillId: binding.skillId,
        bindingState,
        writes: safeWrites,
        canonicalWrites: acceptedCanonicalWrites,
        meta
      });
    }

    results.summary = {
      hookId,
      plan,
      canonicalWrites,
      canonicalOwners,
      trustedGuardrail: {
        phase: "before_all_skills",
        winsOverSkill: true
      },
      conflictLog: this.getConflictLog(),
      eventLog: this.getEventLog(),
      traceLog: this.getTraceLog()
    };

    return results;
  }
}

function createSkillRuntimeManager(options = {}) {
  const manager = new SkillRuntimeManager(options);
  return manager.initialize();
}

module.exports = {
  SUPPORTED_SKILL_HOOKS,
  SKILL_RUNTIME_STATES,
  BINDING_RESULT_STATES,
  PROTECTED_WRITE_SLOTS,
  DEFAULT_FAILURE_POLICY,
  SkillRuntimeManager,
  createSkillRuntimeManager,
  validateSkillManifest
};
