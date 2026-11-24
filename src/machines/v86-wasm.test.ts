import { beforeEach, describe, expect, it } from "vitest";
import { instantiateFrom, resetV86ModuleCache, v86Module } from "./v86-wasm";

// The smallest valid module exporting one function, `answer`, that returns 42.
const MODULE = new Uint8Array([
  0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 127, 3, 2, 1, 0, 7, 10, 1, 6, 97, 110, 115, 119, 101, 114,
  0, 0, 10, 6, 1, 4, 0, 65, 42, 11,
]);

function countingFetch(
  body: Uint8Array<ArrayBuffer> = MODULE,
  contentType = "application/wasm",
  status = 200,
) {
  let calls = 0;
  const fetchImpl = (async () => {
    calls++;
    return new Response(body, { status, headers: { "content-type": contentType } });
  }) as unknown as typeof fetch;
  return { fetchImpl, calls: () => calls };
}

beforeEach(() => resetV86ModuleCache());

describe("v86Module", () => {
  it("downloads and compiles once, however many boots ask", async () => {
    const { fetchImpl, calls } = countingFetch();
    const [a, b] = await Promise.all([v86Module("/v86.wasm", fetchImpl), v86Module("/v86.wasm", fetchImpl)]);
    await v86Module("/v86.wasm", fetchImpl);
    expect(a).toBe(b);
    expect(calls()).toBe(1);
  });

  it("works when the server doesn't send application/wasm", async () => {
    const { fetchImpl } = countingFetch(MODULE, "application/octet-stream");
    expect(await v86Module("/v86.wasm", fetchImpl)).toBeInstanceOf(WebAssembly.Module);
  });

  it("lets a later boot retry after a failed download", async () => {
    const bad = countingFetch(MODULE, "application/wasm", 503);
    await expect(v86Module("/v86.wasm", bad.fetchImpl, [0, 0])).rejects.toThrow(/503/);
    const good = countingFetch();
    expect(await v86Module("/v86.wasm", good.fetchImpl)).toBeInstanceOf(WebAssembly.Module);
  });
});

describe("instantiateFrom", () => {
  it("instantiates the compiled module and returns its exports", async () => {
    const { fetchImpl } = countingFetch();
    const exports = await instantiateFrom(await v86Module("/v86.wasm", fetchImpl))({});
    expect((exports.answer as () => number)()).toBe(42);
  });
});

describe("retries", () => {
  it("retries server errors and network failures, then succeeds", async () => {
    let calls = 0;
    const flaky = (async () => {
      calls++;
      if (calls === 1) throw new TypeError("network down");
      if (calls === 2) return new Response("busy", { status: 503 });
      return new Response(MODULE, { headers: { "content-type": "application/wasm" } });
    }) as unknown as typeof fetch;
    expect(await v86Module("/v86.wasm", flaky, [0, 0])).toBeInstanceOf(WebAssembly.Module);
    expect(calls).toBe(3);
  });

  it("gives up with a clear message after the last retry", async () => {
    const down = countingFetch(MODULE, "application/wasm", 503);
    await expect(v86Module("/v86.wasm", down.fetchImpl, [0, 0])).rejects.toThrow(
      /Could not download the PC emulator \(503\)/,
    );
    expect(down.calls()).toBe(3);
  });

  it("doesn't retry a missing file", async () => {
    const missing = countingFetch(MODULE, "text/html", 404);
    await expect(v86Module("/v86.wasm", missing.fetchImpl, [0, 0])).rejects.toThrow(/404/);
    expect(missing.calls()).toBe(1);
  });
});

describe("final network failure", () => {
  it("reports a clear message, not the browser's raw error", async () => {
    const offline = (async () => {
      throw new TypeError("Failed to fetch");
    }) as unknown as typeof fetch;
    await expect(v86Module("/v86.wasm", offline, [0, 0])).rejects.toThrow(
      "Could not download the PC emulator (network error)",
    );
  });
});
