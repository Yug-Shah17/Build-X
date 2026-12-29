import type { CSSProperties } from "react";

export default function ActionLabel({ children }: { children: string }) {
  return (
    <span className="action-label">
      <span className="sr-only">{children}</span>
      <span aria-hidden="true">
        {Array.from(children, (letter, index) => (
          <span key={index} className="wave-char" style={{ "--i": index } as CSSProperties}>
            {letter === " " ? "\u00a0" : letter}
          </span>
        ))}
      </span>
    </span>
  );
}
