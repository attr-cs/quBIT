"use client";

import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LogOut, LayoutGrid, UserRound } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import { Avatar } from "@/components/ui/avatar";

export function UserMenu({ id, name, email }: { id: string; name: string; email: string }) {
  const router = useRouter();

  async function signOut() {
    await authClient.signOut();
    router.push("/");
    router.refresh();
  }

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button
          type="button"
          className="inline-flex items-center gap-2 rounded-full border border-transparent p-0.5 transition-colors hover:border-line-strong"
          aria-label="Account menu"
        >
          <Avatar id={id} name={name} size="sm" />
          <span className="hidden text-[12px] font-medium text-ink-soft sm:inline">{name.split(" ")[0]}</span>
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={8}
          className="z-[60] w-56 border border-ink bg-paper p-1.5 shadow-[4px_4px_0_0_#161616]"
        >
          <div className="border-b border-line px-2.5 pb-2.5 pt-1.5">
            <p className="truncate text-[13px] font-medium">{name}</p>
            <p className="truncate text-[11px] text-muted">{email}</p>
          </div>
          <div className="pt-1">
            <DropdownMenu.Item asChild>
              <Link
                href="/dashboard"
                className="flex cursor-pointer items-center gap-2 rounded-[4px] px-2.5 py-2 text-[12px] text-ink-soft outline-none data-[highlighted]:bg-paper-deep data-[highlighted]:text-ink"
              >
                <LayoutGrid className="size-3.5" aria-hidden />
                Workspaces
              </Link>
            </DropdownMenu.Item>
            <DropdownMenu.Item
              className="flex cursor-default items-center gap-2 rounded-[4px] px-2.5 py-2 text-[12px] text-muted outline-none"
              disabled
            >
              <UserRound className="size-3.5" aria-hidden />
              Account settings
              <span className="ml-auto font-mono text-[8px] uppercase tracking-[0.08em]">soon</span>
            </DropdownMenu.Item>
            <DropdownMenu.Separator className="my-1 h-px bg-line" />
            <DropdownMenu.Item
              onSelect={() => void signOut()}
              className="flex cursor-pointer items-center gap-2 rounded-[4px] px-2.5 py-2 text-[12px] text-[#a33a26] outline-none data-[highlighted]:bg-[#fbece8]"
            >
              <LogOut className="size-3.5" aria-hidden />
              Sign out
            </DropdownMenu.Item>
          </div>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
