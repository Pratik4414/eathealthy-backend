import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { createApp } from "../server.js";

function createMockHttpClient(handler) {
  return { get: handler };
}

describe("eathealthy-backend API", () => {
  let server;
  let baseUrl;

  async function start(options) {
    const app = createApp(options);
    await new Promise((resolve) => {
      server = app.listen(0, () => resolve());
    });
    const addr = server.address();
    baseUrl = `http://127.0.0.1:${addr.port}`;
  }

  afterEach(async () => {
    if (server) {
      await new Promise((resolve, reject) =>
        server.close((err) => (err ? reject(err) : resolve()))
      );
      server = undefined;
    }
  });

  it("GET /health returns status ok", async () => {
    await start();
    const res = await fetch(`${baseUrl}/health`);
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { status: "ok" });
  });

  it("POST /get-nutrition validates missing or non-string foodName", async () => {
    await start();
    const res1 = await fetch(`${baseUrl}/get-nutrition`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    assert.equal(res1.status, 400);

    const res2 = await fetch(`${baseUrl}/get-nutrition`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ foodName: 123 }),
    });
    assert.equal(res2.status, 400);
  });

  it("POST /get-nutrition validates invalid quantity", async () => {
    await start();
    const res = await fetch(`${baseUrl}/get-nutrition`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ foodName: "vada pav", quantity: -2 }),
    });
    assert.equal(res.status, 400);
  });

  it("POST /get-nutrition returns OpenFoodFacts data when available", async () => {
    const mockClient = createMockHttpClient(async () => ({
      data: {
        products: [
          {
            product_name: "Rolled Oats",
            nutriments: {
              "energy-kcal_100g": 380,
              "proteins_100g": 13,
              "carbohydrates_100g": 67,
              "fat_100g": 7,
            },
          },
        ],
      },
    }));
    await start({ httpClient: mockClient });

    const res = await fetch(`${baseUrl}/get-nutrition`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ foodName: "oats", quantity: 2 }),
    });
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), {
      source: "OpenFoodFacts",
      name: "Rolled Oats",
      calories: 760,
      protein: 26,
      carbs: 134,
      fats: 14,
    });
  });

  it("POST /get-nutrition falls back to local Indian food database", async () => {
    const mockClient = createMockHttpClient(async () => {
      throw new Error("timeout");
    });
    await start({ httpClient: mockClient });

    const res = await fetch(`${baseUrl}/get-nutrition`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ foodName: "Vada Pav", quantity: 2 }),
    });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.source, "Local Indian Database");
    assert.equal(body.name, "vada pav");
    assert.equal(body.calories, 580);
  });

  it("POST /get-nutrition returns 404 when neither source has a match", async () => {
    const mockClient = createMockHttpClient(async () => ({ data: { products: [] } }));
    await start({ httpClient: mockClient });

    const res = await fetch(`${baseUrl}/get-nutrition`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ foodName: "unknown-food-xyz" }),
    });
    assert.equal(res.status, 404);
  });
});
