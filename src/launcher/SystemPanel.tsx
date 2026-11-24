import { useId, useState, type ChangeEvent } from "react";
import type { SystemSpec } from "../machines/types";
import { checkImage, type StoredImage } from "../storage/image-store";
import type { SavedState } from "../storage/state-store";
import { debugFlag } from "./debug";
import { sourceLabel } from "./timeline-layout";

export type ByoState =
  | { kind: "none" }
  | { kind: "loading" }
  | { kind: "saving"; name: string }
  | { kind: "ready"; file: File; meta?: StoredImage; persisted: boolean; note?: string }
  | { kind: "error"; message: string };

const MB = 1024 * 1024;

/** The "screen off" view: what the selected system is, and the Power on button. */
export function SystemPanel({
  spec,
  byo,
  saved,
  notice,
  saveNotice,
  onStartFresh,
  onPowerOn,
  onPickImage,
  onForgetImage,
}: {
  spec: SystemSpec;
  byo: ByoState;
  /** A state saved when the visitor last left this machine. */
  saved?: SavedState;
  /** Browser problem: "slow" warns, "blocked" also disables Power on. */
  notice?: { level: "slow" | "blocked"; message: string };
  /** Why leaving the last machine didn't save; shown for a few seconds. */
  saveNotice?: string;
  onStartFresh(): void;
  onPowerOn(): void;
  onPickImage(file: File): void;
  onForgetImage(): void;
}) {
  // Test hook for the panel's error boundary; only exists in test builds (see debug.ts).
  if (debugFlag("crash-panel")) throw new Error("Simulated crash (debug=crash-panel)");
  const needsImage = spec.distribution === "bring-your-own";
  const canBoot = notice?.level !== "blocked" && (!needsImage || byo.kind === "ready");
  const headingId = useId();

  return (
    <article className="panel" aria-labelledby={headingId}>
      <p className="panel-meta">
        <span>{spec.year}</span>
        <span aria-hidden="true"> · </span>
        <span>{sourceLabel(spec)}</span>
      </p>
      <h2 id={headingId} className="panel-title">
        {spec.name}
      </h2>
      <p className="panel-notes">{spec.notes}</p>
      {spec.caveat && <p className="panel-caveat">{spec.caveat}</p>}
      {notice && (
        <p className="panel-notice" role="status" data-level={notice.level}>
          {notice.message}
        </p>
      )}
      {saveNotice && (
        <p className="panel-notice" role="status" data-level="slow">
          {saveNotice}
        </p>
      )}
      <TryList spec={spec} />

      {needsImage && <ImagePicker spec={spec} byo={byo} onPick={onPickImage} onForget={onForgetImage} />}

      <button type="button" className="power" onClick={onPowerOn} disabled={!canBoot}>
        <span className="power-glyph" aria-hidden="true" />
        {saved && canBoot ? "Resume" : "Power on"}
      </button>
      {saved && canBoot && (
        <p className="panel-resume">
          Picks up where you left off ({formatSavedAt(saved.savedAt)}).{" "}
          <button type="button" className="link-button" onClick={onStartFresh}>
            Start fresh instead
          </button>
        </p>
      )}
      {spec.distribution === "infinite-mac-embed" && (
        <p className="panel-credit">
          The real system, running in{" "}
          <a href="https://infinitemac.org" target="_blank" rel="noreferrer">
            Infinite Mac
          </a>
          's emulators.
        </p>
      )}
      {spec.distribution === "hosted-free" && (
        <p className="panel-credit">
          Free software, running in the{" "}
          <a href="https://github.com/copy/v86" target="_blank" rel="noreferrer">
            v86
          </a>{" "}
          PC emulator.
        </p>
      )}
    </article>
  );
}

function ImagePicker({
  spec,
  byo,
  onPick,
  onForget,
}: {
  spec: SystemSpec;
  byo: ByoState;
  onPick(file: File): void;
  onForget(): void;
}) {
  const inputId = useId();
  const [checkError, setCheckError] = useState<string | undefined>();

  const onChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const check = checkImage(file);
    if (!check.ok) {
      setCheckError(check.reason);
      return;
    }
    setCheckError(undefined);
    onPick(file);
  };

  if (byo.kind === "loading") return <p className="byo">Looking for your disk image…</p>;
  if (byo.kind === "saving") {
    return (
      <p className="byo" role="status">
        Copying {byo.name} into this browser…
      </p>
    );
  }
  if (byo.kind === "ready") {
    return (
      <div className="byo byo-ready" role="status">
        <p>
          {/* meta.name is the visitor's own file name; the stored copy is named after the system. */}
          Using <strong>{byo.meta?.name ?? byo.file.name}</strong> ({Math.round(byo.file.size / MB)} MB)
          {byo.persisted
            ? ", kept in this browser only."
            : byo.note
              ? `. ${byo.note}`
              : ". This browser can't keep it, so you'll pick it again next visit."}
        </p>
        <button type="button" className="link-button" onClick={onForget}>
          Forget this image
        </button>
      </div>
    );
  }
  return (
    <div className="byo">
      <p>{spec.byoHint}</p>
      <label htmlFor={inputId} className="file-button">
        Choose disk image…
      </label>
      <input
        id={inputId}
        className="visually-hidden"
        type="file"
        accept=".img,.ima,.hda,.raw,.bin,.vhd"
        onChange={onChange}
      />
      {(checkError || byo.kind === "error") && (
        <p className="byo-error" role="alert">
          {checkError ?? (byo.kind === "error" ? byo.message : "")}
        </p>
      )}
      <details className="byo-help">
        <summary>Where do I get one?</summary>
        <p>
          We don't host Windows: it is still Microsoft's software. Install it from your own original disc into
          a virtual machine that writes a raw <code>.img</code> disk (QEMU and 86Box do; VirtualBox disks
          convert with <code>VBoxManage clonemedium --format RAW</code>), then pick that file here. It stays
          in this browser and is never uploaded.
        </p>
      </details>
    </div>
  );
}

function formatSavedAt(iso: string) {
  const d = new Date(iso);
  const sameDay = d.toDateString() === new Date().toDateString();
  return sameDay
    ? `saved at ${d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`
    : `saved ${d.toLocaleDateString([], { day: "numeric", month: "short" })}`;
}

/** HANDBOOK 7.3: three things to try, shown before and during a session. */
export function TryList({ spec }: { spec: SystemSpec }) {
  return (
    <div className="try">
      <p className="try-title">Things to try</p>
      <ol>
        {spec.tryThis.map((t) => (
          <li key={t}>{t}</li>
        ))}
      </ol>
    </div>
  );
}
