"use strict";

function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function compactObject(value = {}) {
  if (!isPlainObject(value)) {
    return {};
  }

  return Object.entries(value).reduce((result, [key, item]) => {
    if (item === null || item === undefined) {
      return result;
    }
    if (Array.isArray(item) && item.length === 0) {
      return result;
    }
    if (typeof item === "string" && item.length === 0) {
      return result;
    }
    if (isPlainObject(item) && Object.keys(item).length === 0) {
      return result;
    }
    result[key] = item;
    return result;
  }, {});
}

function cloneJson(value) {
  return value === undefined ? undefined : JSON.parse(JSON.stringify(value));
}

function normalizeText(value, { arraySeparator = null } = {}) {
  if (value === null || value === undefined) {
    return "";
  }
  if (typeof value === "string") {
    return value.trim();
  }
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  if (Array.isArray(value)) {
    if (typeof arraySeparator !== "string") {
      return "";
    }
    return value
      .map((item) => normalizeText(item, { arraySeparator }))
      .filter(Boolean)
      .join(arraySeparator);
  }
  return "";
}

function normalizeStringArray(value) {
  return Array.isArray(value)
    ? Array.from(new Set(value.map(normalizeText).filter(Boolean)))
    : [];
}

function normalizeTitleStyle(value) {
  const style = normalizeText(value);
  if (style === "hidden" || style === "none" || style === "omit") {
    return "hidden";
  }
  if (style === "plain") {
    return "plain";
  }
  if (style === "markdown") {
    return "markdown";
  }
  return null;
}

function pathParts(path) {
  return typeof path === "string" && path.trim().length > 0
    ? path.trim().split(".").filter(Boolean)
    : [];
}

function readPath(source, path) {
  const parts = pathParts(path);
  if (parts.length === 0) {
    return {
      exists: false,
      value: undefined
    };
  }

  let cursor = source;
  for (const part of parts) {
    if (!isPlainObject(cursor) && !Array.isArray(cursor)) {
      return {
        exists: false,
        value: undefined
      };
    }
    if (!Object.prototype.hasOwnProperty.call(cursor, part)) {
      return {
        exists: false,
        value: undefined
      };
    }
    cursor = cursor[part];
  }

  return {
    exists: true,
    value: cursor
  };
}

function readPolicy(modelMessagePolicy = null) {
  if (!isPlainObject(modelMessagePolicy)) {
    return null;
  }

  const policy = modelMessagePolicy.rendererPolicy || null;
  return isPlainObject(policy) ? policy : null;
}

function countForbiddenLeaks(content = "", forbiddenFields = []) {
  if (typeof content !== "string" || content.length === 0) {
    return [];
  }

  return normalizeStringArray(forbiddenFields).filter((field) => content.includes(field));
}

function extractTemplateKeys(template = "") {
  if (typeof template !== "string" || template.trim().length === 0) {
    return [];
  }

  const matches = template.match(/\{\{\s*([A-Za-z0-9_.]+)\s*\}\}/g) || [];
  return Array.from(new Set(matches.map((item) => item.replace(/\{\{\s*|\s*\}\}/g, "").trim()).filter(Boolean)));
}

