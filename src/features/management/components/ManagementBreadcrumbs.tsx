import React from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";

export interface BreadcrumbItem {
  label: string;
  href?: string;
}

export function ManagementBreadcrumbs({ items }: { items: BreadcrumbItem[] }) {
  return (
    <nav aria-label="Breadcrumb" className="mb-2">
      <ol className="flex flex-wrap items-center gap-1.5 font-sans text-xs text-zinc-500">
        <li>
          <Link
            href="/management/dashboard"
            className="font-medium hover:text-zinc-900"
          >
            Console
          </Link>
        </li>
        {items.map((item, idx) => (
          <React.Fragment key={`${item.label}-${idx}`}>
            <li aria-hidden="true">
              <ChevronRight className="h-3.5 w-3.5 text-zinc-400" />
            </li>
            <li>
              {item.href ? (
                <Link
                  href={item.href}
                  className="font-medium hover:text-zinc-900"
                >
                  {item.label}
                </Link>
              ) : (
                <span className="font-semibold text-zinc-900">{item.label}</span>
              )}
            </li>
          </React.Fragment>
        ))}
      </ol>
    </nav>
  );
}
