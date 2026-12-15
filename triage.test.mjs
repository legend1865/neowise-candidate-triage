import { test, after } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";

process.env.PORT = "0";
const { server } = await import("./server.mjs");
if (!server.listening) await once(server, "listening");
after(() => server.close());
const url = `http://127.0.0.1:${server.address().port}/api/triage`;

async function post(body, status = 200) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
  });
  assert.equal(response.status, status);
  return response.json();
}

test("Невалидный ввод", async () => {
  for (const body of ["{", "null", "{}", '{"text":42}', '{"text":""}', '{"text":"  "}']) {
    assert.deepEqual(await post(body, 400), { status: "invalid_input" });
  }
});

for (const [text, topic] of [["Доставка", "delivery"], ["Цена", "pricing"], ["Вопрос", "other"]]) {
  test(topic, async () => {
    const result = await post(JSON.stringify({ text }));
    assert.equal(result.status, "ready");
    assert.equal(result.topic, topic);
    assert.ok(result.draft.trim());
  });
}

for (const text of ["[error]", "[bad-json]", "[bad-topic]", "[empty-draft]", "[timeout]"]) {
  test(text, async () => {
    const start = performance.now();
    const result = await post(JSON.stringify({ text }));
    assert.deepEqual(result, { status: "manual_review", topic: null, draft: null });
    if (text === "[timeout]") {
      // Допуск на HTTP и планировщик. Без отмены имитатор ждёт 1200 мс.
      assert.ok(performance.now() - start < 900);
    }
  });
}
