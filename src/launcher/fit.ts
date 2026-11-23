/**
 * Scale factor that fits `content` inside `box`: whole numbers when enlarging (crisp pixels, HANDBOOK 6.5),
 * fractional only when the guest screen is bigger than the box. Pure, so it is unit-tested.
 */
export function fitScale(content: { width: number; height: number }, box: { width: number; height: number }) {
  if (content.width <= 0 || content.height <= 0 || box.width <= 0 || box.height <= 0) return 1;
  const s = Math.min(box.width / content.width, box.height / content.height);
  return s >= 1 ? Math.floor(s) : s;
}

/**
 * Keep `inner` scaled to fit `box` as either one resizes (the guest can change resolution at any time,
 * e.g. Windows switching from 640x480 to 800x600). Uses a CSS transform, which also maps mouse input.
 * Returns a cleanup function; call it from an effect.
 */
export function observeFit(box: HTMLElement, inner: HTMLElement): () => void {
  const update = () => {
    const scale = fitScale(
      { width: inner.offsetWidth, height: inner.offsetHeight },
      { width: box.clientWidth, height: box.clientHeight },
    );
    // `inner` sits at the box centre (absolute, top/left 50%): translate back by half its own size, then
    // scale about its centre. Grid centring can't do this: it pins overflowing items to the top.
    inner.style.transform = `translate(-50%, -50%) scale(${scale})`;
  };
  const resize = new ResizeObserver(update);
  resize.observe(box);
  resize.observe(inner);
  // A canvas or iframe changing size doesn't always resize its inline parent, so watch them too.
  const mutations = new MutationObserver((records) => {
    // Our own transform write on `inner` is a mutation too; reacting to it would loop.
    if (records.every((r) => r.target === inner && r.type === "attributes")) return;
    for (const child of inner.querySelectorAll("canvas, iframe")) resize.observe(child);
    update();
  });
  mutations.observe(inner, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["width", "height", "style"],
  });
  update();
  return () => {
    resize.disconnect();
    mutations.disconnect();
  };
}
