import { cn } from "@/lib/utils";

const variants = {
  primary:
    "border-acid bg-acid text-[#0c0f0d] hover:bg-[#d9ff5f] hover:border-[#d9ff5f] active:translate-y-px",
  acid:
    "border-acid bg-acid text-[#0c0f0d] hover:bg-[#d9ff5f] hover:border-[#d9ff5f] active:translate-y-px",
  outline:
    "border-line-strong bg-transparent text-ink hover:border-ink-soft hover:bg-paper-deep active:translate-y-px",
  ghost: "border-transparent bg-transparent text-ink-soft hover:bg-paper-deep hover:text-ink",
  danger:
    "border-coral bg-coral text-[#0c0f0d] hover:bg-[#ff8d74] hover:border-[#ff8d74] active:translate-y-px",
} as const;

const sizes = {
  sm: "h-8 px-3 text-[12px]",
  md: "h-10 px-4 text-[13px]",
  lg: "h-11 px-5 text-[14px]",
  icon: "size-9 p-0",
} as const;

export type ButtonVariant = keyof typeof variants;
export type ButtonSize = keyof typeof sizes;

export function buttonStyles({
  variant = "primary",
  size = "md",
  className,
}: {
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
} = {}) {
  return cn(
    "inline-flex shrink-0 items-center justify-center gap-2 rounded-[7px] border font-medium tracking-[-0.01em] transition-[background-color,border-color,color,transform] duration-150 disabled:pointer-events-none disabled:opacity-45",
    variants[variant],
    sizes[size],
    className,
  );
}

export function Button({
  variant = "primary",
  size = "md",
  className,
  type = "button",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
}) {
  return (
    <button
      type={type}
      className={buttonStyles({ variant, size, className })}
      {...props}
    />
  );
}
