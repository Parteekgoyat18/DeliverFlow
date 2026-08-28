"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { DeliveryStaffStatusBadge } from "@/components/deliveryStaff/DeliveryStaffStatusBadge";
import { AvailabilityBadge } from "@/components/deliveryStaff/AvailabilityBadge";

function initialsOf(name) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join("");
}

export function Avatar({ name, photoUrl }) {
  if (photoUrl) {
    return (
      // Arbitrary business-supplied URLs — next/image would need a remote
      // pattern per photo host, so a plain <img> is used here instead.
      // eslint-disable-next-line @next/next/no-img-element
      <img src={photoUrl} alt="" className="h-9 w-9 shrink-0 rounded-full object-cover" />
    );
  }
  return (
    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent text-xs font-semibold text-primary">
      {initialsOf(name)}
    </div>
  );
}

function SuccessRate({ completionRatePercent, totalDeliveries }) {
  if (totalDeliveries === 0) return <span className="text-muted">—</span>;
  const dotClass =
    completionRatePercent >= 70
      ? "bg-success"
      : completionRatePercent >= 40
        ? "bg-warning"
        : "bg-danger";
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${dotClass}`} />
      <span className="font-medium tabular-nums text-foreground">
        {completionRatePercent}%
      </span>
    </span>
  );
}

export function DeliveryStaffList({ deliveryExecutives, emptyDescription }) {
  if (deliveryExecutives.length === 0) {
    return (
      <Card className="p-6">
        <EmptyState title="No delivery executives found" description={emptyDescription} />
      </Card>
    );
  }

  return (
    <>
      <Card className="hidden overflow-hidden md:block">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-border text-xs font-medium uppercase tracking-wide text-muted">
                <th className="px-5 py-3.5 font-medium">Profile</th>
                <th className="px-5 py-3.5 font-medium">Status</th>
                <th className="px-5 py-3.5 font-medium">Availability</th>
                <th className="px-5 py-3.5 text-right font-medium">Active</th>
                <th className="px-5 py-3.5 text-right font-medium">Completed</th>
                <th className="px-5 py-3.5 text-right font-medium">Success Rate</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70">
              {deliveryExecutives.map((exec, index) => (
                <motion.tr
                  key={exec.id}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: 0.2, delay: Math.min(index, 8) * 0.03 }}
                  className="text-foreground transition-colors hover:bg-accent/40"
                >
                  <td className="px-5 py-4 font-medium">
                    <Link
                      href={`/delivery-staff/${exec.id}`}
                      className="flex items-center gap-3 text-foreground hover:text-primary"
                    >
                      <Avatar name={exec.name} photoUrl={exec.profilePhotoUrl} />
                      <span>
                        <span className="block hover:underline underline-offset-2">
                          {exec.name}
                        </span>
                        <span className="block text-xs font-normal text-muted">
                          {exec.employeeCode}
                        </span>
                      </span>
                    </Link>
                  </td>
                  <td className="px-5 py-4">
                    <DeliveryStaffStatusBadge status={exec.status} />
                  </td>
                  <td className="px-5 py-4">
                    <AvailabilityBadge availability={exec.availability} />
                  </td>
                  <td className="px-5 py-4 text-right tabular-nums">
                    {exec.activeDeliveries}
                  </td>
                  <td className="px-5 py-4 text-right tabular-nums">
                    {exec.completedDeliveries}
                  </td>
                  <td className="px-5 py-4 text-right">
                    <SuccessRate
                      completionRatePercent={exec.completionRatePercent}
                      totalDeliveries={exec.totalDeliveries}
                    />
                  </td>
                </motion.tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:hidden">
        {deliveryExecutives.map((exec, index) => (
          <motion.div
            key={exec.id}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2, delay: Math.min(index, 8) * 0.03 }}
          >
            <Link href={`/delivery-staff/${exec.id}`}>
              <Card className="p-4 transition-colors hover:border-secondary/40">
                <div className="flex items-center gap-3">
                  <Avatar name={exec.name} photoUrl={exec.profilePhotoUrl} />
                  <div className="min-w-0">
                    <p className="truncate font-medium text-foreground">{exec.name}</p>
                    <p className="text-xs text-muted">{exec.employeeCode}</p>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <DeliveryStaffStatusBadge status={exec.status} />
                  <AvailabilityBadge availability={exec.availability} />
                </div>
                <div className="mt-3 grid grid-cols-3 gap-2 border-t border-border/70 pt-3 text-center text-xs">
                  <div>
                    <p className="font-semibold tabular-nums text-foreground">
                      {exec.activeDeliveries}
                    </p>
                    <p className="text-muted">Active</p>
                  </div>
                  <div>
                    <p className="font-semibold tabular-nums text-foreground">
                      {exec.completedDeliveries}
                    </p>
                    <p className="text-muted">Completed</p>
                  </div>
                  <div>
                    <p className="font-semibold tabular-nums text-foreground">
                      {exec.totalDeliveries > 0 ? `${exec.completionRatePercent}%` : "—"}
                    </p>
                    <p className="text-muted">Success</p>
                  </div>
                </div>
              </Card>
            </Link>
          </motion.div>
        ))}
      </div>
    </>
  );
}
