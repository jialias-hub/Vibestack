"use strict";

const crypto = require("node:crypto");

const FORBIDDEN_FIELD_NAMES = new Set([
  "apiKey",
  "api_key",
  "Authorization",
  "authorization",
  "providerCredentials",
  "provider_credentials",
  "x-api-key"
]);

const INTERNAL_RUNTIME_FIELD_NAMES = new Set([
  "activeContextV2",
  "runtimeExecutionBundleV2",
  "firstDraftInput",
  "firstDraftNodeResult",
  "preparedRequestV2",
  "modelMessageContract",
  "modelRequest",
  "messages",
  "executablePromptPayload",
  "promptContract",
  "packRuntimePolicy",
  "promptMaterialPlan",
  "validationPolicy",
  "repairPolicy",
  "deliveryDecision",
  "nodeRuntimeConfig",
  "generationObligations",
  "validationObligations",
  "runtimePlan"
]);

function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function redactCredentialValue(rawValue) {
  const text = String(rawValue || "").trim();
  if (!text) {
    return "";
  }
  return text.replace(/^Bearer\s+/i, "").trim();
}

function buildCredentialFingerprint(value) {
  const normalized = redactCredentialValue(value);
  if (!normalized) {
    return null;
  }
  return crypto
    .createHash("sha256")
    .update(normalized)
    .digest("hex")
    .slice(0, 12);
}

function collectCredentialLeafValues(value, bucket = new Set()) {
  if (Array.isArray(value)) {
    for (const item of value) {
      collectCredentialLeafValues(item, bucket);
    }
    return bucket;
  }

  if (isPlainObject(value)) {
    for (const nestedValue of Object.values(value)) {
      collectCredentialLeafValues(nestedValue, bucket);
    }
    return bucket;
  }

  const normalized = redactCredentialValue(value);
  if (normalized) {
    bucket.add(normalized);
  }
  return bucket;
}

function collectRuntimeSecretValues(payload, bucket = new Set()) {
  if (Array.isArray(payload)) {
    for (const item of payload) {
      collectRuntimeSecretValues(item, bucket);
    }
    return bucket;
  }

  if (!isPlainObject(payload)) {
    return bucket;
  }

  for (const [key, value] of Object.entries(payload)) {
    if (FORBIDDEN_FIELD_NAMES.has(key)) {
      collectCredentialLeafValues(value, bucket);
      continue;
    }
    collectRuntimeSecretValues(value, bucket);
  }

  return bucket;
}

function inferCredentialSource(container = {}) {
  const credentialSource = String(container.credentialSource || container.credentialSourceHint || "").trim();
  return credentialSource || null;
}

function mapCredentialKind(fieldName) {
  if (fieldName === "Authorization" || fieldName === "authorization") {
    return "bearer_token";
  }
  if (fieldName === "x-api-key") {
    return "header_token";
  }
  return "direct_token";
}

function normalizeAuthMode(authMode) {
  const mode = String(authMode || "").trim().toLowerCase();
  if (!mode) {
    return null;
  }
  if (mode === "bearer") {
    return "bearer";
  }
  if (mode === "header" || mode === "x-api-key") {
    return "header";
  }
  return "other";
}

function collectContainerCredentialDescriptors(container = {}, discovered = []) {
  for (const [key, value] of Object.entries(container)) {
    if (FORBIDDEN_FIELD_NAMES.has(key)) {
      const leafValues = Array.from(collectCredentialLeafValues(value));
      for (const leafValue of leafValues) {
        discovered.push({
          value: leafValue,
          kind: mapCredentialKind(key)
        });
      }
      continue;
    }

    if ((key === "headers" || key === "providerCredentials" || key === "provider_credentials") && isPlainObject(value)) {
      collectContainerCredentialDescriptors(value, discovered);
    }
  }

  return discovered;
}

function summarizeCredentialMetadata(container = {}) {
  const descriptors = collectContainerCredentialDescriptors(container);
  if (descriptors.length === 0) {
    return null;
  }

  return {
    credentialPresent: true,
    credentialSource: inferCredentialSource(container),
    credentialKind: Array.from(new Set(descriptors.map((item) => item.kind))).join("+") || null,
    credentialFingerprint: buildCredentialFingerprint(descriptors[0]?.value || null),
    authMode: normalizeAuthMode(container.authMode || null),
    modelRoutingRole: container.modelRoutingRole || null
  };
}

function redactString(value, secrets) {
  let text = String(value || "");
  for (const secret of secrets) {
    if (!secret) {
      continue;
    }
    text = text.split(secret).join("[redacted]");
    const bearerForm = `Bearer ${secret}`;
    text = text.split(bearerForm).join("Bearer [redacted]");
  }
  return text.replace(
    /\b(apiKey|api_key|Authorization|authorization|providerCredentials|provider_credentials|x-api-key)\b/g,
    "[redacted_key]"
  );
}

function sanitizeNode(value, secrets) {
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeNode(item, secrets));
  }
  if (typeof value === "string") {
    return redactString(value, secrets);
  }
  if (!isPlainObject(value)) {
    return value;
  }

  const sanitized = {};
  for (const [key, item] of Object.entries(value)) {
    if (FORBIDDEN_FIELD_NAMES.has(key) || INTERNAL_RUNTIME_FIELD_NAMES.has(key)) {
      continue;
    }
    sanitized[key] = sanitizeNode(item, secrets);
  }

  const credentialMetadata = summarizeCredentialMetadata(value);
  if (credentialMetadata) {
    sanitized.credentialPresent = true;
    if (credentialMetadata.credentialSource) {
      sanitized.credentialSource = credentialMetadata.credentialSource;
    }
    if (credentialMetadata.credentialKind) {
      sanitized.credentialKind = credentialMetadata.credentialKind;
    }
    if (credentialMetadata.credentialFingerprint) {
      sanitized.credentialFingerprint = credentialMetadata.credentialFingerprint;
    }
    if (credentialMetadata.authMode) {
      sanitized.authMode = credentialMetadata.authMode;
    }
    if (credentialMetadata.modelRoutingRole) {
      sanitized.modelRoutingRole = credentialMetadata.modelRoutingRole;
    }
  }

  return sanitized;
}

function sanitizeFormalRuntimeResponse(payload) {
  const secrets = collectRuntimeSecretValues(payload);
  return sanitizeNode(payload, secrets);
}

module.exports = {
  sanitizeFormalRuntimeResponse
};
