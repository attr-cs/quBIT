import { cn } from "@/lib/utils";

export function Field({
  label,
  htmlFor,
  hint,
  error,
  children,
  className,
}: {
  label: string;
  htmlFor: string;
  hint?: string;
  error?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <div className="flex items-baseline justify-between gap-3">
        <label
          htmlFor={htmlFor}
          className="text-[11px] font-medium uppercase tracking-[0.12em] text-ink-soft"
        >
          {label}
        </label>
        {hint ? <span className="text-[11px] text-muted">{hint}</span> : null}
      </div>
      {children}
      {error ? (
        <p id={`${htmlFor}-error`} className="text-[12px] leading-5 text-[#b53b26]">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function Input({
  className,
  invalid,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean }) {
  return (
    <input
      aria-invalid={invalid || undefined}
      className={cn(
        "h-10 w-full rounded-[7px] border border-line-strong bg-[#151a16] px-3 text-[14px] text-ink shadow-[0_1px_0_rgba(22,22,22,0.04)] transition-colors duration-150 placeholder:text-muted hover:border-ink/50 focus:border-cobalt focus:outline-none focus:ring-2 focus:ring-cobalt/15 disabled:cursor-not-allowed disabled:opacity-60",
        invalid && "border-[#c94a33] focus:border-[#c94a33] focus:ring-[#c94a33]/15",
        className,
      )}
      {...props}
    />
  );
}

export function Textarea({
  className,
  invalid,
  ...props
}: React.TextareaHTMLAttributes<HTMLTextAreaElement> & { invalid?: boolean }) {
  return (
    <textarea
      aria-invalid={invalid || undefined}
      className={cn(
        "w-full resize-none rounded-[7px] border border-line-strong bg-[#151a16] px-3 py-2.5 text-[14px] leading-6 text-ink transition-colors placeholder:text-muted hover:border-ink/50 focus:border-cobalt focus:outline-none focus:ring-2 focus:ring-cobalt/15",
        invalid && "border-[#c94a33]",
        className,
      )}
      {...props}
    />
  );
}
