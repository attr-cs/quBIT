import Link from "next/link";
import { QubitLogo } from "@/components/brand";
import { UserMenu } from "@/components/app/user-menu";

export function AppHeader({
  user,
}: {
  user: { id: string; name: string; email: string };
}) {
  return (
    <header className="sticky top-0 z-50 border-b border-line bg-paper/90 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-[1280px] items-center justify-between px-5 sm:px-8">
        <div className="flex items-center gap-7">
          <QubitLogo />
          <nav className="hidden items-center gap-5 text-[12.5px] sm:flex">
            <Link
              href="/dashboard"
              className="font-medium text-ink transition-colors hover:text-acid"
            >
              Workspaces
            </Link>
            <Link
              href="/#how"
              className="text-muted transition-colors hover:text-ink"
            >
              How it works
            </Link>
          </nav>
        </div>
        <div className="flex items-center gap-1">
          <UserMenu id={user.id} name={user.name} email={user.email} />
        </div>
      </div>
    </header>
  );
}
