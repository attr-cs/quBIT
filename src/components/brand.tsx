import Image from "next/image";
import Link from "next/link";
import { cn } from "@/lib/utils";

/** App mark: the supplied chrome Q logo seated on a dark plate. */
export function QubitMark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex size-8 shrink-0 items-center justify-center rounded-[9px] bg-[#0c0f0d] p-1 ring-1 ring-inset ring-[#2b322b]",
        className,
      )}
      aria-hidden
    >
      <Image
        src="/logo.png"
        alt=""
        width={1230}
        height={1278}
        priority
        className="size-full object-contain"
      />
    </span>
  );
}

/** Wordmark: tracked slightly tight, sitting on the mark's optical centre. */
export function QubitWordmark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 76 24"
      role="img"
      aria-label="Qubit"
      className={cn("h-[19px] w-auto fill-current", className)}
    >
      <text
        x="0"
        y="18.5"
        fontFamily='"Bricolage Grotesque", ui-sans-serif, sans-serif'
        fontSize="24"
        fontWeight="600"
        letterSpacing="-1.2"
      >
        Qubit
      </text>
    </svg>
  );
}

export function QubitLogo({
  className,
  href = "/",
}: {
  className?: string;
  href?: string;
}) {
  return (
    <Link
      href={href}
      className={cn("inline-flex items-center gap-2.5 text-current", className)}
      aria-label="Qubit home"
    >
      <QubitMark />
      <QubitWordmark />
    </Link>
  );
}
