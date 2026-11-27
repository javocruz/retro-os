import { useEffect, useRef, type ReactNode } from "react";
import { PCS_ENABLED } from "../systems";

/** Where takedown requests go (docs/LEGAL.md). */
export const TAKEDOWN_URL = "https://github.com/javocruz/retro-os/issues/new?template=takedown.yml";

/** A native <dialog>: focus trap, Esc to close and a backdrop come from the browser. */
export function Dialog({
  open,
  title,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  onClose(): void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
  }, [open]);

  return (
    <dialog ref={ref} className="dialog" aria-label={title} onClose={onClose}>
      <header className="dialog-head titlebar">
        <button type="button" className="close-box" onClick={onClose} aria-label="Close">
          ×
        </button>
        <h2 className="titlebar-text">{title}</h2>
      </header>
      <div className="dialog-body">{children}</div>
    </dialog>
  );
}

export function AboutContent({
  capabilities,
}: {
  capabilities: { label: string; ok: boolean | undefined }[];
}) {
  return (
    <>
      <p>
        Every system here is the real thing: the original code, running inside an emulator in your browser.
        Nothing is redrawn or imitated.
      </p>
      <h3>Credits</h3>
      <ul>
        <li>
          <a href="https://infinitemac.org" target="_blank" rel="noreferrer">
            Infinite Mac
          </a>{" "}
          by Mihai Parparita runs every Mac and NeXT system on this site, through its public embed. Its
          emulators are Snow, Mini vMac, Basilisk II, SheepShaver, Previous, DingusPPC and PearPC.
        </li>
        {PCS_ENABLED && (
          <>
            <li>
              <a href="https://github.com/copy/v86" target="_blank" rel="noreferrer">
                v86
              </a>{" "}
              (BSD-2-Clause) emulates the PCs, with SeaBIOS and VGABIOS (LGPL).
            </li>
            <li>
              <a href="https://www.freedos.org" target="_blank" rel="noreferrer">
                FreeDOS
              </a>{" "}
              and{" "}
              <a href="https://kolibrios.org" target="_blank" rel="noreferrer">
                KolibriOS
              </a>{" "}
              are free software (GPL-2.0); their source is on their sites.
            </li>
          </>
        )}
      </ul>
      <h3>This browser</h3>
      <ul className="capabilities">
        {capabilities.map((c) => (
          <li key={c.label}>
            <span aria-hidden="true">{c.ok === undefined ? "…" : c.ok ? "✓" : "✗"}</span> {c.label}
            <span className="visually-hidden">: {c.ok === undefined ? "checking" : c.ok ? "yes" : "no"}</span>
          </li>
        ))}
      </ul>
      <h3>Keyboard</h3>
      <ul>
        <li>On the timeline: ← → to move, Home and End to jump, Enter to power on.</li>
        <li>
          Inside a machine: click the screen to use it. On a Mac or NeXT, click outside the screen to leave
          it.
          {PCS_ENABLED && " On a PC, hold Esc to get your keyboard and mouse back."}
        </li>
      </ul>
    </>
  );
}

export function LegalContent() {
  return (
    <>
      <p>
        We host no Apple or Microsoft software. Mac and NeXT systems are framed from Infinite Mac, which hosts
        their disks and emulators.
        {PCS_ENABLED &&
          " Windows runs only from a disk image you supply, which stays in your browser and is never uploaded. We host the v86 emulator, its BIOS, and the free FreeDOS and KolibriOS images."}
      </p>
      <p>
        Product names are trademarks of their owners and are used here only to say which system you are
        running. This project is not affiliated with Apple, Microsoft or any other company named here.
      </p>
      <h3>Takedown</h3>
      <p>
        If you own something on this site and want it removed,{" "}
        <a href={TAKEDOWN_URL} target="_blank" rel="noreferrer">
          send a takedown request
        </a>{" "}
        and we will remove it.
      </p>
    </>
  );
}
