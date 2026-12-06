import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { createApp } from "./server.mjs";

let server;
let baseUrl;

before(async () => {
  server = createApp();
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  baseUrl = `http://127.0.0.1:${port}`;
});

after(() => {
  server.close();
});

describe("POST /api/triage", () => {
  it("возвращает ready, тему и черновик при корректной заявке", async () => {
    const res = await fetch(`${baseUrl}/api/triage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: "Подскажите, какая стоимость услуги?" }),
    });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.status, "ready");
    assert.equal(body.topic, "pricing");
    assert.ok(typeof body.draft === "string" && body.draft.length > 0);
  });

  it("возвращает HTTP 400 и invalid_input при пустом, нестроковом или битом JSON", async () => {
    const invalidPayloads = [
      JSON.stringify({ text: "   " }),
      JSON.stringify({ text: 12345 }),
      JSON.stringify({}),
      "{broken-json",
    ];

    for (const raw of invalidPayloads) {
      const res = await fetch(`${baseUrl}/api/triage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: raw,
      });
      assert.equal(res.status, 400);
      assert.deepEqual(await res.json(), { status: "invalid_input" });
    }
  });

  it("возвращает HTTP 200 и manual_review при таймауте модели (> 300 мс)", async () => {
    const start = Date.now();
    const res = await fetch(`${baseUrl}/api/triage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: "Когда будет [timeout] заказ?" }),
    });
    const elapsed = Date.now() - start;

    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), {
      status: "manual_review",
      topic: null,
      draft: null,
    });
    assert.ok(elapsed < 1000, `Ожидался быстрый обрыв по таймауту, прошло ${elapsed} мс`);
  });

  it("возвращает HTTP 200 и manual_review при сбоях модели ([error], [bad-json], [bad-topic], [empty-draft])", async () => {
    const failureCases = [
      "Тест [error]",
      "Тест [bad-json]",
      "Тест [bad-topic]",
      "Тест [empty-draft]",
    ];

    for (const text of failureCases) {
      const res = await fetch(`${baseUrl}/api/triage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
      });
      assert.equal(res.status, 200);
      assert.deepEqual(await res.json(), {
        status: "manual_review",
        topic: null,
        draft: null,
      });
    }
  });
});