function validateRendererPolicy(rendererPolicy = null) {
  const missingContracts = [];
  if (!isPlainObject(rendererPolicy)) {
    return {
      ready: false,
      missingContracts: ["rendererPolicy"]
    };
  }

  const rendererMode = rendererPolicy.rendererMode || null;
  const sectionRenderers = Array.isArray(rendererPolicy.sectionRenderers)
    ? rendererPolicy.sectionRenderers
    : [];

  if (rendererPolicy.source !== "pack_policy") {
    missingContracts.push("rendererPolicy.source");
  }
  if (typeof rendererMode !== "string" || rendererMode.trim().length === 0) {
    missingContracts.push("rendererPolicy.rendererMode");
  }
  if (!normalizeTitleStyle(rendererPolicy.sectionTitleStyle)) {
    missingContracts.push("rendererPolicy.sectionTitleStyle");
  }
  if (typeof rendererPolicy.sectionSeparator !== "string") {
    missingContracts.push("rendererPolicy.sectionSeparator");
  }
  if (typeof rendererPolicy.arraySeparator !== "string") {
    missingContracts.push("rendererPolicy.arraySeparator");
  }
  if (sectionRenderers.length === 0) {
    missingContracts.push("rendererPolicy.sectionRenderers");
  }
  if (!Array.isArray(rendererPolicy.requiredSections) || rendererPolicy.requiredSections.length === 0) {
    missingContracts.push("rendererPolicy.requiredSections");
  }

  for (const section of sectionRenderers) {
    const sectionId = section?.sectionId || null;
    if (!isPlainObject(section) || typeof sectionId !== "string" || sectionId.trim().length === 0) {
      missingContracts.push("rendererPolicy.sectionRenderers.sectionId");
      continue;
    }
    if (typeof section.title !== "string" || section.title.trim().length === 0) {
      missingContracts.push(`rendererPolicy.sectionRenderers.${sectionId}.title`);
    }
    if (
      Object.prototype.hasOwnProperty.call(section, "titleStyle")
      && !normalizeTitleStyle(section.titleStyle)
    ) {
      missingContracts.push(`rendererPolicy.sectionRenderers.${sectionId}.titleStyle`);
    }
    const hasPath = typeof section.path === "string" && section.path.trim().length > 0;
    const hasItemPath = typeof section.itemPath === "string" && section.itemPath.trim().length > 0;
    const hasFields = Array.isArray(section.fields) && section.fields.length > 0;
    const hasText = typeof section.text === "string" && section.text.trim().length > 0;
    const itemTemplate = typeof section.itemTemplate === "string" && section.itemTemplate.trim().length > 0
      ? section.itemTemplate.trim()
      : null;
    if (hasItemPath && typeof section.itemPrefix !== "string") {
      missingContracts.push(`rendererPolicy.sectionRenderers.${sectionId}.itemPrefix`);
    }
    if (itemTemplate) {
      const itemTemplateKeys = extractTemplateKeys(itemTemplate);
      if (itemTemplateKeys.length > 0) {
        const availableTemplateKeys = new Set();
        for (const field of Array.isArray(section.itemFields) ? section.itemFields : []) {
          if (!isPlainObject(field) || typeof field.path !== "string" || field.path.trim().length === 0) {
            continue;
          }
          const relativePath = field.path.trim();
          availableTemplateKeys.add(relativePath);
          availableTemplateKeys.add(relativePath.split(".").slice(-1)[0]);
        }
        for (const templateKey of itemTemplateKeys) {
          if (!availableTemplateKeys.has(templateKey)) {
            missingContracts.push(`rendererPolicy.sectionRenderers.${sectionId}.itemTemplate.${templateKey}`);
          }
        }
      }
    }
    if (!hasPath && !hasItemPath && !hasFields && !hasText) {
      missingContracts.push(`rendererPolicy.sectionRenderers.${sectionId}.content`);
    }
  }

  return {
    ready: missingContracts.length === 0,
    missingContracts: Array.from(new Set(missingContracts))
  };
}

function applyTemplate(template, values, { arraySeparator = null } = {}) {
  if (typeof template !== "string" || template.trim().length === 0) {
    return normalizeText(values.value, { arraySeparator });
  }

  return template.replace(/\{\{\s*([A-Za-z0-9_.]+)\s*\}\}/g, (match, key) => {
    const direct = Object.prototype.hasOwnProperty.call(values, key) ? values[key] : undefined;
    return normalizeText(direct, { arraySeparator });
  }).trim();
}

function renderFields({ source, fields = [], missingPaths, arraySeparator }) {
  const lines = [];

  for (const field of fields) {
    if (!isPlainObject(field) || typeof field.path !== "string" || field.path.trim().length === 0) {
      continue;
    }

    const path = field.path.trim();
    const read = readPath(source, path);
    if (!read.exists) {
      if (field.optional === true) {
        continue;
      }
      missingPaths.push(path);
      continue;
    }

    const text = normalizeText(read.value, { arraySeparator });
    if (!text) {
      continue;
    }

    const label = normalizeText(field.label);
    lines.push(label ? `${label}：${text}` : text);
  }

  return lines;
}

