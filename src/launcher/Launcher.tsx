import { useCallback, useEffect, useRef, useState } from "react";
import { SYSTEMS_BY_ID } from "../systems";
import { ImageStore } from "../storage/image-store";
import { opfsUsable, requestPersistence } from "../storage/opfs";
import { formatBytes, freeBytes, getEstimate, netBytes, shortfall } from "../storage/quota";
import { StateStore, stateFingerprint, type SavedState } from "../storage/state-store";
import { capabilityRows, detectCapabilities, verdict } from "../platform/capabilities";
import { AboutContent, Dialog, LegalContent } from "./Dialogs";
import { ErrorBoundary } from "./ErrorBoundary";
import { playCrt, setSoundEnabled, soundEnabled } from "./sound";
import { LINGER_MS, prefetchFor } from "./prefetch";
import { Stage } from "./Stage";
import { StorageContent } from "./StorageContent";
import { SystemPanel, type ByoState, type PickedImage } from "./SystemPanel";
import logo from "./logo.svg";
import { Timeline } from "./Timeline";
import { neighbour, systemFromSearch } from "./timeline-layout";

const STORAGE_FULL = "Couldn't save where you left off: browser storage is full.";
/** How long the "couldn't save" message stays up. */
const SAVE_NOTICE_MS = 6000;

/** Length of the CRT switch-off animation; must match `--crt-off` in styles.css. */
const CRT_OFF_MS = 420;

const prefersReducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function Launcher() {
  const [selectedId, setSelectedId] = useState(() => systemFromSearch(window.location.search));
  const [poweredId, setPoweredId] = useState<string | undefined>();
  const [switching, setSwitching] = useState(false);
  const [byo, setByo] = useState<Record<string, ByoState>>({});
  const [dialog, setDialog] = useState<"about" | "legal" | "storage" | undefined>();
  const [sound, setSound] = useState(() => soundEnabled());
  const [capabilities] = useState(() => detectCapabilities());
  const health = verdict(capabilities);
  // Browser storage for visitors' disks and saved machines: probed once (undefined while probing, null
  // when this browser can't keep files, e.g. private browsing).
  const [stores, setStores] = useState<{ images: ImageStore; states: StateStore } | null | undefined>();
  useEffect(() => {
    let live = true;
    void opfsUsable().then((ok) => {
      if (live) setStores(ok ? { images: new ImageStore(), states: new StateStore() } : null);
    });
    return () => {
      live = false;
    };
  }, []);
  const store = stores?.images;
  const states = stores?.states;
  /** Saved states by system: a SavedState, null when there is none, missing while unknown. */
  const [saved, setSaved] = useState<Record<string, SavedState | null>>({});
  const [bootStartedAt, setBootStartedAt] = useState<number | undefined>();
  const [bootState, setBootState] = useState<{ id: string; state: ArrayBuffer } | undefined>();
  const switchTimer = useRef<number | undefined>(undefined);
  const [saveNotice, setSaveNotice] = useState<string | undefined>();
  const noticeTimer = useRef<number | undefined>(undefined);
  const showSaveNotice = (text: string) => {
    setSaveNotice(text);
    window.clearTimeout(noticeTimer.current);
    noticeTimer.current = window.setTimeout(() => setSaveNotice(undefined), SAVE_NOTICE_MS);
  };

  const selected = SYSTEMS_BY_ID.get(selectedId)!;
  const powered = poweredId ? SYSTEMS_BY_ID.get(poweredId) : undefined;

  // Prefetch what the selected system will need, once the selection rests on it.
  useEffect(() => {
    const spec = SYSTEMS_BY_ID.get(selectedId);
    // Not while a machine runs: Power on (or a switch) already loads what it needs.
    if (!spec || poweredId || health.level === "blocked" || spec.distribution === "bring-your-own") return;
    const timer = window.setTimeout(() => prefetchFor(spec), LINGER_MS);
    return () => window.clearTimeout(timer);
  }, [selectedId, poweredId, health.level]);

  // Deep links select a system; they never boot it (a Mac needs a real click, see docs/RESEARCH.md).
  useEffect(() => {
    const url = new URL(window.location.href);
    url.searchParams.set("system", selectedId);
    // Debug switches were read at startup; keep them out of links a visitor might copy and share.
    url.searchParams.delete("debug");
    window.history.replaceState(null, "", url);
  }, [selectedId]);

  // Look for a previously saved disk image when a bring-your-own system is selected. Until the answer
  // arrives the system has no entry in `byo`, which byoStateFor() shows as "loading".
  const lookedUp = useRef(new Set<string>());
  useEffect(() => {
    const id = selectedId;
    if (SYSTEMS_BY_ID.get(id)?.distribution !== "bring-your-own" || !store || lookedUp.current.has(id))
      return;
    lookedUp.current.add(id);
    store
      .get(id)
      .then((found) =>
        setByo((b) => ({
          ...b,
          [id]:
            b[id] ??
            (found
              ? {
                  kind: "ready",
                  file: found.file,
                  media: found.meta.media,
                  meta: found.meta,
                  persisted: true,
                }
              : { kind: "none" }),
        })),
      )
      .catch(() => setByo((b) => ({ ...b, [id]: b[id] ?? { kind: "none" } })));
  }, [selectedId, store]);

  const byoStateFor = (id: string): ByoState =>
    byo[id] ??
    (stores !== null && SYSTEMS_BY_ID.get(id)?.distribution === "bring-your-own"
      ? { kind: "loading" }
      : { kind: "none" });

  useEffect(
    () => () => {
      window.clearTimeout(switchTimer.current);
      window.clearTimeout(noticeTimer.current);
    },
    [],
  );

  /** What a saved state for `id` must match; undefined when this system can't resume. */
  const fingerprintFor = (id: string): string | undefined => {
    const spec = SYSTEMS_BY_ID.get(id);
    if (!spec || spec.engine.kind !== "v86" || !states) return undefined;
    if (spec.distribution === "hosted-free") return stateFingerprint(spec);
    const own = byo[id];
    // Only images kept in OPFS have a stable identity to tie a state to.
    return own?.kind === "ready" && own.meta ? stateFingerprint(spec, own.meta) : undefined;
  };
  const selectedFingerprint = fingerprintFor(selectedId);

  // Is there a saved state for the selected system (and its current disk)?
  useEffect(() => {
    if (!states || !selectedFingerprint) return;
    const id = selectedId;
    states
      .peek(id, selectedFingerprint)
      .then((meta) => setSaved((m) => ({ ...m, [id]: meta ?? null })))
      .catch(() => setSaved((m) => ({ ...m, [id]: null })));
  }, [states, selectedId, selectedFingerprint]);

  const saveState = async (id: string, state: ArrayBuffer) => {
    const fp = fingerprintFor(id);
    if (!states || !fp) return;
    // Leaving a machine must never fail or stall because of storage, so every problem ends in a message.
    try {
      const room = await states.makeRoom(id, state.byteLength, await getEstimate());
      for (const evicted of room.evicted) setSaved((m) => ({ ...m, [evicted]: null }));
      if (!room.ok) {
        showSaveNotice(STORAGE_FULL);
        return;
      }
      const meta = await states.save(id, fp, state);
      setSaved((m) => ({ ...m, [id]: meta }));
    } catch (err) {
      console.warn("Could not save the machine's state", err);
      showSaveNotice(
        err instanceof DOMException && err.name === "QuotaExceededError"
          ? STORAGE_FULL
          : "Couldn't save where you left off.",
      );
    }
  };

  const startFresh = async (id: string) => {
    await states?.remove(id);
    setSaved((m) => ({ ...m, [id]: null }));
  };

  const userImageFor = (id: string) => {
    const state = byo[id];
    return state?.kind === "ready" ? state.file : undefined;
  };
  const userMediaFor = (id: string) => {
    const state = byo[id];
    return state?.kind === "ready" ? state.media : undefined;
  };

  const canBoot = useCallback(
    (id: string) => SYSTEMS_BY_ID.get(id)?.distribution !== "bring-your-own" || byo[id]?.kind === "ready",
    [byo],
  );

  /** Run `then` after the CRT switch-off animation (instantly with reduced motion). */
  const afterSwitchOff = (then: () => void) => {
    if (poweredId) playCrt("off");
    if (!poweredId || prefersReducedMotion()) {
      then();
      return;
    }
    setSwitching(true);
    window.clearTimeout(switchTimer.current);
    switchTimer.current = window.setTimeout(() => {
      setSwitching(false);
      then();
    }, CRT_OFF_MS);
  };

  const powerOn = async (id: string, clickedAt = performance.now()) => {
    // The boot timeline counts from the click (passed in when an era switch first saved the old machine),
    // so saving, the CRT animation and state loading are all included.
    setSelectedId(id);
    if (health.level === "blocked") return;
    if (!canBoot(id)) {
      // Bring-your-own system without an image: show its panel so the visitor can pick one.
      afterSwitchOff(() => setPoweredId(undefined));
      return;
    }
    // Booting counts as using the image, which keeps storage cleanup ordered by real use.
    const own = byo[id];
    if (own?.kind === "ready" && own.persisted) void store?.touch(id);
    const fp = fingerprintFor(id);
    // `saved[id]` is only looked up for the selected system; when arriving with ← / → it may still be
    // unknown (undefined), so try loading unless we know there is nothing (null).
    const state =
      fp && states && saved[id] !== null ? await states.load(id, fp).catch(() => undefined) : undefined;
    afterSwitchOff(() => {
      playCrt("on");
      setBootState(state ? { id, state } : undefined);
      setBootStartedAt(clickedAt);
      setPoweredId(id);
    });
  };

  // Picking another system while one runs switches the running one off (saving it first, in Stage).
  const [exitRequest, setExitRequest] = useState(0);
  const select = (id: string) => {
    setSelectedId(id);
    if (poweredId && id !== poweredId) setExitRequest((n) => n + 1);
  };
  /** Switch off `leaving`, unless something else (a double-click's Power on) has replaced it meanwhile. */
  const exitTo = (leaving: string) =>
    afterSwitchOff(() => setPoweredId((current) => (current === leaving ? undefined : current)));

  const step = (dir: -1 | 1, clickedAt: number) => {
    if (!poweredId) return;
    void powerOn(neighbour(poweredId, dir).id, clickedAt);
  };

  const pickImage = async (file: File, { media, warning }: PickedImage) => {
    const id = selectedId;
    if (!store) {
      setByo((b) => ({ ...b, [id]: { kind: "ready", file, media, warning, persisted: false } }));
      return;
    }
    const estimate = await getEstimate();
    // Replacing a kept image frees its bytes first, so only the difference has to fit.
    const current = byo[id];
    const replaced = current?.kind === "ready" && current.persisted ? (current.meta?.size ?? 0) : 0;
    if (shortfall(estimate, netBytes(file.size, replaced)) > 0) {
      // Don't start a copy that can't finish: boot from the file in memory this visit instead.
      const note = `Not enough space to keep it: it needs ${formatBytes(file.size)} and this browser has ${formatBytes(freeBytes(estimate) ?? 0)} free. Free some space under Storage, or pick it again next visit.`;
      setByo((b) => ({ ...b, [id]: { kind: "ready", file, media, warning, persisted: false, note } }));
      return;
    }
    setByo((b) => ({ ...b, [id]: { kind: "saving", name: file.name } }));
    try {
      const meta = await store.save(id, file, media);
      requestPersistence();
      const saved = await store.get(id);
      setByo((b) => ({
        ...b,
        [id]: { kind: "ready", file: saved?.file ?? file, media, warning, meta, persisted: true },
      }));
    } catch (err) {
      // Storage full or blocked: still let them boot this visit.
      console.warn("Could not keep the disk image", err);
      // A failed replace leaves the old copy in place; say so rather than pretend there is none.
      const previous = await store.get(id).catch(() => undefined);
      setByo((b) => ({
        ...b,
        [id]: {
          kind: "ready",
          file,
          media,
          warning,
          persisted: false,
          note: previous
            ? "Couldn't replace the kept copy; the previous one is still stored and will be used next visit."
            : undefined,
        },
      }));
    }
  };

  const forgetImage = async () => {
    const id = selectedId;
    await store?.remove(id);
    // A saved state belongs to the disk it was taken from.
    await startFresh(id);
    setByo((b) => ({ ...b, [id]: { kind: "none" } }));
  };

  /** A delete in the Storage dialog: drop the in-memory copy so the panel doesn't offer what is gone. */
  const storageDeleted = (kind: "image" | "state", id: string) => {
    if (kind === "image") setByo((b) => ({ ...b, [id]: { kind: "none" } }));
    setSaved((m) => ({ ...m, [id]: null }));
  };

  return (
    <div className="app">
      <header className="top">
        <p className="wordmark">
          <img className="wordmark-logo" src={logo} alt="" width="16" height="16" />
          Test<span>OS</span>
        </p>
        <p className="tagline">Real Mac and NeXT operating systems, 1984 to 2005, running in your browser.</p>
        <nav className="top-nav" aria-label="Site">
          <button
            type="button"
            className="link-button"
            aria-pressed={sound}
            onClick={() => {
              setSoundEnabled(!sound);
              setSound(!sound);
            }}
          >
            Sound {sound ? "on" : "off"}
          </button>
          <button type="button" className="link-button" onClick={() => setDialog("storage")}>
            Storage
          </button>
          <button type="button" className="link-button" onClick={() => setDialog("about")}>
            About
          </button>
          <button type="button" className="link-button" onClick={() => setDialog("legal")}>
            Legal
          </button>
        </nav>
        <Clock />
      </header>

      <p className="small-screen-note">
        These machines want a keyboard and a mouse. Try System 1 here, or come back on a computer.
      </p>

      <main className="main">
        {powered ? (
          <ErrorBoundary
            resetKey={powered.id}
            label={powered.name}
            action="Back to the launcher"
            onReset={() => setPoweredId(undefined)}
          >
            <Stage
              spec={powered}
              userImage={userImageFor(powered.id)}
              userImageMedia={userMediaFor(powered.id)}
              initialState={bootState?.id === powered.id ? bootState.state : undefined}
              startedAt={bootStartedAt}
              notice={saveNotice}
              onSaveState={fingerprintFor(powered.id) ? (st) => saveState(powered.id, st) : undefined}
              switching={switching}
              inputBlocked={dialog !== undefined}
              onPrev={(at) => step(-1, at)}
              onNext={(at) => step(1, at)}
              onPowerOff={() => afterSwitchOff(() => setPoweredId(undefined))}
              exitRequest={exitRequest}
              onExit={() => exitTo(powered.id)}
            />
          </ErrorBoundary>
        ) : (
          <div className="monitor" data-switching={switching || undefined}>
            <ErrorBoundary
              resetKey={selected.id}
              label="this panel"
              action="Try again"
              onReset={() => undefined}
            >
              <SystemPanel
                key={selected.id}
                spec={selected}
                notice={health.level === "ok" ? undefined : health}
                byo={byoStateFor(selected.id)}
                saved={saved[selected.id] ?? undefined}
                saveNotice={saveNotice}
                onStartFresh={() => void startFresh(selected.id)}
                onPowerOn={() => void powerOn(selected.id)}
                onPickImage={(f, picked) => void pickImage(f, picked)}
                onForgetImage={() => void forgetImage()}
              />
            </ErrorBoundary>
          </div>
        )}
      </main>

      <Timeline
        selectedId={selectedId}
        poweredId={poweredId}
        onSelect={select}
        onPowerOn={(id) => void powerOn(id)}
      />

      <Dialog open={dialog === "about"} title="About" onClose={() => setDialog(undefined)}>
        <AboutContent
          capabilities={capabilityRows({
            ...capabilities,
            storage: stores === undefined ? undefined : stores !== null,
          })}
        />
      </Dialog>
      <Dialog open={dialog === "storage"} title="Storage" onClose={() => setDialog(undefined)}>
        <StorageContent
          open={dialog === "storage"}
          stores={stores}
          runningId={poweredId}
          onDeleted={storageDeleted}
        />
      </Dialog>
      <Dialog open={dialog === "legal"} title="Legal" onClose={() => setDialog(undefined)}>
        <LegalContent />
      </Dialog>
    </div>
  );
}

/** The menu bar clock: local time, refreshed twice a minute. Decorative, so it stays out of the accessibility tree. */
function Clock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(id);
  }, []);
  return (
    <span className="clock" aria-hidden="true">
      {now.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
    </span>
  );
}
