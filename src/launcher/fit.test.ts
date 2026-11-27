import { afterEach, describe, expect, it, vi, type Mock } from "vitest";
import { fitScale, observeFit } from "./fit";

describe("fitScale", () => {
  it("enlarges by whole numbers only", () => {
    expect(fitScale({ width: 512, height: 342 }, { width: 1200, height: 800 })).toBe(2);
    expect(fitScale({ width: 640, height: 480 }, { width: 1300, height: 1000 })).toBe(2);
  });

  it("keeps 1 when it fits but cannot double", () => {
    expect(fitScale({ width: 800, height: 600 }, { width: 1200, height: 900 })).toBe(1);
  });

  it("shrinks fractionally when the guest screen is bigger than the box", () => {
    expect(fitScale({ width: 1120, height: 832 }, { width: 560, height: 800 })).toBeCloseTo(0.5);
  });

  it("is 1 for anything not laid out yet", () => {
    expect(fitScale({ width: 0, height: 0 }, { width: 800, height: 600 })).toBe(1);
    expect(fitScale({ width: 640, height: 480 }, { width: 0, height: 600 })).toBe(1);
  });
});

describe("observeFit", () => {
  afterEach(() => vi.unstubAllGlobals());

  function setup() {
    const observers: {
      resize?: { observed: unknown[]; cb: () => void; disconnect: Mock };
      mutation?: { cb: (r: unknown[]) => void; disconnect: Mock };
    } = {};
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observed: unknown[] = [];
        disconnect = vi.fn();
        constructor(public cb: () => void) {
          observers.resize = this;
        }
        observe(el: unknown) {
          this.observed.push(el);
        }
      },
    );
    vi.stubGlobal(
      "MutationObserver",
      class {
        disconnect = vi.fn();
        constructor(public cb: (r: unknown[]) => void) {
          observers.mutation = this;
        }
        observe() {}
      },
    );
    const canvas = { tag: "canvas" };
    const box = { clientWidth: 1200, clientHeight: 800 };
    const inner = {
      offsetWidth: 512,
      offsetHeight: 342,
      style: { transform: "" },
      querySelectorAll: () => [canvas],
    };
    const stop = observeFit(box as unknown as HTMLElement, inner as unknown as HTMLElement);
    return { observers: observers as Required<typeof observers>, box, inner, canvas, stop };
  }

  it("scales the guest screen to fit and follows resizes", () => {
    const { observers, box, inner } = setup();
    expect(inner.style.transform).toBe("translate(-50%, -50%) scale(2)");
    box.clientWidth = 400;
    observers.resize.cb();
    expect(inner.style.transform).toMatch(/scale\(0\.78/);
  });

  it("watches new canvases but ignores its own transform write", () => {
    const { observers, box, inner, canvas } = setup();
    box.clientWidth = 400;
    observers.mutation.cb([{ target: inner, type: "attributes" }]);
    expect(inner.style.transform).toContain("scale(2)");
    observers.mutation.cb([{ target: inner, type: "childList" }]);
    expect(observers.resize.observed).toContain(canvas);
    expect(inner.style.transform).toMatch(/scale\(0\.78/);
  });

  it("disconnects both observers on cleanup", () => {
    const { observers, stop } = setup();
    stop();
    expect(observers.resize.disconnect).toHaveBeenCalled();
    expect(observers.mutation.disconnect).toHaveBeenCalled();
  });
});
