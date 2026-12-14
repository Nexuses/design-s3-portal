import Link from "next/link";
import type { BreadcrumbItem } from "@/lib/types";

type BreadcrumbsProps = {
  items: BreadcrumbItem[];
};

export function Breadcrumbs({ items }: BreadcrumbsProps) {
  return (
    <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1 text-sm">
      {items.map((item, index) => {
        const isLast = index === items.length - 1;
        return (
          <span key={`${item.href}-${item.id ?? "root"}`} className="flex items-center gap-1">
            {index > 0 ? (
              <span className="text-[var(--ink-muted)]">/</span>
            ) : null}
            {isLast ? (
              <span className="font-semibold text-[var(--ink)]">{item.name}</span>
            ) : (
              <Link
                href={item.href}
                className="text-[var(--ink-muted)] hover:text-[var(--accent)]"
              >
                {item.name}
              </Link>
            )}
          </span>
        );
      })}
    </nav>
  );
}
