// Sliding indicator for every tab row (.subtabs) and segmented switch (.seg), in one place, like modalExit.ts.
//
// Each row draws its marker as a pseudo-element (styles.css: the accent underline for .subtabs, the raised pill
// for .seg) placed from four custom properties set here: --ind-x, --ind-y, --ind-w, --ind-h, the pressed
// button's box inside the row. When the pressed button changes, the properties change and the marker slides.
// Rows know nothing about it: this watches the DOM and re-measures after any change that can move a button
// (aria-pressed, a label or count changing, buttons added or removed, a resize).
//
// `data-slide` on a row turns the pseudo-element marker on and the button's own marker off. It is "init" on
// the first measure, so a row that appears shows its marker in place, and "on" from the next frame, when the
// marker starts to animate. A row with nothing pressed, or one not laid out (display: none), has no
// `data-slide`, and its buttons keep their own static marker.

const ROWS = ".subtabs, .seg";
const PRESSED = ':scope > [aria-pressed="true"]';

let queued = false;
const sized = new ResizeObserver(() => schedule());
const watched = new Set<Element>();

function schedule() {
  if (queued) return;
  queued = true;
  requestAnimationFrame(pass);
}

function watch(el: Element) {
  if (watched.has(el)) return;
  watched.add(el);
  sized.observe(el);
}

function measure(row: HTMLElement) {
  watch(row);
  for (const c of row.children) watch(c);
  const btn = row.querySelector<HTMLElement>(PRESSED);
  if (!btn || !btn.offsetWidth) {
    row.removeAttribute("data-slide");
    return;
  }
  const v = { "--ind-x": btn.offsetLeft, "--ind-y": btn.offsetTop, "--ind-w": btn.offsetWidth, "--ind-h": btn.offsetHeight };
  for (const [k, n] of Object.entries(v)) if (row.style.getPropertyValue(k) !== `${n}px`) row.style.setProperty(k, `${n}px`);
  if (!row.hasAttribute("data-slide")) {
    row.setAttribute("data-slide", "init");
    requestAnimationFrame(() => row.getAttribute("data-slide") === "init" && row.setAttribute("data-slide", "on"));
  }
}

function pass() {
  queued = false;
  for (const el of watched)
    if (!el.isConnected) {
      sized.unobserve(el);
      watched.delete(el);
    }
  document.querySelectorAll<HTMLElement>(ROWS).forEach(measure);
}

export function installTabSlide() {
  new MutationObserver(schedule).observe(document.documentElement, {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
    attributeFilter: ["aria-pressed", "class", "disabled", "hidden", "data-density"],
  });
  document.fonts?.ready.then(schedule);
  schedule();
}
