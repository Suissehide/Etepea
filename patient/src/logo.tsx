// Même logo que l'application des soignants (front/src/components/custom/logo.tsx).
const PALES = [
  [0, 0],
  [17, 0],
  [0, 17],
  [34, 17],
  [17, 34],
  [34, 34],
]

export const Logo = ({ className = '' }: { className?: string }) => (
  <span
    className={`inline-flex items-center gap-[0.35em] font-bold tracking-tight ${className}`}
  >
    <svg
      aria-hidden="true"
      className="size-[0.9em] shrink-0"
      viewBox="0 0 47 47"
    >
      {PALES.map(([x, y]) => (
        <rect
          fill="currentColor"
          height="13"
          key={`${x}-${y}`}
          opacity="0.18"
          rx="3"
          width="13"
          x={x}
          y={y}
        />
      ))}
      <rect fill="currentColor" height="13" rx="3" width="13" x="0" y="34" />
      <rect fill="currentColor" height="13" rx="3" width="13" x="17" y="17" />
      <rect
        className="fill-primary"
        height="13"
        rx="3"
        width="13"
        x="34"
        y="0"
      />
    </svg>
    <span>
      etepe<span className="text-primary">a</span>
    </span>
  </span>
)
