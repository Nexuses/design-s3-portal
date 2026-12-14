import { Suspense } from "react";
import Link from "next/link";
import { AdminSidebar } from "@/components/admin/sidebar";
import { BrandLogo } from "@/components/brand-logo";

function SidebarFallback() {
  return (
    <>
      <header className="sticky top-0 z-40 flex h-14 items-center gap-3 border-b border-[var(--line)] bg-white px-4 lg:hidden">
        <div className="h-10 w-10 animate-pulse rounded-xl bg-[var(--surface-muted)]" />
        <BrandLogo width={120} height={30} priority />
      </header>
      <aside className="sticky top-0 hidden h-screen w-[240px] shrink-0 flex-col overflow-hidden border-r border-[var(--line)] bg-[var(--sidebar)] px-4 py-5 lg:flex">
        <Link href="/admin/dashboard" className="mb-8 px-2">
          <BrandLogo width={148} height={36} priority />
        </Link>
        <div className="flex flex-1 flex-col gap-2">
          <div className="h-10 animate-pulse rounded-xl bg-[var(--surface-muted)]" />
          <div className="h-10 animate-pulse rounded-xl bg-[var(--surface-muted)]" />
        </div>
      </aside>
    </>
  );
}

export default function AdminAppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-[var(--surface)] lg:flex-row">
      <Suspense fallback={<SidebarFallback />}>
        <AdminSidebar />
      </Suspense>
      <div className="min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain">
        {children}
      </div>
    </div>
  );
}
