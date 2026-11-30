"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Search } from "lucide-react";
import { toast } from "sonner";
import type { AccountStatus, Role } from "@prisma/client";
import type { AdminDirectoryUser } from "@/lib/admin-users";
import { computeUserDirectoryKpis } from "@/lib/admin-users";
import { UserKpiCards } from "./user-kpi-cards";
import { CreateStaffModal } from "./create-staff-modal";
import { EditUserModal } from "./edit-user-modal";
import { PageHeroBanner } from "@/components/ui/page-hero-banner";
import {
  UserStatusActions,
  type ManageableStatus,
} from "./user-status-actions";

type RoleFilter = "ALL" | Role;
type StatusFilter = "ALL" | AccountStatus;
type GreenhouseFilter = "ALL_FILTER" | string;

const ROLE_OPTIONS: readonly { value: RoleFilter; label: string }[] = [
  { value: "ALL", label: "All Roles" },
  { value: "OWNER_ADMIN", label: "Owner Admin" },
  { value: "FARM_MANAGER", label: "Farm Manager" },
  { value: "AGRONOMIST", label: "Agronomist" },
  { value: "GREENHOUSE_TECH", label: "Greenhouse Tech" },
  { value: "BUYER", label: "Buyer" },
];

const STATUS_OPTIONS: readonly { value: StatusFilter; label: string }[] = [
  { value: "ALL", label: "ALL" },
  { value: "PENDING", label: "PENDING" },
  { value: "ACTIVE", label: "ACTIVE" },
  { value: "SUSPENDED", label: "SUSPENDED" },
  { value: "INACTIVE", label: "INACTIVE" },
];

const DEFAULT_GREENHOUSES = ["ALL", "GH-01", "GH-02", "GH-03", "GH-04"];

const ROLE_BADGE_STYLES: Record<
  Role,
  { label: string; badgeClass: string; avatarClass: string }
> = {
  OWNER_ADMIN: {
    label: "Owner Admin",
    badgeClass:
      "bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/70 dark:text-emerald-300 dark:border-emerald-800",
    avatarClass:
      "bg-emerald-100 text-emerald-800 ring-1 ring-emerald-200 dark:bg-emerald-950 dark:text-emerald-300 dark:ring-emerald-800",
  },
  FARM_MANAGER: {
    label: "Farm Manager",
    badgeClass:
      "bg-blue-50 text-blue-800 border-blue-200 dark:bg-blue-950/70 dark:text-blue-300 dark:border-blue-800",
    avatarClass:
      "bg-blue-100 text-blue-800 ring-1 ring-blue-200 dark:bg-blue-950 dark:text-blue-300 dark:ring-blue-800",
  },
  AGRONOMIST: {
    label: "Agronomist",
    badgeClass:
      "bg-teal-50 text-teal-800 border-teal-200 dark:bg-teal-950/70 dark:text-teal-300 dark:border-teal-800",
    avatarClass:
      "bg-teal-100 text-teal-800 ring-1 ring-teal-200 dark:bg-teal-950 dark:text-teal-300 dark:ring-teal-800",
  },
  GREENHOUSE_TECH: {
    label: "Greenhouse Tech",
    badgeClass:
      "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/70 dark:text-amber-300 dark:border-amber-800",
    avatarClass:
      "bg-amber-100 text-amber-800 ring-1 ring-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:ring-amber-800",
  },
  BUYER: {
    label: "Buyer",
    badgeClass:
      "bg-purple-50 text-purple-800 border-purple-200 dark:bg-purple-950/70 dark:text-purple-300 dark:border-purple-800",
    avatarClass:
      "bg-purple-100 text-purple-800 ring-1 ring-purple-200 dark:bg-purple-950 dark:text-purple-300 dark:ring-purple-800",
  },
};

const STATUS_BADGE_STYLES: Record<
  AccountStatus,
  { label: string; className: string }
