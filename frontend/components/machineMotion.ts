import type { PointerEvent } from "react";

export function trackDesk(event: PointerEvent<HTMLElement>) {
  if (event.pointerType !== "mouse" || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const scene = event.currentTarget;
  const rect = scene.getBoundingClientRect();
  const x = (event.clientX - rect.left) / rect.width;
  const y = (event.clientY - rect.top) / rect.height;
  scene.style.setProperty("--depth-x", (x - .5) * 6 + "px");
  scene.style.setProperty("--depth-y", (y - .5) * 5 + "px");
  scene.style.setProperty("--shine", x * 100 + "%");
}

export function resetDesk(event: PointerEvent<HTMLElement>) {
  for (const key of ["--depth-x", "--depth-y", "--shine"]) event.currentTarget.style.removeProperty(key);
}

export const deskMotion = { onPointerMove: trackDesk, onPointerLeave: resetDesk };
