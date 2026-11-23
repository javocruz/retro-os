# Retro OS

Pick an era on a 1984 → 2009 timeline and the real operating system from that era boots in your browser:
classic Mac OS and NeXTSTEP through [Infinite Mac](https://infinitemac.org)'s embed, PCs through
[v86](https://github.com/copy/v86). Nothing is redrawn or imitated.

## Run it

```bash
pnpm install        # Node 22 is fetched automatically (see .npmrc)
make images         # free test systems: FreeDOS and KolibriOS
make dev            # http://localhost:5173
```

Pick FreeDOS or Mac OS 8.1 and press **Power on**. Windows needs your own disk image (see the panel's
"Where do I get one?").

## Check it

```bash
make check          # lint, typecheck, unit tests
make smoke          # builds, serves and runs the browser tests (boots FreeDOS)
```

## Deploy (not done yet)

It's a static site. On Cloudflare Pages (the handbook's choice):

- Build command: `pnpm install --frozen-lockfile && make images && pnpm build`
- Output directory: `dist`
- `public/_headers` sets the cross-origin isolation headers every page needs (COOP/COEP); Pages applies it.

Before going public, see the checklist in [docs/LEGAL.md](docs/LEGAL.md) (takedown contact, a note to Infinite
Mac's maintainer).

## Read more

- [HANDBOOK.md](HANDBOOK.md): the full brief
- [docs/RESEARCH.md](docs/RESEARCH.md): how each system runs, timings, decisions to make
- [docs/LEGAL.md](docs/LEGAL.md): what we host and what we never host
- [docs/THIRD_PARTY.md](docs/THIRD_PARTY.md): licences
