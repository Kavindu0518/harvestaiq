"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { createPortal } from "react-dom";
import {
  CheckCircle2,
  FolderKanban,
  MoreHorizontal,
  Pencil,
  PowerOff,
  Wrench,
} from "lucide-react";
import type { GreenhouseStatus, SerializedGreenhouse } from "@/lib/greenhouses";

interface GreenhouseActionsProps {
  greenhouse: SerializedGreenhouse;
  detailsHref: string;
  updatingId: string | null;
  compact?: boolean;
  onEdit: (greenhouse: SerializedGreenhouse) => void;
  onChangeStatus: (
    greenhouse: SerializedGreenhouse,
    nextStatus: GreenhouseStatus
  ) => void;
}

export function GreenhouseActions({
  greenhouse,
  detailsHref,
  updatingId,
  compact = false,
  onEdit,
  onChangeStatus,
}: GreenhouseActionsProps) {
  const isUpdating = updatingId === greenhouse.id;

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
      const menuWidth = 212;
      const estimatedHeight = 212;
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
        disabled={isUpdating}
        onClick={toggleMenu}
        aria-haspopup="menu"
        aria-expanded={menuOpen}
        aria-label={`Manage actions for ${greenhouse.name}`}
        className={
          compact
            ? "inline-flex h-8 w-8 items-center justify-center rounded-lg border border-transparent text-slate-500 transition-colors hover:border-slate-200 hover:bg-slate-100 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 dark:text-slate-400 dark:hover:border-slate-700 dark:hover:bg-slate-800 dark:hover:text-white cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
            : "inline-flex h-[44px] w-[44px] items-center justify-center rounded-xl border border-emerald-950/[0.08] bg-[#F8FAF9] text-slate-600 shadow-2xs transition-colors hover:border-slate-300 hover:bg-emerald-50/70 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-slate-600 dark:hover:bg-slate-700 dark:hover:text-white cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
        }
      >
        <MoreHorizontal
          className={compact ? "h-4 w-4" : "h-5 w-5"}
          aria-hidden="true"
        />
      </button>

      {menuOpen && menuCoords && typeof document !== "undefined"
        ? createPortal(
            <div
              ref={menuRef}
              role="menu"
              aria-label={`Actions for ${greenhouse.name}`}
              style={{ top: menuCoords.top, left: menuCoords.left }}
              className="fixed z-50 w-[212px] rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl ring-1 ring-slate-900/5 dark:border-slate-700 dark:bg-slate-900 dark:ring-white/10"
            >
              <Link
                href={detailsHref}
                role="menuitem"
                onClick={() => setMenuOpen(false)}
                className="flex min-h-[44px] w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-semibold text-emerald-800 hover:bg-emerald-50 dark:text-emerald-300 dark:hover:bg-emerald-950/60"
              >
                <FolderKanban
                  className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400"
                  aria-hidden="true"
                />
                <span>Manage Cycles</span>
              </Link>

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  onEdit(greenhouse);
                }}
                className="flex min-h-[44px] w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-semibold text-slate-800 hover:bg-slate-100 dark:text-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Pencil
                  className="h-4 w-4 shrink-0 text-slate-500 dark:text-slate-400"
                  aria-hidden="true"
                />
                <span>Edit Greenhouse</span>
              </button>

              <div
                role="separator"
                className="my-1 border-t border-slate-100 dark:border-slate-800"
              />

              {greenhouse.status !== "ACTIVE" ? (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onChangeStatus(greenhouse, "ACTIVE");
                  }}
                  className="flex min-h-[44px] w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-semibold text-emerald-800 hover:bg-emerald-50 dark:text-emerald-300 dark:hover:bg-emerald-950/60 cursor-pointer"
                >
                  <CheckCircle2
                    className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400"
                    aria-hidden="true"
                  />
                  <span>Set Active</span>
                </button>
              ) : null}

              {greenhouse.status !== "MAINTENANCE" ? (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onChangeStatus(greenhouse, "MAINTENANCE");
                  }}
                  className="flex min-h-[44px] w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-semibold text-amber-800 hover:bg-amber-50 dark:text-amber-300 dark:hover:bg-amber-950/60 cursor-pointer"
                >
                  <Wrench
                    className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400"
                    aria-hidden="true"
                  />
                  <span>Set Maintenance</span>
                </button>
              ) : null}

              {greenhouse.status !== "INACTIVE" ? (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onChangeStatus(greenhouse, "INACTIVE");
                  }}
                  className="flex min-h-[44px] w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <PowerOff
                    className="h-4 w-4 shrink-0 text-slate-500 dark:text-slate-400"
                    aria-hidden="true"
                  />
                  <span>Set Inactive</span>
                </button>
              ) : null}
            </div>,
            document.body
          )
        : null}
    </div>
  );
}
