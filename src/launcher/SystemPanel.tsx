import { useId, useState, type ChangeEvent } from "react";
import type { SystemSpec } from "../machines/types";
import { checkImage, type StoredImage } from "../storage/image-store";
import { sourceLabel } from "./timeline-layout";

export type ByoState =
  | { kind: "none" }
  | { kind: "loading" }
  | { kind: "saving"; name: string }
  | { kind: "ready"; file: File; meta?: StoredImage; persisted: boolean }
  | { kind: "error"; message: string };

const MB = 1024 * 1024;

/** The "screen off" view: what the selected system is, and the Power on button. */
export function SystemPanel({
  spec,
  byo,
  onPowerOn,
  onPickImage,
  onForgetImage,
}: {
  spec: SystemSpec;
  byo: ByoState;
  onPowerOn(): void;
  onPickImage(file: File): void;
  onForgetImage(): void;
}) {
  const needsImage = spec.distribution === "bring-your-own";
  const canBoot = !needsImage || byo.kind === "ready";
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

      {needsImage && <ImagePicker spec={spec} byo={byo} onPick={onPickImage} onForget={onForgetImage} />}

      <button type="button" className="power" onClick={onPowerOn} disabled={!canBoot}>
        <span className="power-glyph" aria-hidden="true" />
        Power on
      </button>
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
