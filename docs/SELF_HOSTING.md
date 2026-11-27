# Self-hosting

TestOS is a static site: `pnpm build` writes everything to `dist/`. Any host works **if it sends the right
headers**. Without cross-origin isolation (COOP + COEP) the browser withholds `SharedArrayBuffer` and the
emulators can't run.

## Build

```bash
pnpm install --frozen-lockfile
pnpm build         # dist/, including dist/_headers (Mac and NeXT only, like the public site)
# With PCs: make images (FreeDOS + KolibriOS into public/free-images/), then VITE_PCS=1 pnpm build.
# Docker: docker build --build-arg VITE_PCS=1 -t testos .
```

The headers come from one file, [`security-headers.ts`](../security-headers.ts). The build turns it into
`dist/_headers`, and the options below all start from that, so every host sends the same headers as
production.

## Option A: Docker (nginx)

```bash
docker build -t testos .
docker run --rm -p 8080:8080 testos    # http://localhost:8080
```

The image builds the site, downloads the free systems, and generates its nginx config from `dist/_headers`
with [`scripts/headers-to-nginx.mjs`](../scripts/headers-to-nginx.mjs). It runs as a non-root user on port 8080.
Put it behind your usual TLS proxy.

## Option B: Cloudflare Pages or Netlify

Both read `dist/_headers` as it is.

- Build command: `pnpm install --frozen-lockfile && make images && pnpm build`
- Output directory: `dist`

## Option C: your own nginx

```bash
node scripts/headers-to-nginx.mjs dist/_headers > /etc/nginx/conf.d/testos.conf
```

Edit `listen` and `root` to match your server, copy `dist/` there, and reload nginx. Every `location` repeats
the full header set on purpose: nginx drops server-level `add_header` lines inside a location that has its own.

## Option D: anything else (Caddy, Apache, S3 + CDN, …)

Send the headers under `/*` in `dist/_headers` on **every** response, and the `Cache-Control` rule listed for
each path. The ones that matter most:

```
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Embedder-Policy: require-corp
Cross-Origin-Resource-Policy: same-origin
Content-Security-Policy: (copy it from dist/_headers)
```

Serve `.wasm` as `application/wasm`, and compress it (about 2 MB → under 400 KB with gzip).

## Check it works

1. Open the site, then the browser console, and run `crossOriginIsolated`. It must print `true`.
2. Pick Mac OS 8.1 and press Power on: it should boot through Infinite Mac. On a build with PCs, FreeDOS should
   reach `A:\>` in a couple of seconds.
3. Optional: run the browser tests against your server.

   ```bash
   BASE_URL=https://your-host pnpm exec playwright test tests/smoke --project=chromium
   ```

   A handful of tests need a test build (`VITE_TEST_HOOKS=1 pnpm build`) or local files, and fail against a
   production build: the crash-recovery ones in `foundations.spec.ts`, the frozen-guest and
   Infinite-Mac-down ones in `robustness.spec.ts`, and the ISO test in `disks.spec.ts` (which reads `public/free-images/kolibri.img`).
   Everything else should pass.

## Notes

- **Macs and NeXT** load from infinitemac.org in a frame, so your visitors need to reach that site. The CSP
  allows it and nothing else.
- **HTTPS is required** off `localhost`: browsers only give cross-origin isolation, service workers and
  OPFS to secure origins.
- **Nothing is uploaded.** Visitors' disk images and saved machines stay in their own browser storage; your
  server only serves static files.
