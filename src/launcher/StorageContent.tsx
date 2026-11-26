import { useCallback, useEffect, useRef, useState } from "react";
import { SYSTEMS_BY_ID } from "../systems";
import type { ImageStore, StoredImage } from "../storage/image-store";
import type { StoredItem } from "../storage/opfs";
import { formatBytes, getEstimate, type StorageEstimate } from "../storage/quota";
import type { SavedState, StateStore } from "../storage/state-store";

type Stores = { images: ImageStore; states: StateStore };
type Kind = "image" | "state";

type Loaded =
  | { kind: "loading" }
  | { kind: "error" }
  | {
      kind: "ready";
      images: StoredItem<StoredImage>[];
      states: StoredItem<SavedState>[];
      estimate?: StorageEstimate;
    };

const systemName = (id: string) => SYSTEMS_BY_ID.get(id)?.name ?? id;
const formatDate = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? "date unknown"
    : d.toLocaleDateString([], { day: "numeric", month: "short", year: "numeric" });
};

/** The Storage dialog: everything this site keeps in the browser, with Delete. */
export function StorageContent({
  open,
  stores,
  runningId,
  onDeleted,
}: {
  open: boolean;
  /** undefined while probing; null when this browser can't keep files. */
  stores: Stores | null | undefined;
  /** The powered-on system: its disk image is in use, so it can't be deleted until it is off. */
  runningId?: string;
  /** The launcher forgets its in-memory copy of what was deleted. */
  onDeleted(kind: Kind, systemId: string): void;
}) {
  const [data, setData] = useState<Loaded>({ kind: "loading" });
  const [confirming, setConfirming] = useState<{ kind: Kind; id: string } | undefined>();
  const [message, setMessage] = useState<{ text: string; error?: boolean } | undefined>();
  const messageRef = useRef<HTMLParagraphElement>(null);

  const load = useCallback(async (): Promise<Loaded> => {
    if (!stores) return { kind: "loading" };
    try {
      const [images, states, estimate] = await Promise.all([
        stores.images.list(),
        stores.states.list(),
        getEstimate(),
      ]);
      return { kind: "ready", images, states, estimate };
    } catch (err) {
      console.warn("Could not list saved files", err);
      return { kind: "error" };
    }
  }, [stores]);

  // Read fresh each time the dialog opens: other tabs may have saved or deleted things since.
  useEffect(() => {
    if (!open) return;
    let live = true;
    void load().then((d) => live && setData(d));
    return () => {
      live = false;
    };
  }, [open, load]);

  // Move focus to the confirmation: the Delete button that had it is gone, and keyboard users shouldn't be dropped.
  useEffect(() => {
    if (message) messageRef.current?.focus();
  }, [message]);

  if (stores === undefined) return <p>Checking what this browser can keep…</p>;
  if (stores === null) {
    return (
      <p>
        This browser can't keep files for this site, which is common in private or incognito windows. Nothing
        is saved, so there is nothing to manage here.
      </p>
    );
  }

  const remove = async (kind: Kind, id: string, label: string) => {
    try {
      // A disk's saved machine only works with that disk, so they go together.
      if (kind === "image") await stores.images.remove(id);
      await stores.states.remove(id);
      onDeleted(kind, id);
      setMessage({ text: `Deleted ${label}.` });
    } catch (err) {
      console.warn("Could not delete", err);
      setMessage({ text: `Could not delete ${label}. Try again.`, error: true });
    }
    setConfirming(undefined);
    setData(await load());
  };

  if (data.kind === "loading") return <p role="status">Looking at what is saved…</p>;
  if (data.kind === "error") {
    return (
      <p role="alert" className="byo-error">
        Couldn't read what is saved in this browser. Close this and try again.
      </p>
    );
  }

  const { images, states, estimate } = data;
  const rows = (kind: Kind, items: StoredItem<StoredImage | SavedState>[]) =>
    items.map((item) => {
      const meta = item.meta;
      const system = systemName(item.systemId);
      const title =
        kind === "image" ? (meta && "name" in meta ? meta.name : `${system} disk image`) : `${system}`;
      const label = kind === "image" ? `${system} disk image` : `${system} saved machine`;
      const detail = meta
        ? `${kind === "image" ? `${system}, ` : ""}${formatBytes(item.size)}, saved ${formatDate(meta.savedAt)}`
        : item.newer
          ? `${formatBytes(item.size)}, saved by a newer version of TestOS`
          : `${formatBytes(item.size)}, incomplete or unreadable`;
      const inUse = kind === "image" && item.systemId === runningId;
      const asking = !inUse && confirming?.kind === kind && confirming.id === item.systemId;
      return (
        <li key={`${kind}:${item.systemId}`} className="storage-row">
          <span className="storage-row-main">
            <strong>{title}</strong>
            <span className="storage-row-meta">{detail}</span>
          </span>
          {inUse ? (
            <span className="storage-actions">
              <button
                type="button"
                className="storage-button"
                aria-label={`Delete ${label}`}
                aria-describedby={`in-use-${item.systemId}`}
                disabled
              >
                Delete
              </button>
              <span id={`in-use-${item.systemId}`} className="storage-row-meta">
                Power off {system} first.
              </span>
            </span>
          ) : asking ? (
            <span className="storage-actions" role="group" aria-label={`Delete ${label}?`}>
              <span>Delete?</span>
              <button
                type="button"
                className="storage-button storage-danger"
                onClick={() => void remove(kind, item.systemId, label)}
              >
                Yes
              </button>
              <button type="button" className="storage-button" onClick={() => setConfirming(undefined)}>
                Cancel
              </button>
            </span>
          ) : (
            <button
              type="button"
              className="storage-button"
              aria-label={`Delete ${label}`}
              onClick={() => {
                setMessage(undefined);
                setConfirming({ kind, id: item.systemId });
              }}
            >
              Delete
            </button>
          )}
        </li>
      );
    });

  const empty = images.length === 0 && states.length === 0;
  return (
    <>
      {message && (
        <p
          ref={messageRef}
          tabIndex={-1}
          role={message.error ? "alert" : "status"}
          className={message.error ? "byo-error" : "storage-message"}
        >
          {message.text}
        </p>
      )}
      {estimate?.usage !== undefined && estimate.quota !== undefined && (
        <p className="storage-total">
          This site uses {formatBytes(estimate.usage)} of the {formatBytes(estimate.quota)} this browser
          allows ({formatBytes(Math.max(0, estimate.quota - estimate.usage))} available).
        </p>
      )}
      {empty ? (
        <p>Nothing is saved in this browser yet.</p>
      ) : (
        <>
          <h3>Disk images</h3>
          {images.length ? (
            <ul className="storage-list">{rows("image", images)}</ul>
          ) : (
            <p className="storage-none">None.</p>
          )}
          <h3>Saved machines</h3>
          {states.length ? (
            <ul className="storage-list">{rows("state", states)}</ul>
          ) : (
            <p className="storage-none">None.</p>
          )}
        </>
      )}
    </>
  );
}
