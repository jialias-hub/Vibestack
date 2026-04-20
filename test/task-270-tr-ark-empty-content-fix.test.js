const test = require("node:test");
const assert = require("node:assert/strict");

const { AssistantLlmClient } = require("../modules/pma/assistant-llm-client");

function createJsonResponse(data) {
  return {
    ok: true,
    status: 200,
    async json() {
      return data;
    }
  };
}

test("task_270: Ark Responses 嵌套 text.value 也能提取到 first_draft JSON 正文", async () => {
  const client = new AssistantLlmClient(
    {
      provider: "ark-responses",
      apiUrl: "https://example.test/api/v3/responses",
      model: "doubao-test"
    },
    async () => createJsonResponse({
      id: "resp_001",
      output: [
        {
          type: "message",
          content: [
            {
              type: "output_text",
              text: {
                value: "{\"title\":\"安全提醒\",\"body\":\"请家长放学接送时多看一眼天气变化。\",\"sections\":[]}"
              }
            }
          ]
        }
      ]
    })
  );

  const result = await client.invokeJsonDetailed({
    messages: [{ role: "user", content: "生成首稿" }],
    config: { nodeId: "tr.first_draft" }
  });

  assert.equal(result.routeMeta.httpStatus, 200);
  assert.equal(result.routeMeta.failureClass, null);
  assert.equal(result.routeMeta.hasParsedContent, true);
  assert.deepEqual(result.routeMeta.extractedTextSources, ["output_content"]);
  assert.equal(result.modelOutput.body, "请家长放学接送时多看一眼天气变化。");
});

test("task_270: repair 节点遇到非 JSON 正文时应保留文本而不是判空", async () => {
  const client = new AssistantLlmClient(
    {
      apiUrl: "https://example.test/chat/completions",
      model: "test-model"
    },
    async () => createJsonResponse({
      choices: [
        {
          message: {
            content: [
              {
                type: "text",
                text: {
                  value: "请家长提醒孩子路上不追跑，回家后一起检查书包和雨具。"
                }
              }
            ]
          }
        }
      ]
    })
  );

  const result = await client.invokeJsonDetailed({
    messages: [{ role: "user", content: "修补正文" }],
    config: { nodeId: "tr.repair" }
  });

  assert.equal(result.routeMeta.httpStatus, 200);
  assert.equal(result.routeMeta.failureClass, null);
  assert.equal(result.routeMeta.hasParsedContent, false);
  assert.equal(result.routeMeta.coercedDraftOutput, true);
  assert.equal(result.modelOutput.body, "请家长提醒孩子路上不追跑，回家后一起检查书包和雨具。");
});

test("task_270: 非草稿节点遇到非 JSON 文本时仍应标记 invalid_json", async () => {
  const client = new AssistantLlmClient(
    {
      provider: "ark-responses",
      apiUrl: "https://example.test/api/v3/responses",
      model: "doubao-test"
    },
    async () => createJsonResponse({
      output_text: "这是一段普通文本，不是 JSON。"
    })
  );

  const result = await client.invokeJsonDetailed({
    messages: [{ role: "user", content: "做结构化评审" }],
    config: { nodeId: "tracewatch.eval" }
  });

  assert.equal(result.modelOutput, null);
  assert.equal(result.routeMeta.failureClass, "invalid_json");
  assert.equal(result.routeMeta.contentLength > 0, true);
});

test("task_270: response.json 解析异常应分类为 response_parse_error，不应误判 empty_content", async () => {
  const client = new AssistantLlmClient(
    {
      provider: "ark-responses",
      apiUrl: "https://example.test/api/v3/responses",
      model: "doubao-test"
    },
    async () => ({
      ok: true,
      status: 200,
      async json() {
        throw new SyntaxError("Unexpected token < in JSON");
      }
    })
  );

  const result = await client.invokeJsonDetailed({
    messages: [{ role: "user", content: "生成首稿" }],
    config: { nodeId: "tr.first_draft" }
  });

  assert.equal(result.modelOutput, null);
  assert.equal(result.routeMeta.failureClass, "response_parse_error");
});
