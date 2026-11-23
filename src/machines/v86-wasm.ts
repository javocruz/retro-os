/**
 * Compile v86's WebAssembly once per visit (roadmap 9.2). Measured before this change: the 2 MB module was
 * downloaded and compiled again on every boot. Now the first boot (or a prefetch) compiles it while it
 * downloads (streaming compilation) and every later boot instantiates the cached Module in milliseconds.
 */

let compiled: Promise<WebAssembly.Module> | undefined;

/** The compiled module, starting the download if needed. Safe to call repeatedly. */
export function v86Module(
  url: string,
  fetchImpl: typeof fetch = fetch,
  delays: number[] = RETRY_DELAYS_MS,
): Promise<WebAssembly.Module> {
  compiled ??= compile(url, fetchImpl, delays).catch((err: unknown) => {
    compiled = undefined; // let a later boot retry after a network failure
    throw err;
  });
  return compiled;
}

/** Delays between attempts, like v86's own loader: network errors and 5xx are retried, 4xx are not. */
export const RETRY_DELAYS_MS = [500, 1500];

async function compile(
  url: string,
  fetchImpl: typeof fetch,
  delays = RETRY_DELAYS_MS,
): Promise<WebAssembly.Module> {
  let response: Response | undefined;
  for (let attempt = 0; ; attempt++) {
    try {
      response = await fetchImpl(url);
      if (response.ok || response.status < 500) break;
    } catch {
      // Network failure: retry; after the last attempt, fall through to the clear message below.
      response = undefined;
      if (attempt >= delays.length) break;
    }
    if (attempt >= delays.length) break;
    await new Promise((r) => setTimeout(r, delays[attempt]));
  }
  if (!response?.ok)
    throw new Error(`Could not download the PC emulator (${response?.status ?? "network error"})`);
  // Streaming compilation needs the server to say application/wasm; fall back to compiling the whole buffer.
  if (
    typeof WebAssembly.compileStreaming === "function" &&
    response.headers.get("content-type")?.includes("wasm")
  ) {
    try {
      return await WebAssembly.compileStreaming(response.clone());
    } catch {
      // fall through
    }
  }
  return WebAssembly.compile(await response.arrayBuffer());
}

/**
 * v86's `wasm_fn` option, built from a module that is already compiled. The boot awaits the module first, so a
 * failed download rejects the boot with a message; v86 itself calls wasm_fn without handling errors.
 */
export function instantiateFrom(
  module: WebAssembly.Module,
): (imports: WebAssembly.Imports) => Promise<WebAssembly.Exports> {
  return async (imports) => (await WebAssembly.instantiate(module, imports)).exports;
}

/** Tests only: forget the cached module. */
export function resetV86ModuleCache() {
  compiled = undefined;
}
