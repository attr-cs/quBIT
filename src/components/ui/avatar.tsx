import { cn, colorForId, initials } from "@/lib/utils";

const sizes = {
  xs: "size-5 text-[8px]",
  sm: "size-7 text-[10px]",
  md: "size-9 text-[11px]",
  lg: "size-12 text-[14px]",
} as const;

export function Avatar({
  id,
  name,
  size = "md",
  className,
  ring = false,
}: {
  id: string;
  name: string;
  size?: keyof typeof sizes;
  className?: string;
  ring?: boolean;
}) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full border border-ink/15 font-mono font-semibold tracking-[-0.04em] text-ink",
        ring && "ring-2 ring-paper",
        sizes[size],
        className,
      )}
      style={{ backgroundColor: colorForId(id) }}
      title={name}
      aria-label={name}
    >
      {initials(name)}
    </span>
  );
}

export function AvatarStack({
  people,
  max = 4,
}: {
  people: { id: string; name: string }[];
  max?: number;
}) {
  const visible = people.slice(0, max);
  const extra = people.length - visible.length;
  return (
    <div className="flex items-center -space-x-1.5">
      {visible.map((person) => (
        <Avatar key={person.id} id={person.id} name={person.name} size="sm" ring />
      ))}
      {extra > 0 ? (
        <span className="inline-flex size-7 items-center justify-center rounded-full border border-line-strong bg-paper-deep font-mono text-[10px] text-ink-soft ring-2 ring-paper">
          +{extra}
        </span>
      ) : null}
    </div>
  );
}
