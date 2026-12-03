// Shared page behaviour. Compiled to dist/assets/js/site.js by `tsc -p site`.

/** Throttle a handler to at most once per animation frame. */
function onFrame(handler: () => void): () => void {
  let queued = false;
  return () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      handler();
    });
  };
}

// Mobile menu
document.querySelectorAll<HTMLButtonElement>(".nav-toggle").forEach((btn) => {
  const links = document.getElementById(btn.getAttribute("aria-controls") ?? "");
  if (!links) return;
  btn.addEventListener("click", () => {
    const open = links.classList.toggle("open");
    btn.setAttribute("aria-expanded", String(open));
  });
});

// Landing: text cards slide in from one side, pause, and leave through the other
// while their section's background stays pinned.
(() => {
  interface Panel {
    section: HTMLElement;
    card: HTMLElement;
    bg: HTMLElement;
    dir: 1 | -1;
  }

  const panels: Panel[] = [];
  for (const section of document.querySelectorAll<HTMLElement>(".panel")) {
    const card = section.querySelector<HTMLElement>(".card");
    const bg = section.querySelector<HTMLElement>(".stage > img");
    if (!card || !bg) continue;
    panels.push({ section, card, bg, dir: section.dataset.from === "right" ? -1 : 1 });
  }
  if (!panels.length) return;

  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  const ease = (t: number): number => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
  const clamp = (v: number): number => Math.min(1, Math.max(0, v));

  /** Card offset in screen widths: -1 (off one side) → 0 (centred) → 1 (off the other side). */
  function offset(progress: number): number {
    // 0–0.35 enter, 0.35–0.65 hold, 0.65–1 exit
    if (progress < 0.35) return -1 + ease(progress / 0.35);
    if (progress < 0.65) return 0;
    return ease((progress - 0.65) / 0.35);
  }

  function update(): void {
    const vh = window.innerHeight;
    for (const { section, card, bg, dir } of panels) {
      if (reduced.matches) {
        card.style.transform = card.style.opacity = bg.style.transform = "";
        continue;
      }
      const rect = section.getBoundingClientRect();
      const progress = clamp(-rect.top / (rect.height - vh)); // 0 when pinned, 1 when released
      const x = offset(progress);
      card.style.transform = `translateX(${dir * x * 110}vw) rotate(${dir * x * 4}deg)`;
      card.style.opacity = String(1 - Math.abs(x) * 0.6);
      bg.style.transform = `scale(${1.08 - progress * 0.08})`;
    }
  }

  const request = onFrame(update);
  window.addEventListener("scroll", request, { passive: true });
  window.addEventListener("resize", request);
  reduced.addEventListener("change", request);
  update();
})();

// Document: collapsible contents on small screens, and highlight the current section.
(() => {
  const toc = document.querySelector<HTMLElement>(".toc");
  const toggle = toc?.querySelector<HTMLButtonElement>(".toc-toggle");
  if (!toc || !toggle) return;

  toggle.addEventListener("click", () => {
    const open = toc.classList.toggle("open");
    toggle.setAttribute("aria-expanded", String(open));
  });

  const anchors = [...toc.querySelectorAll<HTMLAnchorElement>("a")];
  anchors.forEach((a) => a.addEventListener("click", () => toc.classList.remove("open")));

  const links = new Map(anchors.map((a) => [a.hash.slice(1), a]));
  const headings = [...document.querySelectorAll<HTMLElement>(".doc h1[id], .doc h2[id]")].filter((h) =>
    links.has(h.id)
  );
  let current: HTMLAnchorElement | undefined;

  const highlight = (): void => {
    const line = window.innerHeight * 0.3;
    let active = headings[0];
    for (const h of headings) {
      if (h.getBoundingClientRect().top <= line) active = h;
      else break;
    }
    const link = active && links.get(active.id);
    if (!link || link === current) return;
    current?.classList.remove("active");
    link.classList.add("active");
    if (getComputedStyle(toc).position === "sticky") {
      // keep the active entry visible inside the sidebar without moving the page
      const { offsetTop, offsetHeight } = link;
      if (offsetTop < toc.scrollTop || offsetTop + offsetHeight > toc.scrollTop + toc.clientHeight) {
        toc.scrollTop = offsetTop - toc.clientHeight / 3;
      }
    }
    current = link;
  };

  window.addEventListener("scroll", onFrame(highlight), { passive: true });
  highlight();
})();
