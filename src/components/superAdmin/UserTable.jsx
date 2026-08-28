"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Badge } from "@/components/ui/Badge";
import { PlatformUserStatusBadge } from "@/components/superAdmin/PlatformUserStatusBadge";
import { ROLE_LABELS } from "@/lib/superAdmin";
import { formatDateTime } from "@/lib/format";

export function UserTable({ users, emptyDescription }) {
  if (users.length === 0) {
    return (
      <Card className="p-6">
        <EmptyState title="No users found" description={emptyDescription} />
      </Card>
    );
  }

  return (
    <Card className="overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-border text-xs uppercase tracking-wide text-muted">
            <tr>
              <th className="px-4 py-3 font-medium">Name</th>
              <th className="px-4 py-3 font-medium">Email</th>
              <th className="px-4 py-3 font-medium">Role</th>
              <th className="px-4 py-3 font-medium">Business</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium">Joined</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {users.map((user, index) => (
              <motion.tr
                key={user.id}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.2, delay: Math.min(index, 8) * 0.03 }}
                className="text-foreground transition-colors hover:bg-accent/40"
              >
                <td className="px-4 py-3 font-medium text-foreground">
                  <Link
                    href={`/super-admin/users/${user.id}`}
                    className="hover:underline"
                  >
                    {user.name}
                  </Link>
                </td>
                <td className="px-4 py-3">{user.email}</td>
                <td className="px-4 py-3">
                  <Badge variant="neutral">{ROLE_LABELS[user.role] ?? user.role}</Badge>
                </td>
                <td className="px-4 py-3">{user.business?.name || "—"}</td>
                <td className="px-4 py-3">
                  <PlatformUserStatusBadge status={user.status} />
                </td>
                <td className="px-4 py-3">{formatDateTime(user.createdAt)}</td>
              </motion.tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
