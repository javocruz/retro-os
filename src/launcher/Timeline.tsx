import { useEffect, useMemo, useRef, type KeyboardEvent } from "react";
import type { SystemSpec } from "../machines/types";
import { axisYears, neighbour, placeSystems, timelineWidth, yearToX } from "./timeline-layout";

/**
 * The 1984 → 2009 timeline (HANDBOOK 7.1): Mac and NeXT above the line, PCs below. One tab stop (roving
 * tabindex); arrow keys, Home and End move the selection; Enter powers the selected system on.
 */
export function Timeline({
  selectedId,
  poweredId,
  onSelect,
  onPowerOn,
}: {
  selectedId: string;
  poweredId: string | undefined;
  onSelect(id: string): void;
  onPowerOn(id: string): void;
}) {
  const placed = useMemo(() => placeSystems(), []);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef(new Map<string, HTMLButtonElement>());

  // Keep the selected card in view, centred, whenever it changes.
  useEffect(() => {
    const card = cardRefs.current.get(selectedId);
    const scroller = scrollerRef.current;
    if (!card || !scroller) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const left = card.offsetLeft + card.offsetWidth / 2 - scroller.clientWidth / 2;
    scroller.scrollTo({ left, behavior: reduce ? "auto" : "smooth" });
  }, [selectedId]);

  const move = (id: string) => {
    onSelect(id);
    cardRefs.current.get(id)?.focus({ preventScroll: true });
  };

  const onKeyDown = (e: KeyboardEvent) => {
    const order = placed.map((p) => p.spec.id);
    switch (e.key) {
      case "ArrowRight":
      case "ArrowDown":
        move(neighbour(selectedId, 1).id);
        break;
      case "ArrowLeft":
      case "ArrowUp":
        move(neighbour(selectedId, -1).id);
        break;
      case "Home":
        move(order[0]!);
        break;
      case "End":
        move(order.at(-1)!);
        break;
      default:
        return;
    }
    e.preventDefault();
  };

  return (
    <section className="timeline" aria-label="Timeline of operating systems, 1984 to 2009">
      <div className="titlebar" aria-hidden="true">
        <span className="close-box" />
        <span className="titlebar-text">Timeline, 1984 to 2009</span>
      </div>
      <div className="timeline-rails" aria-hidden="true">
        <span className="rail-label rail-label-apple">Mac &amp; NeXT</span>
        <span className="rail-label rail-label-pc">PC</span>
      </div>
      <div className="timeline-scroller" ref={scrollerRef} data-allow-overflow onKeyDown={onKeyDown}>
        <div
          className="timeline-track"
          style={{ width: timelineWidth() }}
          role="listbox"
          aria-label="Systems"
        >
          <div className="timeline-axis" aria-hidden="true">
            {axisYears().map((y) => (
              <span key={y} className={y % 5 === 0 ? "tick tick-major" : "tick"} style={{ left: yearToX(y) }}>
                {y % 5 === 0 || y === 2009 ? y : ""}
              </span>
            ))}
          </div>
          {placed.map(({ spec, x, rail }) => (
            <Card
              key={spec.id}
              spec={spec}
              x={x}
              rail={rail}
              selected={spec.id === selectedId}
              powered={spec.id === poweredId}
              cardRef={(el) => {
                if (el) cardRefs.current.set(spec.id, el);
                else cardRefs.current.delete(spec.id);
              }}
              onClick={() => onSelect(spec.id)}
              onDoubleClick={() => onPowerOn(spec.id)}
              onEnter={() => onPowerOn(spec.id)}
            />
          ))}
        </div>
      </div>
    </section>
  );
}

function Card({
  spec,
  x,
  rail,
  selected,
  powered,
  cardRef,
  onClick,
  onDoubleClick,
  onEnter,
}: {
  spec: SystemSpec;
  x: number;
  rail: "apple" | "pc";
  selected: boolean;
  powered: boolean;
  cardRef(el: HTMLButtonElement | null): void;
  onClick(): void;
  onDoubleClick(): void;
  onEnter(): void;
}) {
  return (
    <button
      ref={cardRef}
      type="button"
      role="option"
      aria-selected={selected}
      tabIndex={selected ? 0 : -1}
      className={`card card-${rail}`}
      data-selected={selected || undefined}
      data-powered={powered || undefined}
      data-family={spec.family}
      style={{ left: x }}
      onClick={onClick}
      onDoubleClick={onDoubleClick}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          onEnter();
        }
      }}
    >
      {/* No aria-label: the visible text is the accessible name (WCAG 2.5.3, label in name). */}
      <span className="card-year">{spec.year}</span>
      <span className="card-name">{spec.name}</span>
      {powered && <span className="visually-hidden">, running</span>}
      {spec.distribution === "bring-your-own" && <span className="card-badge">your disk</span>}
      {spec.caveat && spec.distribution !== "bring-your-own" && (
        <span className="card-badge">experimental</span>
      )}
    </button>
  );
}