function renderItem({ item, itemFields = [], itemTemplate = null, missingPaths, itemPath, arraySeparator }) {
  const values = {};
  const parts = [];

  for (const field of itemFields) {
    if (!isPlainObject(field) || typeof field.path !== "string" || field.path.trim().length === 0) {
      continue;
    }
    const relativePath = field.path.trim();
    const read = readPath(item, relativePath);
    if (!read.exists) {
      if (field.optional === true) {
        continue;
      }
      missingPaths.push(`${itemPath}.*.${relativePath}`);
      continue;
    }
    values[relativePath] = read.value;
    values[relativePath.split(".").slice(-1)[0]] = read.value;
    const text = normalizeText(read.value, { arraySeparator });
    if (!itemTemplate && text) {
      const label = normalizeText(field.label);
      parts.push(label ? `${label}：${text}` : text);
    }
  }

  const templated = itemTemplate ? applyTemplate(itemTemplate, values, { arraySeparator }) : parts.join(arraySeparator);
  return templated.trim();
}

function renderSection({ section, modelFacingSections, missingPaths, sectionTitleStyle, arraySeparator }) {
  const title = normalizeText(section.title);
  const titleStyle = normalizeTitleStyle(section.titleStyle || sectionTitleStyle);
  const itemPrefix = section.itemPrefix;
  const lines = [];

  if (typeof section.text === "string" && section.text.trim().length > 0) {
    lines.push(section.text.trim());
  }

  if (typeof section.path === "string" && section.path.trim().length > 0) {
    const path = section.path.trim();
    const read = readPath(modelFacingSections, path);
    if (!read.exists) {
      missingPaths.push(path);
    } else {
      const valueText = normalizeText(read.value, { arraySeparator });
      if (valueText) {
        lines.push(valueText);
      }
    }
  }

  if (Array.isArray(section.fields) && section.fields.length > 0) {
    lines.push(...renderFields({
      source: modelFacingSections,
      fields: section.fields,
      missingPaths,
      arraySeparator
    }));
  }

  if (typeof section.itemPath === "string" && section.itemPath.trim().length > 0) {
    const itemPath = section.itemPath.trim();
    const read = readPath(modelFacingSections, itemPath);
    if (!read.exists) {
      missingPaths.push(itemPath);
    } else if (Array.isArray(read.value)) {
      const renderedItems = read.value
        .map((item) => renderItem({
          item,
          itemFields: Array.isArray(section.itemFields) ? section.itemFields : [],
          itemTemplate: section.itemTemplate || null,
          missingPaths,
          itemPath,
          arraySeparator
        }))
        .filter(Boolean);

      if (renderedItems.length > 0) {
        lines.push(...renderedItems.map((item) => `${itemPrefix}${item}`));
      } else if (typeof section.emptyText === "string" && section.emptyText.trim().length > 0) {
        lines.push(section.emptyText.trim());
      }
    } else {
      missingPaths.push(itemPath);
    }
  }

  if (lines.length === 0 && typeof section.emptyText === "string" && section.emptyText.trim().length > 0) {
    lines.push(section.emptyText.trim());
  }

  return compactObject({
    sectionId: section.sectionId,
    title,
    titleStyle,
    content: lines.join("\n")
  });
}

function renderSectionMessage(section) {
  if (section.titleStyle === "hidden") {
    return section.content;
  }
  if (section.titleStyle === "plain") {
    return `${section.title}\n${section.content}`;
  }
  return `## ${section.title}\n${section.content}`;
}

