/**
 * Compile v86's WebAssembly once per visit (roadmap 9.2). Measured before this change: the 2 MB module was
 * downloaded and compiled again on every boot. Now the first boot (or a prefetch) compiles it while it
 * downloads (streaming compilation) and every later boot instantiates the cached Module in milliseconds.
 */

let compiled: Promise<WebAssembly.Module> | undefined;

/** The compiled module, starting the download if needed. Safe to call repeatedly. */
export function v86Module(url: string, fetchImpl: typeof fetch = fetch): Promise<WebAssembly.Module> {
  compiled ??= compile(url, fetchImpl).catch((err: unknown) => {
    compiled = undefined; // let a later boot retry after a network failure
    throw err;
  });
  return compiled;
}

async function compile(url: string, fetchImpl: typeof fetch): Promise<WebAssembly.Module> {
  const response = await fetchImpl(url);
  if (!response.ok) throw new Error(`Could not download the PC emulator (${response.status})`);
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

/** v86's `wasm_fn` option: instantiate from the cached module instead of fetching the file again. */
export function v86WasmFn(url: string): (imports: WebAssembly.Imports) => Promise<WebAssembly.Exports> {
  return async (imports) => {
    const instance = await WebAssembly.instantiate(await v86Module(url), imports);
    return instance.exports;
  };
}

/** Tests only: forget the cached module. */
export function resetV86ModuleCache() {
  compiled = undefined;
}
