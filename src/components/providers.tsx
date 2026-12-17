"use client";

import * as Tooltip from "@radix-ui/react-tooltip";
import { createContext, useCallback, useContext, useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import { X } from "lucide-react";

type ToastTone = "default" | "success" | "danger";

type ToastInput = {
  title: string;
  description?: string;
  tone?: ToastTone;
};

type ToastRecord = ToastInput & { id: string; tone: ToastTone };

type ToastContextValue = {
  toast: (input: ToastInput) => void;
};

const ToastContext = createContext<ToastContextValue | null>(null);

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) throw new Error("useToast must be used inside ToastProvider");
  return context;
}

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <Tooltip.Provider delayDuration={220} skipDelayDuration={80}>
      <ToastProvider>{children}</ToastProvider>
    </Tooltip.Provider>
  );
}

function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastRecord[]>([]);

  const dismiss = useCallback((id: string) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const toast = useCallback(
    (input: ToastInput) => {
      const id = crypto.randomUUID();
      const record = { ...input, id, tone: input.tone ?? "default" } satisfies ToastRecord;
      setToasts((current) => [...current.slice(-3), record]);
      window.setTimeout(() => dismiss(id), 4200);
    },
    [dismiss],
  );

  const value = useMemo(() => ({ toast }), [toast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        aria-label="Notifications"
        className="pointer-events-none fixed bottom-4 right-4 z-[80] flex w-[min(92vw,380px)] flex-col gap-2"
      >
        {toasts.map((item) => (
          <div
            key={item.id}
            className={cn(
              "pointer-events-auto flex items-start gap-3 border border-ink bg-paper px-3.5 py-3 shadow-[4px_4px_0_0_#161616]",
              item.tone === "success" && "border-ink",
              item.tone === "danger" && "border-coral",
            )}
          >
            <span
              aria-hidden
              className={cn(
                "mt-1 size-2 shrink-0 rounded-full",
                item.tone === "success" && "bg-acid-deep",
                item.tone === "danger" && "bg-coral",
                item.tone === "default" && "bg-ink",
              )}
            />
            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-semibold leading-5">{item.title}</p>
              {item.description ? (
                <p className="mt-0.5 text-[12px] leading-5 text-muted">{item.description}</p>
              ) : null}
            </div>
            <button
              type="button"
              onClick={() => dismiss(item.id)}
              className="rounded-sm p-0.5 text-muted transition-colors hover:text-ink"
              aria-label="Dismiss notification"
            >
              <X className="size-3.5" aria-hidden />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
