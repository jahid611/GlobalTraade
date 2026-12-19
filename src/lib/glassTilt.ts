// Effet 3D des cartes de verre : au survol à la souris, la carte se soulève et
// s'incline légèrement vers le pointeur (classe .glass-tilt, voir globals.css).
// Seules les cartes déjà pensées pour réagir au survol sont concernées : celles
// qui sont cliquables ou qui montaient déjà au survol. Rien au toucher, rien si
// l'utilisateur a demandé moins d'animations.

const CARD = ".liquid-glass, .liquid-glass-heavy, .sm\\:liquid-glass";
const MAX_TILT = 5; // degrés

function isTiltCard(el: Element): el is HTMLElement {
  if (!(el instanceof HTMLElement)) return false;
  const cls = el.className;
  if (typeof cls !== "string" || cls.includes("rounded-full")) return false; // boutons, pastilles
  if (el.closest("nav, [role='dialog'], [role='alertdialog'], [role='menu'], [data-radix-popper-content-wrapper]")) return false;
  if (el.offsetWidth < 160 || el.offsetHeight < 120) return false; // petits éléments : pas de 3D
  return cls.includes("cursor-pointer") || cls.includes("hover:-translate-y") || !!el.closest("a[href]");
}

export function installGlassTilt() {
  if (typeof window === "undefined") return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  let current: HTMLElement | null = null;
  let frame = 0;
  let last: PointerEvent | null = null;

  const release = () => {
    if (!current) return;
    const el = current;
    current = null;
    el.classList.remove("glass-tilt");
    el.classList.add("glass-untilt");
    window.setTimeout(() => el.classList.remove("glass-untilt"), 450);
  };

  const apply = () => {
    frame = 0;
    if (!current || !last) return;
    const r = current.getBoundingClientRect();
    const px = (last.clientX - r.left) / r.width; // 0 → 1
    const py = (last.clientY - r.top) / r.height;
    current.style.setProperty("--tilt-y", `${((px - 0.5) * 2 * MAX_TILT).toFixed(2)}deg`);
    current.style.setProperty("--tilt-x", `${((0.5 - py) * 2 * MAX_TILT).toFixed(2)}deg`);
    current.style.setProperty("--tilt-mx", `${(px * 100).toFixed(1)}%`);
    current.style.setProperty("--tilt-my", `${(py * 100).toFixed(1)}%`);
  };

  document.addEventListener(
    "pointermove",
    (e) => {
      if (e.pointerType !== "mouse") return;
      const target = e.target instanceof Element ? e.target.closest(CARD) : null;
      const card = target && isTiltCard(target) ? target : null;
      if (card !== current) {
        release();
        if (card) {
          current = card;
          card.classList.remove("glass-untilt");
          card.classList.add("glass-tilt");
        }
      }
      last = e;
      if (current && !frame) frame = requestAnimationFrame(apply);
    },
    { passive: true },
  );
  document.documentElement.addEventListener("mouseleave", release);
  window.addEventListener("blur", release);
}
