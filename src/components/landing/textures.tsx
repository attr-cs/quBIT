import { useId } from "react";

/**
 * Hairline graph paper. One light line per 32px held at a fixed low alpha,
 * so it reads as texture on a dark ground rather than as pattern blocks.
 */
export function Grain({ className }: { className?: string }) {
  const id = useId();
  return (
    <svg
      className={className}
      width="100%"
      height="100%"
      aria-hidden
      style={{ display: "block" }}
      data-impeccable-ignore="repeated-gradient-grid"
    >
      <defs>
        <pattern id={id} width="32" height="32" patternUnits="userSpaceOnUse">
          <path d="M32 0H0V32" fill="none" stroke="#ffffff" strokeOpacity="0.055" strokeWidth="1" />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#${id})`} />
    </svg>
  );
}

type CrosshatchProps = {
  className?: string;
  spacing?: number;
  opacity?: number;
  color?: string;
};

export function Crosshatch({ className, spacing = 7, opacity = 0.18, color = "currentColor" }: CrosshatchProps) {
  const id = useId();
  return (
    <svg className={className} width="100%" height="100%" aria-hidden style={{ display: "block" }}>
      <defs>
        <pattern
          id={id}
          width={spacing}
          height={spacing}
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(45)"
        >
          <path
            d={`M0 ${spacing / 2} H${spacing}`}
            stroke={color}
            strokeWidth="1"
            opacity={opacity}
          />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#${id})`} />
    </svg>
  );
}