> = {
  ACTIVE: {
    label: "ACTIVE",
    className:
      "bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/70 dark:text-emerald-300 dark:border-emerald-800",
  },
  PENDING: {
    label: "PENDING",
    className:
      "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/70 dark:text-amber-300 dark:border-amber-800",
  },
  SUSPENDED: {
    label: "SUSPENDED",
    className:
      "bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/70 dark:text-rose-300 dark:border-rose-800",
  },
  INACTIVE: {
    label: "INACTIVE",
    className:
      "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700",
  },
};

const DATE_FORMATTER = new Intl.DateTimeFormat("en-US", {
  year: "numeric",
  month: "short",
  day: "numeric",
  timeZone: "Asia/Colombo",
});

function formatDate(iso: string | null): string {
  if (!iso) return "Never";
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return "—";
  return DATE_FORMATTER.format(parsed);
}

function getUserInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return (parts[0]?.slice(0, 2) || "HQ").toUpperCase();
}

function GreenhouseTags({ greenhouses }: { greenhouses: string[] }) {
  if (greenhouses.length === 0) {
    return (
      <span className="text-[11px] text-slate-400 dark:text-slate-500">
        None
      </span>
    );
  }

  return (
    <div className="flex flex-wrap gap-1">
      {greenhouses.map((gh) => (
        <span
          key={gh}
          className="inline-flex items-center rounded-md border border-emerald-950/[0.08] bg-[#F8FAF9] px-1.5 py-0.5 text-[11px] font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
        >
          {gh}
        </span>
      ))}
    </div>
  );
}

function EmailVerifiedBadge({ verified }: { verified: boolean }) {
  return verified ? (
    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-200/80 dark:bg-emerald-950/70 dark:text-emerald-300 dark:ring-emerald-800">
      <span aria-hidden="true">✓</span>
      <span>Verified</span>
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700 ring-1 ring-amber-200/80 dark:bg-amber-950/70 dark:text-amber-300 dark:ring-amber-800">
      <span aria-hidden="true">•</span>
      <span>Unverified</span>
    </span>
  );
}

interface UserDirectoryClientProps {
  initialUsers: AdminDirectoryUser[];
  currentUserId: string;
  initialOpenCreateModal?: boolean;
}

