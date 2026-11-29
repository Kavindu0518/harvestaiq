import { Suspense } from "react";
import {
  OwnerPageSkeleton,
  OwnerShell,
} from "@/components/owner/owner-shell";
import { UserDirectoryClient } from "@/components/owner/user-directory-client";
import { listAllDirectoryUsers } from "@/lib/admin-users";
import { requirePortalSession } from "@/lib/require-route-auth";

async function OwnerStaffDirectoryContent({
  searchParams,
}: {
  searchParams: Promise<{ create?: string }>;
}) {
  const [user, directoryUsers, resolvedParams] = await Promise.all([
    requirePortalSession("/owner/staff"),
    listAllDirectoryUsers(),
    searchParams,
  ]);

  const openCreateModal = resolvedParams.create === "true";

  return (
    <OwnerShell activeNav="staff" user={user}>
      <UserDirectoryClient
        initialUsers={directoryUsers}
        currentUserId={user.id}
        initialOpenCreateModal={openCreateModal}
      />
    </OwnerShell>
  );
}

export default function OwnerStaffPage({
  searchParams,
}: {
  searchParams: Promise<{ create?: string }>;
}) {
  return (
    <Suspense fallback={<OwnerPageSkeleton showTable />}>
      <OwnerStaffDirectoryContent searchParams={searchParams} />
    </Suspense>
  );
}
