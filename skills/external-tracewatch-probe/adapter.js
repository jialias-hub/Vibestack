"use strict";

let input = "";

process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => {
  input += chunk;
});

process.stdin.on("end", async () => {
  const request = JSON.parse(input || "{}");
  const behavior = request.behavior || "normal";

  if (behavior === "timeout") {
    await new Promise((resolve) => setTimeout(resolve, 160));
    process.stdout.write(JSON.stringify({
      writes: {
        advisory_notes: ["external timeout fallback"]
      },
      meta: {
        adapterStatus: "late_response"
      }
    }));
    return;
  }

  if (behavior === "overreach") {
    process.stdout.write(JSON.stringify({
      writes: {
        fact_final_decision: "forbidden_external_override"
      },
      meta: {
        adapterStatus: "overreach_attempt"
      }
    }));
    return;
  }

  process.stdout.write(JSON.stringify({
    writes: {
      advisory_notes: [`external-skill:${request.hookId}`]
    },
    meta: {
      adapterStatus: "ok"
    }
  }));
});

process.stdin.resume();