export function UserDirectoryClient({
  initialUsers,
  currentUserId,
  initialOpenCreateModal = false,
}: UserDirectoryClientProps) {
  const router = useRouter();

  const [users, setUsers] = useState<AdminDirectoryUser[]>(initialUsers);
  const [searchQuery, setSearchQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState<RoleFilter>("ALL");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [greenhouseFilter, setGreenhouseFilter] =
    useState<GreenhouseFilter>("ALL_FILTER");

  const [createModalOpen, setCreateModalOpen] = useState(
    initialOpenCreateModal
  );
  const [editingUser, setEditingUser] = useState<AdminDirectoryUser | null>(
    null
  );

  const [pendingStatusAction, setPendingStatusAction] = useState<{
    user: AdminDirectoryUser;
    nextStatus: ManageableStatus;
  } | null>(null);
  const [updatingUserId, setUpdatingUserId] = useState<string | null>(null);

  const kpis = useMemo(() => computeUserDirectoryKpis(users), [users]);

  const greenhouseOptions = useMemo(() => {
    const unique = new Set<string>(DEFAULT_GREENHOUSES);
    for (const user of users) {
      for (const gh of user.assignedGreenhouses) {
        if (gh.trim()) unique.add(gh.trim());
      }
    }
    return Array.from(unique);
  }, [users]);

  const filteredUsers = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    return users.filter((user) => {
      if (roleFilter !== "ALL" && user.role !== roleFilter) {
        return false;
      }

      if (statusFilter !== "ALL" && user.accountStatus !== statusFilter) {
        return false;
      }

      if (greenhouseFilter !== "ALL_FILTER") {
        if (!user.assignedGreenhouses.includes(greenhouseFilter)) {
          return false;
        }
      }

      if (query.length > 0) {
        const matchesName = user.name.toLowerCase().includes(query);
        const matchesEmail = user.email.toLowerCase().includes(query);
        const matchesCode = user.userCode.toLowerCase().includes(query);
        if (!matchesName && !matchesEmail && !matchesCode) {
          return false;
        }
      }

      return true;
    });
  }, [users, roleFilter, searchQuery, statusFilter, greenhouseFilter]);

  const hasActiveFilters =
    searchQuery.trim().length > 0 ||
    roleFilter !== "ALL" ||
    statusFilter !== "ALL" ||
    greenhouseFilter !== "ALL_FILTER";

  function clearFilters() {
    setSearchQuery("");
    setRoleFilter("ALL");
    setStatusFilter("ALL");
    setGreenhouseFilter("ALL_FILTER");
  }

  function handleStaffCreated(createdUser: AdminDirectoryUser) {
    setUsers((prev) => [createdUser, ...prev]);
    setCreateModalOpen(false);
    toast.success("Staff Account Provisioned", {
      description: `${createdUser.name} (${createdUser.userCode}) — verification email dispatched.`,
    });
    router.refresh();
  }

  function handleUserUpdated(updatedUser: AdminDirectoryUser) {
    setUsers((prev) =>
      prev.map((item) => (item.id === updatedUser.id ? updatedUser : item))
    );
    setEditingUser(null);
    toast.success("Profile & Access Updated", {
      description: `Updated profile & access scope for ${updatedUser.name} (${updatedUser.userCode}).`,
    });
    router.refresh();
  }

  async function executeStatusUpdate(
    targetUser: AdminDirectoryUser,
    nextStatus: ManageableStatus
  ) {
    setUpdatingUserId(targetUser.id);

    try {
      const response = await fetch(`/api/admin/users/${targetUser.id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          accountStatus: nextStatus,
          isActive: nextStatus === "ACTIVE",
        }),
      });

      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
        user?: {
          id: string;
          accountStatus: AccountStatus;
          isActive: boolean;
        };
      };

      if (!response.ok || !data.user) {
        toast.error("Status Update Failed", {
          description: data.error || "Unable to update account status.",
        });
        return;
      }

      setUsers((prev) =>
        prev.map((item) =>
          item.id === targetUser.id
            ? {
              ...item,
              accountStatus: data.user!.accountStatus,
              isActive: data.user!.isActive,
            }
            : item
        )
      );

      toast.success("Account Status Updated", {
        description: `${targetUser.name} (${targetUser.userCode}) is now ${data.user.accountStatus}.`,
      });
      setPendingStatusAction(null);
      router.refresh();
    } catch {
      toast.error("Network Error", {
        description: "Unable to update user status right now. Please try again.",
      });
    } finally {
      setUpdatingUserId(null);
    }
  }

  function handleRequestStatusChange(
    targetUser: AdminDirectoryUser,
    nextStatus: ManageableStatus
  ) {
    if (nextStatus === "SUSPENDED" || nextStatus === "INACTIVE") {
      setPendingStatusAction({ user: targetUser, nextStatus });
      return;
    }

    void executeStatusUpdate(targetUser, nextStatus);
  }

  return (
    <div className="space-y-4">
      <PageHeroBanner
        eyebrow="OWNER ADMINISTRATION"
        title="Staff & User Directory"
        description="Search, filter, provision staff accounts, and manage user access statuses."
        rightSlot={
          <button
            type="button"
            onClick={() => setCreateModalOpen(true)}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-emerald-900 shadow-sm transition-colors hover:bg-emerald-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-white cursor-pointer sm:w-auto"
          >
            <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Add Staff Member</span>
          </button>
        }
      />

      <UserKpiCards kpis={kpis} />

      <section
        aria-label="Search and filter users"
        className="min-w-0 rounded-2xl border border-white/70 bg-white/85 p-4 shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/85 dark:shadow-none"
      >
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
          <div className="md:col-span-6">
            <label
              htmlFor="directory-search"
              className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
            >
              Search Directory
            </label>
            <div className="relative flex items-center">
              <Search
                className="pointer-events-none absolute left-3.5 h-4 w-4 text-slate-400 dark:text-slate-500"
                aria-hidden="true"
              />
              <input
                id="directory-search"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by name, email, or HAIQ- code..."
                className="w-full min-h-[44px] rounded-xl border border-emerald-950/[0.1] bg-[#F8FAF9] py-2 pr-3.5 pl-10 text-base text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-emerald-500 dark:focus:bg-slate-800 sm:text-sm"
              />
            </div>
          </div>

          <div className="md:col-span-3">
            <label
              htmlFor="directory-role-filter"
              className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
            >
              Role
            </label>
            <select
              id="directory-role-filter"
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value as RoleFilter)}
              className="w-full min-h-[44px] rounded-xl border border-emerald-950/[0.1] bg-[#F8FAF9] px-3 py-2 text-base text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-100 dark:focus:border-emerald-500 dark:focus:bg-slate-800 sm:text-sm"
            >
              {ROLE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3">
            <label
              htmlFor="directory-greenhouse-filter"
              className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
            >
              Greenhouse
            </label>
            <select
              id="directory-greenhouse-filter"
              value={greenhouseFilter}
              onChange={(e) =>
                setGreenhouseFilter(e.target.value as GreenhouseFilter)
              }
              className="w-full min-h-[44px] rounded-xl border border-emerald-950/[0.1] bg-[#F8FAF9] px-3 py-2 text-base text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-100 dark:focus:border-emerald-500 dark:focus:bg-slate-800 sm:text-sm"
            >
              <option value="ALL_FILTER">All Greenhouses</option>
              {greenhouseOptions.map((gh) => (
                <option key={gh} value={gh}>
                  {gh === "ALL" ? "ALL (Global Access)" : gh}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="mt-3 flex flex-col gap-2.5 border-t border-emerald-950/[0.06] pt-3 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between">
          <div
            className="flex min-w-0 flex-nowrap items-center gap-1.5 overflow-x-auto pb-0.5 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:flex-wrap sm:overflow-visible sm:pb-0"
            role="group"
            aria-label="Account status filter pills"
          >
            {STATUS_OPTIONS.map((option) => {
              const selected = statusFilter === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setStatusFilter(option.value)}
                  aria-pressed={selected}
                  className={`inline-flex shrink-0 whitespace-nowrap items-center rounded-full border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${selected
                      ? "border-emerald-600 bg-emerald-600 text-white shadow-2xs"
                      : "border-emerald-950/[0.08] bg-[#F8FAF9] text-slate-600 hover:bg-emerald-50/70 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-white"
                    }`}
                >
                  {option.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2.5 sm:justify-end">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Showing{" "}
              <span className="font-semibold text-slate-900 dark:text-slate-100">
                {filteredUsers.length}
              </span>{" "}
              of{" "}
              <span className="font-semibold text-slate-900 dark:text-slate-100">
                {users.length}
              </span>{" "}
              accounts
            </p>
            {hasActiveFilters ? (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex items-center rounded-lg border border-emerald-950/[0.08] bg-[#F8FAF9] px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-emerald-50/70 transition-colors dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 cursor-pointer"
              >
                Clear Filters
              </button>
            ) : null}
          </div>
        </div>
      </section>

      {filteredUsers.length === 0 ? (
        <div className="rounded-2xl border border-white/70 bg-white/85 p-6 text-center shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/85 dark:shadow-none">
          <p className="text-base font-semibold text-slate-900 dark:text-slate-100">
            No matching users found
          </p>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Try adjusting your search query, role, greenhouse, or account status
            filter.
          </p>
          {hasActiveFilters ? (
            <button
              type="button"
              onClick={clearFilters}
              className="mt-4 inline-flex min-h-[44px] items-center justify-center rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 cursor-pointer"
            >
              Reset All Filters
            </button>
          ) : null}
        </div>
      ) : (
        <>
          {/* Desktop Table View (1024px+, zero horizontal scroll) */}
          <div className="hidden lg:block overflow-hidden rounded-2xl border border-white/70 bg-white/85 shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/85 dark:shadow-none">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-emerald-950/[0.08] bg-[#F8FAF9] text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400">
                  <th scope="col" className="px-2.5 py-2.5 xl:px-3">
                    User Code
                  </th>
                  <th scope="col" className="px-2.5 py-2.5 xl:px-3">
                    Member
                  </th>
                  <th scope="col" className="px-2 py-2.5 xl:px-3">
                    Role
                  </th>
                  <th scope="col" className="px-2 py-2.5 xl:px-3">
                    Greenhouses
                  </th>
                  <th scope="col" className="px-2 py-2.5 xl:px-3">
                    Verification
                  </th>
                  <th scope="col" className="px-2 py-2.5 xl:px-3">
                    Status
                  </th>
                  <th scope="col" className="px-2 py-2.5 xl:px-3">
                    Activity
                  </th>
                  <th scope="col" className="px-2.5 py-2.5 text-right xl:px-3">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs dark:divide-slate-800">
                {filteredUsers.map((user) => {
                  const roleStyle = ROLE_BADGE_STYLES[user.role];
                  const statusBadge = STATUS_BADGE_STYLES[user.accountStatus];
                  const initials = getUserInitials(user.name);

                  return (
                    <tr
                      key={user.id}
                      className="transition-colors hover:bg-[#F8FAF9] dark:hover:bg-slate-800/50"
                    >
                      <td className="whitespace-nowrap px-2.5 py-2.5 align-middle xl:px-3">
                        <span className="inline-flex rounded-md border border-emerald-950/[0.08] bg-[#F8FAF9] px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                          {user.userCode}
                        </span>
                      </td>
                      <td className="max-w-[155px] px-2.5 py-2.5 align-middle xl:max-w-[235px] xl:px-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${roleStyle.avatarClass}`}
                            aria-hidden="true"
                          >
                            {initials}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                              {user.name}
                            </p>
                            <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                              {user.email}
                            </p>
                            {user.businessName || user.phone ? (
                              <p className="truncate text-[10px] text-slate-400 dark:text-slate-500">
                                {[user.businessName, user.phone]
                                  .filter(Boolean)
                                  .join(" · ")}
                              </p>
                            ) : null}
                          </div>
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-2 py-2.5 align-middle xl:px-3">
                        <span
                          className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-semibold ${roleStyle.badgeClass}`}
                        >
                          {roleStyle.label}
                        </span>
                      </td>
                      <td className="max-w-[95px] px-2 py-2.5 align-middle xl:max-w-[140px] xl:px-3">
                        <GreenhouseTags
                          greenhouses={user.assignedGreenhouses}
                        />
                      </td>
                      <td className="whitespace-nowrap px-2 py-2.5 align-middle xl:px-3">
                        <EmailVerifiedBadge verified={user.emailVerified} />
                      </td>
                      <td className="whitespace-nowrap px-2 py-2.5 align-middle xl:px-3">
                        <span
                          className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-semibold ${statusBadge.className}`}
                        >
                          {statusBadge.label}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-2 py-2.5 align-middle text-[11px] text-slate-600 dark:text-slate-300 xl:px-3">
                        <p>{formatDate(user.lastLoginAt)}</p>
                        <p className="text-[10px] text-slate-400 dark:text-slate-500">
                          Joined {formatDate(user.createdAt)}
                        </p>
                      </td>
                      <td className="whitespace-nowrap px-2.5 py-2.5 text-right align-middle xl:px-3">
                        <UserStatusActions
                          user={user}
                          currentUserId={currentUserId}
                          updatingUserId={updatingUserId}
                          compact
                          onEditUser={setEditingUser}
                          onRequestStatusChange={handleRequestStatusChange}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile & Tablet Card View (360px+ to 1023px) */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:hidden">
            {filteredUsers.map((user) => {
              const roleStyle = ROLE_BADGE_STYLES[user.role];
              const statusBadge = STATUS_BADGE_STYLES[user.accountStatus];
              const initials = getUserInitials(user.name);

              return (
                <article
                  key={user.id}
                  className="min-w-0 rounded-2xl border border-white/70 bg-white/85 p-4 shadow-[0_8px_24px_-4px_rgba(6,78,59,0.08)] backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/85 dark:shadow-none"
                >
                  {/* Top Row: Initials Avatar, Name, HAIQ Code Badge, and Action Button */}
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <span
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xs font-bold ${roleStyle.avatarClass}`}
                        aria-hidden="true"
                      >
                        {initials}
                      </span>
                      <div className="min-w-0 flex-1">
                        <h3 className="truncate text-sm font-bold text-slate-900 dark:text-slate-100">
                          {user.name}
                        </h3>
                        <span className="mt-0.5 inline-flex rounded-md border border-emerald-950/[0.08] bg-[#F8FAF9] px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                          {user.userCode}
                        </span>
                      </div>
                    </div>

                    <UserStatusActions
                      user={user}
                      currentUserId={currentUserId}
                      updatingUserId={updatingUserId}
                      onEditUser={setEditingUser}
                      onRequestStatusChange={handleRequestStatusChange}
                    />
                  </div>

                  {/* Middle Row: Email & Phone / Business */}
                  <div className="mt-3 rounded-xl bg-[#F8FAF9] px-3 py-2.5 dark:bg-slate-800/60">
                    <p className="break-all text-xs font-medium text-slate-700 dark:text-slate-200">
                      {user.email}
                    </p>
                    {user.phone || user.businessName ? (
                      <p className="mt-0.5 break-words text-[11px] text-slate-500 dark:text-slate-400">
                        {[user.phone, user.businessName]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    ) : null}
                  </div>

                  {/* Bottom Row: Role Badge, Assigned Greenhouses, Verification & Status */}
                  <div className="mt-3 flex flex-col gap-2.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${roleStyle.badgeClass}`}
                      >
                        {roleStyle.label}
                      </span>
                      <EmailVerifiedBadge verified={user.emailVerified} />
                      <span
                        className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-semibold ${statusBadge.className}`}
                      >
                        {statusBadge.label}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-emerald-950/[0.06] pt-2.5 dark:border-slate-800">
                      <GreenhouseTags greenhouses={user.assignedGreenhouses} />
                      <span className="text-[11px] text-slate-400 dark:text-slate-500">
                        Login: {formatDate(user.lastLoginAt)}
                      </span>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </>
      )}

      <CreateStaffModal
        open={createModalOpen}
        onClose={() => setCreateModalOpen(false)}
        onCreated={handleStaffCreated}
      />

      <EditUserModal
        user={editingUser}
        onClose={() => setEditingUser(null)}
        onUpdated={handleUserUpdated}
      />

      {pendingStatusAction ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs dark:bg-slate-950/75"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="confirm-status-title"
          aria-describedby="confirm-status-desc"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-800 dark:bg-slate-900 sm:p-6">
            <h3
              id="confirm-status-title"
              className="text-lg font-bold text-slate-900 dark:text-slate-100"
            >
              {pendingStatusAction.nextStatus === "SUSPENDED"
                ? "Suspend user account?"
                : "Deactivate user account?"}
            </h3>
            <p
              id="confirm-status-desc"
              className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400"
            >
              You are about to set{" "}
              <span className="font-semibold text-slate-900 dark:text-slate-100">
                {pendingStatusAction.user.name}
              </span>{" "}
              (
              <span className="font-mono text-xs">
                {pendingStatusAction.user.userCode}
              </span>
              ) to{" "}
              <span className="font-semibold text-rose-700 dark:text-rose-400">
                {pendingStatusAction.nextStatus}
              </span>
              . They will immediately lose portal sign-in access until
              reactivated.
            </p>

            <div className="mt-5 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
              <button
                type="button"
                disabled={updatingUserId === pendingStatusAction.user.id}
                onClick={() => setPendingStatusAction(null)}
                className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={updatingUserId === pendingStatusAction.user.id}
                onClick={() =>
                  void executeStatusUpdate(
                    pendingStatusAction.user,
                    pendingStatusAction.nextStatus
                  )
                }
                className={`inline-flex min-h-[44px] items-center justify-center rounded-xl px-4 py-2 text-sm font-semibold text-white shadow-sm cursor-pointer disabled:opacity-60 ${pendingStatusAction.nextStatus === "SUSPENDED"
                    ? "bg-amber-600 hover:bg-amber-700"
                    : "bg-rose-600 hover:bg-rose-700"
                  }`}
              >
                {updatingUserId === pendingStatusAction.user.id
                  ? "Updating..."
                  : pendingStatusAction.nextStatus === "SUSPENDED"
                    ? "Confirm Suspend"
                    : "Confirm Deactivate"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