function renderModelFacingPrompt({ modelFacingSections = {}, modelMessagePolicy = null } = {}) {
  const rendererPolicy = readPolicy(modelMessagePolicy);
  const policyValidation = validateRendererPolicy(rendererPolicy);
  if (!policyValidation.ready) {
    return {
      status: "missing_model_facing_renderer_contract",
      messages: [],
      systemMessage: "",
      userMessage: "",
      renderedSections: [],
      sectionOrder: [],
      diagnostics: {
        rendererPolicySource: rendererPolicy?.source || null,
        rendererMode: rendererPolicy?.rendererMode || null,
        sectionTitleStyle: null,
        renderedSectionCount: 0,
        missingModelFacingPathCount: 0,
        forbiddenFieldLeakCount: 0,
        traceFieldsSeparated: false,
        missingContracts: policyValidation.missingContracts
      }
    };
  }

  const rendererMode = rendererPolicy.rendererMode;
  const sectionTitleStyle = normalizeTitleStyle(rendererPolicy.sectionTitleStyle);
  const sectionSeparator = rendererPolicy.sectionSeparator;
  const arraySeparator = rendererPolicy.arraySeparator;
  const sectionRenderers = Array.isArray(rendererPolicy.sectionRenderers)
    ? rendererPolicy.sectionRenderers
    : [];
  const requiredSections = normalizeStringArray(rendererPolicy.requiredSections);
  const missingPaths = [];
  const renderedSections = sectionRenderers
    .filter((section) => requiredSections.includes(section.sectionId))
    .map((section) => renderSection({
      section,
      modelFacingSections,
      missingPaths,
      sectionTitleStyle,
      arraySeparator
    }))
    .filter((section) => section.title && section.content);
  const renderedSectionIds = renderedSections.map((section) => section.sectionId);
  const missingRequiredSections = requiredSections.filter((sectionId) => !renderedSectionIds.includes(sectionId));
  const userMessage = renderedSections
    .map((section) => renderSectionMessage(section))
    .join(sectionSeparator);
  const systemMessage = normalizeText(rendererPolicy.systemMessage || modelMessagePolicy?.systemMessage, { arraySeparator });
  const systemForbiddenFieldLeaks = countForbiddenLeaks(systemMessage, rendererPolicy.forbiddenModelFacingFields);
  const userForbiddenFieldLeaks = countForbiddenLeaks(userMessage, rendererPolicy.forbiddenModelFacingFields);
  const forbiddenFieldLeaks = Array.from(new Set([
    ...systemForbiddenFieldLeaks,
    ...userForbiddenFieldLeaks
  ]));
  const distinctMissingPaths = Array.from(new Set([
    ...missingPaths,
    ...missingRequiredSections.map((sectionId) => `rendererPolicy.requiredSections.${sectionId}`)
  ]));
  const ready = systemMessage.length > 0
    && userMessage.length > 0
    && distinctMissingPaths.length === 0
    && forbiddenFieldLeaks.length === 0;

  return {
    status: ready ? "ready" : "model_facing_render_failed",
    messages: ready
      ? [
          {
            role: "system",
            content: systemMessage
          },
          {
            role: "user",
            content: userMessage
          }
        ]
      : [],
    systemMessage: ready ? systemMessage : "",
    userMessage: ready ? userMessage : "",
    renderedSections: cloneJson(renderedSections),
    sectionOrder: requiredSections,
    diagnostics: {
      rendererPolicySource: rendererPolicy.source || null,
      rendererMode,
      sectionTitleStyle,
      renderedSectionCount: renderedSections.length,
      missingModelFacingPathCount: distinctMissingPaths.length,
      forbiddenFieldLeakCount: forbiddenFieldLeaks.length,
      traceFieldsSeparated: forbiddenFieldLeaks.length === 0,
      missingModelFacingPaths: distinctMissingPaths,
      forbiddenFieldLeaks,
      traceFieldPolicy: isPlainObject(rendererPolicy.traceFieldPolicy)
        ? cloneJson(rendererPolicy.traceFieldPolicy)
        : null
    }
  };
}

module.exports = {
  readPolicy,
  validateRendererPolicy,
  renderModelFacingPrompt
};
