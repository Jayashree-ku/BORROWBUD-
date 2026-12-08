"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { toast } from "sonner";
import { GlassCard } from "@/components/ui/glass-card";
import { Input } from "@/components/ui/input";
import { StatusPill } from "@/components/ui/status-pill";
import { Button } from "@/components/ui/button";

interface StudentRow {
  id: string;
  fullName: string;
  personalEmail: string;
  srn: string;
  branchCode: string;
  academicYear: number;
  section: string;
  role: string;
  status: "active" | "suspended";
  identityVerified: boolean;
}

export function AdminStudentsClient({ initialStudents }: { initialStudents: StudentRow[] }) {
  const router = useRouter();
  const [query, setQuery] = React.useState("");
  const [busyId, setBusyId] = React.useState<string | null>(null);

  const filtered = initialStudents.filter((s) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      s.fullName.toLowerCase().includes(q) ||
      s.personalEmail.toLowerCase().includes(q) ||
      s.srn.toLowerCase().includes(q) ||
      s.branchCode.toLowerCase().includes(q)
    );
  });

  async function callAction(body: Record<string, unknown>, key: string, msg: string) {
    setBusyId(key);
    try {
      const res = await fetch("/api/admin/actions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Action failed");
        return;
      }
      toast.success(msg);
      router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-4">
      <Input
        placeholder="Search by name, SRN, email, or branch..."
        leadingIcon={<Search className="h-4 w-4" />}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />

      <div className="space-y-3">
        {filtered.map((s) => (
          <GlassCard
            key={s.id}
            className="flex flex-col justify-between gap-4 p-4 sm:flex-row sm:items-center"
          >
            <div className="space-y-1 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-bold text-[#F2F0E9]">{s.fullName}</span>
                <StatusPill status={s.status} />
                <StatusPill status={s.role} />
                <StatusPill
                  status={s.identityVerified ? "verified" : "pending"}
                  label={s.identityVerified ? "ID Verified" : "ID Unverified"}
                />
              </div>
              <p className="text-[#F2F0E9]/70">
                SRN: <span className="font-mono text-[#B9F12F]">{s.srn}</span> · {s.branchCode}{" "}
                Y{s.academicYear} Sec {s.section} · {s.personalEmail}
              </p>
            </div>

            {s.role !== "admin" && (
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  loading={busyId === `id-${s.id}`}
                  onClick={() =>
                    callAction(
                      {
                        action: "toggle_identity_verified",
                        studentId: s.id,
                        identityVerified: !s.identityVerified,
                      },
                      `id-${s.id}`,
                      s.identityVerified ? "ID verification revoked" : "ID verification granted"
                    )
                  }
                >
                  {s.identityVerified ? "Revoke ID Badge" : "Grant ID Badge"}
                </Button>
                <Button
                  size="sm"
                  variant={s.status === "active" ? "danger" : "primary"}
                  loading={busyId === `st-${s.id}`}
                  onClick={() =>
                    callAction(
                      {
                        action: "toggle_student_status",
                        studentId: s.id,
                        status: s.status === "active" ? "suspended" : "active",
                      },
                      `st-${s.id}`,
                      s.status === "active" ? "Student suspended" : "Student reactivated"
                    )
                  }
                >
                  {s.status === "active" ? "Suspend" : "Reactivate"}
                </Button>
              </div>
            )}
          </GlassCard>
        ))}
      </div>
    </div>
  );
}
