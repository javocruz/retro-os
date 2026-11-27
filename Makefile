# Commands agents (and you) run. AGENTS.md points here.
# Auto-detects Python (pyproject.toml) and JS/TS (package.json); edit freely.
.PHONY: dev test check fmt lint typecheck smoke soak screenshots eval verify-clean images budgets visual visual-update
.DEFAULT_GOAL := dev

# Freely licensed test systems (GPL) served from public/free-images/ (gitignored). Downloaded from v86's
# image host and checked against a pinned SHA-256. Never add Apple or Microsoft images here.
FREE_IMAGES := freedos722.img=8ecc7604d4c17c16e136d219a92e64747196d9ae044690e90be9ca0468b1ff12 \
               kolibri.img=f3ec74d5b70e5b7a8b0d053a1ada738a75159366b50af8a427845f87e0a91be5
images:
	@mkdir -p public/free-images
	@for pair in $(FREE_IMAGES); do \
	  f=$${pair%%=*}; sum=$${pair#*=}; dest=public/free-images/$$f; \
	  [ -f $$dest ] || curl -sfL --compressed -o $$dest https://i.copy.sh/$$f || { echo "FAIL: download $$f"; exit 1; }; \
	  echo "$$sum  $$dest" | shasum -a 256 -c --quiet - || { mv $$dest $$dest.bad; echo "FAIL: checksum $$f (moved to $$dest.bad)"; exit 1; }; \
	  echo "ok    $$f"; \
	done

HAS_PY := $(wildcard pyproject.toml)
HAS_JS := $(wildcard package.json)
# JS checks need dependencies. Without node_modules they FAIL, unless ALLOW_SKIP=1 (the Stop hook
# sets it so a fresh skeleton warns instead of blocking every session). Never a silent green.
define js_or_skip
	@if [ -d node_modules ]; then $(1); \
	elif [ "$(ALLOW_SKIP)" = 1 ]; then echo "SKIPPED '$(1)': run pnpm install first" >&2; \
	else echo "FAIL: node_modules missing, run pnpm install (or ALLOW_SKIP=1)" >&2; exit 1; fi
endef

dev:
ifneq ($(HAS_JS),)
	pnpm dev
else ifneq ($(HAS_PY),)
	@echo "Set the Python dev command in the Makefile (e.g. uv run fastapi dev)"; exit 1
else
	@echo "No dev command yet: edit the dev target in the Makefile"; exit 1
endif

# Formats only if a formatter is configured (a `format` script, or ruff for Python).
fmt:
ifneq ($(HAS_PY),)
	-uv run --quiet ruff format . 2>/dev/null
endif
ifneq ($(HAS_JS),)
	-pnpm -s run --if-present format
endif

lint:
ifneq ($(HAS_PY),)
	@if uv run --quiet ruff --version >/dev/null 2>&1; then uv run --quiet ruff check .; fi
endif
ifneq ($(HAS_JS),)
	$(call js_or_skip,pnpm -s run --if-present lint)
endif

typecheck:
ifneq ($(HAS_JS),)
	$(call js_or_skip,if [ -f tsconfig.json ] && grep -q '"references"' tsconfig.json; then pnpm -s exec tsc -b; elif [ -f tsconfig.json ]; then pnpm -s exec tsc --noEmit; fi)
endif

test:
ifneq ($(HAS_PY),)
	@if [ -d tests ]; then uv run --quiet pytest -q; fi
endif
ifneq ($(HAS_JS),)
	$(call js_or_skip,pnpm -s run --if-present test)
endif

check: lint typecheck test
	@if [ -n "$(HAS_JS)" ] && [ ! -d node_modules ]; then echo "check passed WITH SKIPS (JS checks did not run)"; else echo "check passed"; fi

# Demo-flow smoke test; needs `make dev` running. Not part of check (the Stop hook runs check).
# SMOKE_SERVE: optional command that builds + serves first (e.g. static apps: "pnpm build && pnpm preview &").
smoke:
	@if [ -n "$(SMOKE_SERVE)" ]; then sh -c '$(SMOKE_SERVE)'; sleep 3; fi
	@if [ -f tests/smoke/demo.sh ]; then bash tests/smoke/demo.sh; fi
	@if ls tests/smoke/*.spec.* >/dev/null 2>&1; then pnpm exec playwright test tests/smoke; fi

# Screenshots at 390px and 1440px into docs/screenshots/ (web projects: scaffold.sh --web).
screenshots:
	@if [ -d tests/screenshots ]; then pnpm exec playwright test tests/screenshots; else echo "no tests/screenshots (scaffold with --web)"; fi

# AI/eval tracks: prints a score on fixed cases (evals/). Fails if fewer than EVAL_MIN cases exist.
EVAL_MIN ?= 10
eval:
	@n=$$(ls evals/cases/*.json 2>/dev/null | wc -l | tr -d ' '); \
	if [ "$$n" -lt "$(EVAL_MIN)" ]; then echo "FAIL: $$n eval cases in evals/cases/, need $(EVAL_MIN)"; exit 1; fi; \
	if [ -f evals/run.py ]; then python3 evals/run.py; \
	elif [ -f evals/run.ts ]; then pnpm exec tsx evals/run.ts; else echo "add evals/run.py or evals/run.ts"; exit 1; fi

# Proves a fresh clone works: clone HEAD into a temp dir, install from the lockfile, check + build.
verify-clean:
	@d=$$(mktemp -d) && git clone -q . "$$d/app" && cd "$$d/app" && \
	if [ -f package.json ]; then pnpm install --frozen-lockfile --silent && $(MAKE) -s check && pnpm -s run --if-present build; \
	else $(MAKE) -s check; fi && echo "verify-clean passed (temp copy in $$d)"

# Size budgets for the production build (scripts/check-budgets.mjs). Builds first.
# Roadmap 11.3: 100 Mac (faked embed) and 100 PC switches must leave nothing behind. Chromium, ~2 min.
soak: images
	SOAK=1 pnpm exec playwright test tests/smoke/soak.spec.ts --project=chromium

budgets:
	pnpm -s build >/dev/null
	pnpm -s exec node scripts/check-budgets.mjs
	VITE_PCS=1 pnpm -s build >/dev/null
	VITE_PCS=1 pnpm -s exec node scripts/check-budgets.mjs

# Visual regression (tests/visual): runs in the same Playwright image as CI (same digest in ci.yml), as amd64 like
# the CI runners, so fonts and rasterising match pixel for pixel; emulated on Apple silicon, so it is slower.
# Linux node_modules live in a Docker volume, so the macOS ones are untouched. `visual-update` rewrites baselines.
# v1.59.1-noble, the linux/amd64 image by its own digest (Docker Desktop can't pull a foreign-arch tag@digest).
PLAYWRIGHT_IMAGE := mcr.microsoft.com/playwright@sha256:eac9b0a5312cdab40ee8c2429df5bf19bffdccf8f3bf3c42268e173f97541645
VISUAL_RUN = docker run --rm --platform linux/amd64 --ipc=host -e CI=1 -e COREPACK_ENABLE_DOWNLOAD_PROMPT=0 \
	-v "$(CURDIR)":/work -v retroos-visual-node-modules-amd64:/work/node_modules -w /work $(PLAYWRIGHT_IMAGE) \
	bash -c "corepack enable && pnpm install --frozen-lockfile --silent --store-dir /work/node_modules/.pnpm-store && pnpm exec playwright test tests/visual $(1)"
visual: images
	$(call VISUAL_RUN)
visual-update: images
	$(call VISUAL_RUN,--update-snapshots)
