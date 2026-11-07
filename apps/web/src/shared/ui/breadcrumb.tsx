import Link from "next/link";
import { Fragment } from "react";

import { sharedCopy } from "./copy";

export interface BreadcrumbItem {
  label: string;
  href?: string;
}

export function Breadcrumb({ items }: { items: readonly BreadcrumbItem[] }) {
  return (
    <nav aria-label={sharedCopy.breadcrumbLabel}>
      <ol className="m-0 flex list-none flex-wrap items-center gap-2 p-0 text-sm text-text-muted">
        {items.map((item, index) => {
          const isLast = index === items.length - 1;
          return (
            <Fragment key={`${index}-${item.label}`}>
              {index > 0 && (
                <li aria-hidden="true" className="text-text-subtle">
                  /
                </li>
              )}
              <li>
                {isLast || !item.href ? (
                  <span
                    aria-current={isLast ? "page" : undefined}
                    className={isLast ? "font-medium text-text" : undefined}
                  >
                    {item.label}
                  </span>
                ) : (
                  <Link href={item.href} className="text-text-muted no-underline hover:text-text">
                    {item.label}
                  </Link>
                )}
              </li>
            </Fragment>
          );
        })}
      </ol>
    </nav>
  );
}
