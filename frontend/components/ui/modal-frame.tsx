"use client";
import type { ReactNode } from "react";

import { useEffect, useRef } from "react";
import { usePassport } from "@/lib/state/passport-provider";
export function ModalFrame({
  children,
  drawer = false,
}: {
  children: ReactNode;
  drawer?: boolean;
}) {
  const ref = useRef<HTMLElement>(null);
  const { closeDialog } = usePassport();
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const old = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    ref.current?.focus();
    return () => {
      document.body.style.overflow = old;
      if (previous?.isConnected) previous.focus();
    };
  }, []);
  return (
    <div
      className={`backdrop ${drawer ? "drawer-backdrop" : ""}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) closeDialog();
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.stopPropagation();
          closeDialog();
        }
        if (e.key === "Tab") {
          const elements = ref.current?.querySelectorAll<HTMLElement>(
            'button:not(:disabled),a,input,select,[tabindex="0"]',
          );
          if (!elements?.length) return;
          const first = elements[0],
            last = elements[elements.length - 1];
          if (
            e.shiftKey &&
            (document.activeElement === first ||
              document.activeElement === ref.current)
          ) {
            e.preventDefault();
            last.focus();
          } else if (!e.shiftKey && document.activeElement === last) {
            e.preventDefault();
            first.focus();
          }
        }
      }}
    >
      <section
        ref={ref}
        className={drawer ? "drawer" : "modal"}
        role="dialog"
        aria-modal="true"
        aria-label={drawer ? "Detail inspection" : "Review action"}
        tabIndex={-1}
      >
        {children}
      </section>
    </div>
  );
}
