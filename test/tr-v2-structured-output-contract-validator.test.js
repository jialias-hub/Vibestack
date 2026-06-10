"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const { validateStructuredOutputContract } = require("../modules/tr-v2/structured-output-contract-validator");

function makeStructuredOutputContract(responseSchema) {
  return {
    source: "pack_policy",
    schemaVersion: "tad_os_structured_output_contract_v1",
    policyId: "generic.structured_output",
    sourceSetId: "generic.source_set.v1",
    outputMode: "structured_json",
    responseFormat: "json_schema",
    responseSchema
  };
}

test("structured output contract enforces common string、数组和对象约束", () => {
  const contract = makeStructuredOutputContract({
    type: "object",
    required: ["title", "tags", "mode"],
    additionalProperties: false,
    properties: {
      title: {
        type: "string",
        minLength: 5,
        maxLength: 10,
        pattern: "^安全"
      },
      tags: {
        type: "array",
        minItems: 2,
        maxItems: 2,
        items: {
          type: "string",
          const: "tag"
        }
      },
      mode: {
        const: "final"
      }
    }
  });

  const result = validateStructuredOutputContract({
    value: {
      title: "安",
      tags: ["bad"],
      mode: "draft",
      extra: true
    },
    structuredOutputContract: contract
  });

  assert.equal(result.valid, false);
  assert.ok(result.missingContracts.includes("responseSchema.properties.title.minLength"));
  assert.ok(result.missingContracts.includes("responseSchema.properties.title.pattern"));
  assert.ok(result.missingContracts.includes("responseSchema.properties.tags.minItems"));
  assert.ok(result.missingContracts.includes("responseSchema.properties.tags.items.0.const"));
  assert.ok(result.missingContracts.includes("responseSchema.properties.mode.const"));
  assert.ok(result.missingContracts.includes("responseSchema.additionalProperties.extra"));
});

test("structured output contract 支持 oneOf、anyOf 和 allOf", () => {
  const contract = makeStructuredOutputContract({
    type: "object",
    required: ["kind", "phase", "label"],
    properties: {
      kind: {
        oneOf: [
          { const: "alpha" },
          { const: "beta" }
        ]
      },
      phase: {
        anyOf: [
          { const: "one" },
          { const: "two" }
        ]
      },
      label: {
        allOf: [
          { type: "string" },
          { minLength: 4 }
        ]
      }
    }
  });

  const result = validateStructuredOutputContract({
    value: {
      kind: "gamma",
      phase: "three",
      label: "abc"
    },
    structuredOutputContract: contract
  });

  assert.equal(result.valid, false);
  assert.ok(result.missingContracts.includes("responseSchema.properties.kind.oneOf"));
  assert.ok(result.missingContracts.includes("responseSchema.properties.phase.anyOf"));
  assert.ok(result.missingContracts.includes("responseSchema.properties.label.allOf"));
  assert.ok(result.missingContracts.includes("responseSchema.properties.label.minLength"));
});

test("structured output contract 以深度相等判断 uniqueItems，能识别属性顺序不同的重复对象", () => {
  const contract = makeStructuredOutputContract({
    type: "object",
    required: ["items"],
    properties: {
      items: {
        type: "array",
        uniqueItems: true
      }
    }
  });

  const result = validateStructuredOutputContract({
    value: {
      items: [
        {
          name: "a",
          meta: {
            x: 1,
            y: 2
          }
        },
        {
          meta: {
            y: 2,
            x: 1
          },
          name: "a"
        }
      ]
    },
    structuredOutputContract: contract
  });

  assert.equal(result.valid, false);
  assert.ok(result.missingContracts.includes("responseSchema.properties.items.uniqueItems"));
});

test("structured output contract 的 contains、minContains 和 maxContains 能约束数组必须命中匹配项", () => {
  const contract = makeStructuredOutputContract({
    type: "object",
    required: ["items"],
    properties: {
      items: {
        type: "array",
        contains: {
          type: "object",
          required: ["kind"],
          properties: {
            kind: {
              const: "match"
            }
          }
        },
        minContains: 1,
        maxContains: 2
      }
    }
  });

  const noMatch = validateStructuredOutputContract({
    value: {
      items: [
        {
          kind: "other"
        },
        {
          kind: "else"
        }
      ]
    },
    structuredOutputContract: contract
  });

  assert.equal(noMatch.valid, false);
  assert.ok(noMatch.missingContracts.includes("responseSchema.properties.items.contains"));
  assert.ok(noMatch.missingContracts.includes("responseSchema.properties.items.minContains"));

  const exactMatch = validateStructuredOutputContract({
    value: {
      items: [
        {
          kind: "match"
        },
        {
          kind: "other"
        }
      ]
    },
    structuredOutputContract: contract
  });

  assert.equal(exactMatch.valid, true);

  const tooManyMatches = validateStructuredOutputContract({
    value: {
      items: [
        {
          kind: "match"
        },
        {
          kind: "match"
        },
        {
          kind: "match"
        }
      ]
    },
    structuredOutputContract: contract
  });

  assert.equal(tooManyMatches.valid, false);
  assert.ok(tooManyMatches.missingContracts.includes("responseSchema.properties.items.maxContains"));
});

test("structured output contract 拒绝空 responseSchema", () => {
  const result = validateStructuredOutputContract({
    value: {
      title: "anything"
    },
    structuredOutputContract: makeStructuredOutputContract({})
  });

  assert.equal(result.valid, false);
  assert.ok(result.missingContracts.includes("structuredOutputContract"));
});
