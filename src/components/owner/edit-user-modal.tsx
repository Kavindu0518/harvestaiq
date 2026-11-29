"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Check, Loader2, Lock, ShieldCheck, X } from "lucide-react";
import type { AccountStatus, Role } from "@prisma/client";
import type { AdminDirectoryUser } from "@/lib/admin-users";
import { normalizeSriLankanPhone } from "@/lib/phone";
import { GreenhouseSelector } from "./greenhouse-selector";

type EditableNonOwnerRole = Extract<
  Role,
  "FARM_MANAGER" | "AGRONOMIST" | "GREENHOUSE_TECH" | "BUYER"
>;

const EDITABLE_ROLE_CARDS: readonly {
  value: EditableNonOwnerRole;
  title: string;
  summary: string;
}[] = [
  {
    value: "FARM_MANAGER",
    title: "Farm Manager",
    summary: "Oversees crop cycles, inputs, alerts & bay teams.",
  },
  {
    value: "AGRONOMIST",
    title: "Agronomist",
    summary: "Manages nutrient dosing, scouting & crop health.",
  },
  {
    value: "GREENHOUSE_TECH",
    title: "Greenhouse Tech",
    summary: "Executes daily bay climate & irrigation tasks.",
  },
  {
    value: "BUYER",
    title: "Buyer",
    summary: "Places wholesale harvest orders & tracks lots.",
  },
];

const STATUS_BADGE_STYLES: Record<AccountStatus, string> = {
  ACTIVE:
    "bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/70 dark:text-emerald-300 dark:border-emerald-800",
  PENDING:
    "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/70 dark:text-amber-300 dark:border-amber-800",
  SUSPENDED:
    "bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/70 dark:text-rose-300 dark:border-rose-800",
  INACTIVE:
    "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700",
};

const AVATAR_STYLES: Record<Role, string> = {
  OWNER_ADMIN:
    "bg-emerald-100 text-emerald-800 ring-1 ring-emerald-200 dark:bg-emerald-950 dark:text-emerald-300 dark:ring-emerald-800",
  FARM_MANAGER:
    "bg-blue-100 text-blue-800 ring-1 ring-blue-200 dark:bg-blue-950 dark:text-blue-300 dark:ring-blue-800",
  AGRONOMIST:
    "bg-teal-100 text-teal-800 ring-1 ring-teal-200 dark:bg-teal-950 dark:text-teal-300 dark:ring-teal-800",
  GREENHOUSE_TECH:
    "bg-amber-100 text-amber-800 ring-1 ring-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:ring-amber-800",
  BUYER:
    "bg-purple-100 text-purple-800 ring-1 ring-purple-200 dark:bg-purple-950 dark:text-purple-300 dark:ring-purple-800",
};

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return (parts[0]?.slice(0, 2) || "HQ").toUpperCase();
}

interface EditUserModalProps {
  user: AdminDirectoryUser | null;
  onClose: () => void;
  onUpdated: (user: AdminDirectoryUser) => void;
}

