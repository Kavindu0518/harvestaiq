"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { MoreHorizontal, type LucideIcon } from "lucide-react";

export interface TableActionMenuItem {
  key: string;
  label: string;
  icon: LucideIcon;
  onClick: () => void;
  tone?: "default" | "emerald" | "amber" | "danger";
  disabled?: boolean;
  disabledHint?: string;
  dividerBefore?: boolean;
}

interface TableActionMenuProps {
  label: string;
  items: readonly TableActionMenuItem[];
  disabled?: boolean;
}

const TONE_ITEM_CLASSES: Record<
  NonNullable<TableActionMenuItem["tone"]>,
  { button: string; icon: string }
> = {
  default: {
    button:
      "text-slate-800 hover:bg-slate-100/90 dark:text-slate-100 dark:hover:bg-slate-800",
    icon: "text-emerald-600 dark:text-emerald-400",
  },
  emerald: {
    button:
      "text-emerald-800 hover:bg-emerald-50 dark:text-emerald-300 dark:hover:bg-emerald-950/60",
    icon: "text-emerald-600 dark:text-emerald-400",
  },
  amber: {
    button:
      "text-amber-800 hover:bg-amber-50 dark:text-amber-300 dark:hover:bg-amber-950/60",
    icon: "text-amber-600 dark:text-amber-400",
  },
  danger: {
    button:
      "text-rose-700 hover:bg-rose-50 dark:text-rose-300 dark:hover:bg-rose-950/60",
    icon: "text-rose-600 dark:text-rose-400",
  },
};

export function TableActionMenu({
  label,
  items,
  disabled = false,
}: TableActionMenuProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuCoords, setMenuCoords] = useState<{
    top: number;
    left: number;
  } | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;

    function handleOutsidePointerDown(event: PointerEvent) {
      const target = event.target as Node;
      if (
        menuRef.current?.contains(target) ||
        buttonRef.current?.contains(target)
      ) {
        return;
      }
      setMenuOpen(false);
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMenuOpen(false);
        buttonRef.current?.focus();
      }
    }

    function handleScrollOrResize(event: Event) {
      const target = event.target;
      if (
        target instanceof Node &&
        menuRef.current &&
        menuRef.current.contains(target)
      ) {
        return;
      }
      setMenuOpen(false);
    }

    document.addEventListener("pointerdown", handleOutsidePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("scroll", handleScrollOrResize, true);
    window.addEventListener("resize", handleScrollOrResize);

    return () => {
      document.removeEventListener("pointerdown", handleOutsidePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("scroll", handleScrollOrResize, true);
      window.removeEventListener("resize", handleScrollOrResize);
    };
  }, [menuOpen]);

  function toggleMenu() {
    if (menuOpen) {
      setMenuOpen(false);
      return;
    }

    const rect = buttonRef.current?.getBoundingClientRect();
    if (rect) {
      const menuWidth = 208; // w-52
      const estimatedHeight = Math.min(280, Math.max(96, items.length * 48 + 20));
      const openUpward = rect.bottom + estimatedHeight > window.innerHeight - 16;
      const top = openUpward
        ? Math.max(12, rect.top - estimatedHeight - 6)
        : Math.min(rect.bottom + 6, window.innerHeight - estimatedHeight - 12);
      const left = Math.max(
        12,
        Math.min(rect.right - menuWidth, window.innerWidth - menuWidth - 12)
      );
      setMenuCoords({ top, left });
    }

    setMenuOpen(true);
  }

  return (
    <div className="relative inline-flex items-center">
      <button
        ref={buttonRef}
        type="button"
        disabled={disabled}
        onClick={toggleMenu}
        aria-haspopup="menu"
        aria-expanded={menuOpen}
        aria-label={`Manage actions for ${label}`}
        className={`inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-transparent transition-colors focus:outline-none focus-visible:bg-slate-100 focus-visible:text-slate-800 focus-visible:ring-2 focus-visible:ring-emerald-600 disabled:cursor-not-allowed disabled:opacity-60 dark:focus-visible:bg-slate-800 dark:focus-visible:text-slate-200 md:min-h-[36px] md:min-w-[36px] cursor-pointer ${
          menuOpen
            ? "bg-slate-100 text-slate-900 dark:bg-slate-800 dark:text-white"
            : "bg-transparent text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
        }`}
      >
        <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
      </button>

      {menuOpen && menuCoords && typeof document !== "undefined"
        ? createPortal(
            <div
              ref={menuRef}
              role="menu"
              aria-label={`Actions for ${label}`}
              style={{ top: menuCoords.top, left: menuCoords.left }}
              className="fixed z-50 w-52 rounded-2xl border border-slate-200/80 bg-white/95 px-1.5 py-1.5 shadow-[0_12px_32px_-4px_rgba(15,23,42,0.14)] backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/95"
            >
              {items.map((item, idx) => {
                const Icon = item.icon;
                const tone = item.tone ?? "default";
                const toneClasses = TONE_ITEM_CLASSES[tone];
                const showDivider =
                  idx > 0 &&
                  (item.dividerBefore ||
                    (tone === "danger" && items[idx - 1]?.tone !== "danger"));

                return (
                  <div key={item.key}>
                    {showDivider ? (
                      <div
                        role="separator"
                        className="my-1 border-t border-slate-100 dark:border-slate-800"
                      />
                    ) : null}
                    <button
                      type="button"
                      role="menuitem"
                      disabled={item.disabled}
                      title={item.disabled ? item.disabledHint : undefined}
                      onClick={() => {
                        if (item.disabled) return;
                        setMenuOpen(false);
                        item.onClick();
                      }}
                      className={`flex min-h-[44px] w-full items-start gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-45 md:min-h-[38px] cursor-pointer ${toneClasses.button}`}
                    >
                      <Icon
                        className={`mt-0.5 h-4 w-4 shrink-0 ${toneClasses.icon}`}
                        aria-hidden="true"
                      />
                      <span className="flex min-w-0 flex-col">
                        <span className="truncate">{item.label}</span>
                        {item.disabled && item.disabledHint ? (
                          <span className="text-[10px] font-normal leading-tight text-slate-500 dark:text-slate-400">
                            {item.disabledHint}
                          </span>
                        ) : null}
                      </span>
                    </button>
                  </div>
                );
              })}
            </div>,
            document.body
          )
        : null}
    </div>
  );
}