function EditUserDrawerInner({
  user,
  onClose,
  onUpdated,
}: {
  user: AdminDirectoryUser;
  onClose: () => void;
  onUpdated: (user: AdminDirectoryUser) => void;
}) {
  const isOwnerAccount = user.role === "OWNER_ADMIN";

  const [name, setName] = useState(user.name);
  const [phone, setPhone] = useState(user.phone ?? "");
  const [businessName, setBusinessName] = useState(user.businessName ?? "");
  const [role, setRole] = useState<Role>(user.role);
  const [selectedGreenhouses, setSelectedGreenhouses] = useState<string[]>(
    user.assignedGreenhouses
  );
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const closeTimerRef = useRef<number | null>(null);

  const normalizedPhone = useMemo(() => {
    if (!phone.trim()) return null;
    return normalizeSriLankanPhone(phone);
  }, [phone]);

  const phoneInvalid = phone.trim().length > 0 && !normalizedPhone;
  const displayName = name.trim() || user.name;
  const initials = getInitials(displayName);

  const handleClose = useCallback(() => {
    if (submitting) return;
    setDrawerOpen(false);
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
    }
    closeTimerRef.current = window.setTimeout(() => {
      onClose();
    }, 220);
  }, [onClose, submitting]);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const rafId = window.requestAnimationFrame(() => {
      setDrawerOpen(true);
    });

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !submitting) {
        handleClose();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.cancelAnimationFrame(rafId);
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [handleClose, submitting]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    if (!name.trim()) {
      setErrorMessage("Full name is required.");
      return;
    }

    if (phoneInvalid) {
      setErrorMessage(
        "Invalid Sri Lankan phone number. Use 07XXXXXXXX or +947XXXXXXXX."
      );
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch(`/api/admin/users/${user.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          phone: normalizedPhone || null,
          ...(role === "BUYER"
            ? { businessName: businessName.trim() || null }
            : {}),
          ...(!isOwnerAccount ? { role } : {}),
          assignedGreenhouses: selectedGreenhouses,
        }),
      });

      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
        user?: AdminDirectoryUser;
      };

      if (!response.ok || !data.user) {
        setErrorMessage(data.error || "Unable to update user details.");
        return;
      }

      onUpdated(data.user);
    } catch {
      setErrorMessage("Network error occurred while updating user details.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-user-drawer-title"
    >
      {/* Subtle Dimmed Backdrop */}
      <div
        aria-hidden="true"
        onClick={handleClose}
        className={`fixed inset-0 bg-slate-950/40 backdrop-blur-[2px] transition-opacity duration-200 ${
          drawerOpen ? "opacity-100" : "opacity-0"
        }`}
      />

      {/* Right-Edge Slide-Over Drawer */}
      <aside
        className={`fixed inset-y-0 right-0 z-50 flex h-full w-full max-w-md flex-col border-l border-slate-200 bg-white shadow-2xl transition-transform duration-200 ease-out dark:border-slate-800 dark:bg-slate-900 sm:max-w-lg ${
          drawerOpen ? "translate-x-0" : "translate-x-full"
        }`}
      >
        {/* Sticky Drawer Header + Member Summary Strip */}
        <div className="shrink-0 border-b border-emerald-950/[0.08] bg-white px-4 py-4 dark:border-slate-800 dark:bg-slate-900 sm:px-6">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                Account Configuration
              </p>
              <h2
                id="edit-user-drawer-title"
                className="text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100"
              >
                Edit Member Details
              </h2>
            </div>

            <button
              type="button"
              onClick={handleClose}
              disabled={submitting}
              aria-label="Close edit drawer"
              className="flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-xl text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100 cursor-pointer disabled:opacity-50"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          <div className="mt-3 flex items-center justify-between gap-3 rounded-2xl border border-emerald-950/[0.08] bg-[#F8FAF9] p-3 dark:border-slate-800 dark:bg-slate-800/60">
            <div className="flex min-w-0 items-center gap-3">
              <span
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-xs font-bold ${AVATAR_STYLES[role]}`}
                aria-hidden="true"
              >
                {initials}
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-slate-900 dark:text-slate-100">
                  {displayName}
                </p>
                <span className="mt-0.5 inline-flex rounded-md border border-emerald-950/[0.08] bg-white px-2 py-0.5 font-mono text-[11px] font-semibold text-emerald-800 dark:border-slate-700 dark:bg-slate-900 dark:text-emerald-300">
                  {user.userCode}
                </span>
              </div>
            </div>

            <span
              className={`inline-flex shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                STATUS_BADGE_STYLES[user.accountStatus]
              }`}
            >
              {user.accountStatus}
            </span>
          </div>
        </div>

        {/* Scrollable Body + Sticky Footer Form */}
        <form
          onSubmit={handleSubmit}
          className="flex min-h-0 flex-1 flex-col"
          noValidate
        >
          <div className="flex-1 space-y-6 overflow-y-auto overscroll-contain px-4 py-5 sm:px-6">
            {errorMessage ? (
              <div
                role="alert"
                className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900 dark:border-rose-900/60 dark:bg-rose-950/60 dark:text-rose-200"
              >
                {errorMessage}
              </div>
            ) : null}

            {/* Section 1 — Identity & Contact */}
            <section aria-labelledby="drawer-section-identity" className="space-y-4">
              <div className="border-b border-emerald-950/[0.06] pb-2 dark:border-slate-800">
                <h3
                  id="drawer-section-identity"
                  className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
                >
                  Identity &amp; Contact
                </h3>
              </div>

              <div>
                <label
                  htmlFor="edit-user-name"
                  className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300"
                >
                  Full name
                </label>
                <input
                  id="edit-user-name"
                  name="name"
                  type="text"
                  required
                  disabled={submitting}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 disabled:bg-slate-100 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-emerald-500 dark:disabled:bg-slate-800 sm:text-sm"
                />
              </div>

              <div>
                <label
                  htmlFor="edit-user-email"
                  className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300"
                >
                  Email address
                </label>
                <div className="relative flex items-center">
                  <Lock
                    className="pointer-events-none absolute left-3.5 h-4 w-4 text-slate-400 dark:text-slate-500"
                    aria-hidden="true"
                  />
                  <input
                    id="edit-user-email"
                    type="email"
                    readOnly
                    disabled
                    value={user.email}
                    className="w-full min-h-[44px] cursor-not-allowed rounded-xl border border-emerald-950/[0.08] bg-[#F8FAF9] py-2.5 pr-3.5 pl-10 text-base text-slate-600 dark:border-slate-700/80 dark:bg-slate-800/60 dark:text-slate-300 sm:text-sm"
                  />
                </div>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Verified login identifier — cannot be edited directly
                </p>
              </div>

              <div>
                <label
                  htmlFor="edit-user-phone"
                  className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300"
                >
                  Phone number{" "}
                  <span className="text-slate-400 dark:text-slate-500">
                    (optional — clear to remove)
                  </span>
                </label>
                <input
                  id="edit-user-phone"
                  name="phone"
                  type="tel"
                  inputMode="tel"
                  disabled={submitting}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="0771234567 or +94771234567"
                  aria-invalid={phoneInvalid}
                  className={`w-full min-h-[44px] rounded-xl border bg-white px-3.5 py-2.5 text-base text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 disabled:bg-slate-100 dark:bg-slate-800/80 dark:text-slate-100 dark:placeholder:text-slate-500 dark:disabled:bg-slate-800 sm:text-sm ${
                    phoneInvalid
                      ? "border-rose-400 focus:border-rose-500 focus:ring-rose-500/20 dark:border-rose-500"
                      : "border-slate-300 focus:border-emerald-600 focus:ring-emerald-600/20 dark:border-slate-700 dark:focus:border-emerald-500"
                  }`}
                />
                {phoneInvalid ? (
                  <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                    Use 07XXXXXXXX or +947XXXXXXXX.
                  </p>
                ) : normalizedPhone ? (
                  <p className="mt-1 text-xs text-emerald-700 dark:text-emerald-400">
                    Normalized:{" "}
                    <span className="font-mono">{normalizedPhone}</span>
                  </p>
                ) : null}
              </div>

              {role === "BUYER" ? (
                <div>
                  <label
                    htmlFor="edit-user-business"
                    className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300"
                  >
                    Business name{" "}
                    <span className="text-slate-400 dark:text-slate-500">
                      (optional)
                    </span>
                  </label>
                  <input
                    id="edit-user-business"
                    name="businessName"
                    type="text"
                    disabled={submitting}
                    value={businessName}
                    onChange={(e) => setBusinessName(e.target.value)}
                    placeholder="Lanka Fresh Produce (Pvt) Ltd"
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 disabled:bg-slate-100 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-emerald-500 dark:disabled:bg-slate-800 sm:text-sm"
                  />
                </div>
              ) : null}
            </section>

            {/* Section 2 — Role & Greenhouse Scope */}
            <section aria-labelledby="drawer-section-access" className="space-y-4">
              <div className="border-b border-emerald-950/[0.06] pb-2 dark:border-slate-800">
                <h3
                  id="drawer-section-access"
                  className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
                >
                  Role &amp; Greenhouse Scope
                </h3>
              </div>

              <div>
                <span className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300">
                  Assigned role
                </span>

                {isOwnerAccount ? (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 dark:border-emerald-800/80 dark:bg-emerald-950/50">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <ShieldCheck
                          className="h-5 w-5 shrink-0 text-emerald-700 dark:text-emerald-400"
                          aria-hidden="true"
                        />
                        <div>
                          <p className="text-sm font-bold text-emerald-950 dark:text-emerald-100">
                            Owner / Administrator
                          </p>
                          <p className="font-mono text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                            OWNER_ADMIN
                          </p>
                        </div>
                      </div>
                      <Lock
                        className="h-4 w-4 shrink-0 text-emerald-700/70 dark:text-emerald-400/70"
                        aria-hidden="true"
                      />
                    </div>
                    <p className="mt-2 text-xs text-emerald-800/90 dark:text-emerald-200/80">
                      OWNER_ADMIN role is protected and cannot be modified or
                      demoted.
                    </p>
                  </div>
                ) : (
                  <div
                    role="radiogroup"
                    aria-label="Select member role"
                    className="grid grid-cols-1 gap-2.5 sm:grid-cols-2"
                  >
                    {EDITABLE_ROLE_CARDS.map((option) => {
                      const selected = role === option.value;
                      return (
                        <button
                          key={option.value}
                          type="button"
                          role="radio"
                          aria-checked={selected}
                          disabled={submitting}
                          onClick={() => setRole(option.value)}
                          className={`flex min-h-[44px] flex-col justify-between rounded-xl border p-3 text-left transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 cursor-pointer disabled:cursor-not-allowed disabled:opacity-60 ${
                            selected
                              ? "border-emerald-600 bg-emerald-500/[0.08] ring-1 ring-emerald-600/30 dark:border-emerald-500 dark:bg-emerald-500/15"
                              : "border-emerald-950/[0.08] bg-[#F8FAF9] hover:border-emerald-600/40 hover:bg-white dark:border-slate-700/80 dark:bg-slate-800/60 dark:hover:border-slate-600 dark:hover:bg-slate-800"
                          }`}
                        >
                          <div className="flex w-full items-center justify-between gap-2">
                            <span
                              className={`text-sm font-bold ${
                                selected
                                  ? "text-emerald-900 dark:text-emerald-200"
                                  : "text-slate-900 dark:text-slate-100"
                              }`}
                            >
                              {option.title}
                            </span>
                            <span
                              aria-hidden="true"
                              className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                                selected
                                  ? "border-emerald-600 bg-emerald-600 text-white dark:border-emerald-500 dark:bg-emerald-500"
                                  : "border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-900"
                              }`}
                            >
                              {selected ? <Check className="h-3 w-3" /> : null}
                            </span>
                          </div>
                          <p className="mt-1 text-xs leading-snug text-slate-500 dark:text-slate-400">
                            {option.summary}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <GreenhouseSelector
                selectedGreenhouses={selectedGreenhouses}
                onChange={setSelectedGreenhouses}
                disabled={submitting}
              />
            </section>
          </div>

          {/* Sticky Footer */}
          <div className="shrink-0 flex flex-col-reverse gap-2.5 border-t border-emerald-950/[0.08] bg-white/95 px-4 py-3 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95 sm:flex-row sm:justify-end sm:px-6 sm:py-4">
            <button
              type="button"
              onClick={handleClose}
              disabled={submitting}
              className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-emerald-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting ? (
                <>
                  <Loader2
                    className="h-4 w-4 animate-spin"
                    aria-hidden="true"
                  />
                  <span>Saving Changes...</span>
                </>
              ) : (
                <span>Save Changes</span>
              )}
            </button>
          </div>
        </form>
      </aside>
    </div>
  );
}

export function EditUserModal({
  user,
  onClose,
  onUpdated,
}: EditUserModalProps) {
  if (!user) {
    return null;
  }

  return (
    <EditUserDrawerInner
      key={user.id}
      user={user}
      onClose={onClose}
      onUpdated={onUpdated}
    />
  );
}
