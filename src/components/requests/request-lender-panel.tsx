"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Calendar, CheckCircle2, Clock, Lock, MapPin, Phone, ShieldCheck, ThumbsDown, ThumbsUp, UserCheck } from "lucide-react";
import { toast } from "sonner";
import { GlassCard } from "@/components/ui/glass-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StatusPill } from "@/components/ui/status-pill";
import { Avatar } from "@/components/ui/avatar";
import { createClient } from "@/lib/supabase/client";

export interface HandoverScheduleItem {
  requestId: string;
  proposedDate: string;
  proposedTime: string;
  meetingLocation: string;
  notes: string | null;
  status: "awaiting_response" | "accepted" | "alternative_proposed" | "declined" | "confirmed";
}

export interface InterestedLenderItem {
  responderId: string;
  fullName: string;
  branchCode: string;
  academicYear: number;
  avatarUrl: string | null;
  source: string;
  selectionStatus: "pending" | "selected" | "declined";
  contactShareConsent: boolean | null;
}

export function RequestLenderPanel({
  requestId,
  isRequester,
  isPending,
  interestedLenders,
  myResponse,
  revealedContactNumber,
  initialSchedule = null,
}: {
  requestId: string;
  userId?: string;
  isRequester: boolean;
  isPending: boolean;
  interestedLenders: InterestedLenderItem[];
  myResponse: {
    response: "interested" | "not_interested";
    selectionStatus: "pending" | "selected" | "declined";
    contactShareConsent: boolean | null;
  } | null;
  revealedContactNumber: string | null;
  initialSchedule?: HandoverScheduleItem | null;
}) {
  const router = useRouter();
  const [busy, setBusy] = React.useState<string | null>(null);
  const [schedule, setSchedule] = React.useState<HandoverScheduleItem | null>(initialSchedule);
  const [schedDate, setSchedDate] = React.useState(initialSchedule?.proposedDate ?? "");
  const [schedTime, setSchedTime] = React.useState(initialSchedule?.proposedTime ?? "");
  const [schedLocation, setSchedLocation] = React.useState(initialSchedule?.meetingLocation ?? "");
  const [schedNotes, setSchedNotes] = React.useState(initialSchedule?.notes ?? "");
  const [showAlternativeForm, setShowAlternativeForm] = React.useState(false);

  async function submitInterest(response: "interested" | "not_interested") {
    if (busy) return;
    setBusy(response);
    try {
      const supabase = createClient();
      const { error } = await supabase.rpc("submit_lender_interest", {
        p_request_id: requestId,
        p_response: response,
      });
      if (error) {
        toast.error(error.message);
        return;
      }
      toast.success(
        response === "interested"
          ? "Marked as interested! The borrower can now select you on BORROWBUD."
          : "Response recorded."
      );
      router.refresh();
    } finally {
      setBusy(null);
    }
  }

  async function selectLender(lenderId: string) {
    if (busy) return;
    setBusy(`select-${lenderId}`);
    try {
      const res = await fetch(`/api/requests/${requestId}/select-lender`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lenderId }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Could not select lender.");
        return;
      }
      toast.success("Lender selected! Waiting for their contact-sharing consent.");
      router.refresh();
    } finally {
      setBusy(null);
    }
  }

  async function submitConsent(consent: boolean) {
    if (busy) return;
    setBusy(`consent-${consent}`);
    try {
      const res = await fetch(`/api/requests/${requestId}/lender-consent`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ consent }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Could not save consent.");
        return;
      }
      toast.success(
        consent
          ? "WhatsApp/contact number shared with the borrower."
          : "Number kept private. Coordinate directly on BORROWBUD."
      );
      router.refresh();
    } finally {
      setBusy(null);
    }
  }

  async function submitScheduleAction(
    action: "propose" | "accept" | "decline" | "propose_alternative" | "confirm"
  ) {
    if (busy) return;
    setBusy(`schedule-${action}`);
    try {
      const payload =
        action === "propose" || action === "propose_alternative"
          ? {
              action,
              proposedDate: schedDate,
              proposedTime: schedTime,
              meetingLocation: schedLocation,
              notes: schedNotes,
            }
          : { action };

      const res = await fetch(`/api/requests/${requestId}/schedule`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Could not update handover schedule.");
        return;
      }
      if (data.schedule) {
        setSchedule({
          requestId,
          proposedDate: data.schedule.proposed_date,
          proposedTime: data.schedule.proposed_time,
          meetingLocation: data.schedule.meeting_location,
          notes: data.schedule.notes ?? null,
          status: data.schedule.status,
        });
      }
      setShowAlternativeForm(false);
      toast.success("Handover schedule updated!");
      router.refresh();
    } finally {
      setBusy(null);
    }
  }

  function scheduleStatusLabel(status: HandoverScheduleItem["status"]) {
    switch (status) {
      case "awaiting_response":
        return "Awaiting Response";
      case "accepted":
        return "Accepted";
      case "alternative_proposed":
        return "Alternative Proposed";
      case "declined":
        return "Declined";
      case "confirmed":
        return "Confirmed";
    }
  }

  function renderScheduleSection(role: "borrower" | "lender") {
    return (
      <div className="mt-4 space-y-3 rounded-2xl border border-white/15 bg-white/4 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="flex items-center gap-2 text-sm font-bold text-[#F2F0E9]">
            <Calendar className="h-4 w-4 text-[#B9F12F]" />
            Private Handover Schedule
          </p>
          {schedule && (
            <StatusPill
              status={schedule.status === "accepted" || schedule.status === "confirmed" ? "verified" : "pending"}
              label={scheduleStatusLabel(schedule.status)}
            />
          )}
        </div>

        {schedule && (
          <div className="space-y-1.5 rounded-xl border border-white/10 bg-[#04141F]/60 p-3 text-xs text-[#F2F0E9]/85">
            <p className="flex items-center gap-2">
              <Calendar className="h-3.5 w-3.5 text-[#B9F12F]" />
              <span>Date: <strong>{schedule.proposedDate}</strong></span>
            </p>
            <p className="flex items-center gap-2">
              <Clock className="h-3.5 w-3.5 text-[#B9F12F]" />
              <span>Time: <strong>{schedule.proposedTime}</strong></span>
            </p>
            <p className="flex items-center gap-2">
              <MapPin className="h-3.5 w-3.5 text-[#B9F12F]" />
              <span>Campus Location: <strong>{schedule.meetingLocation}</strong></span>
            </p>
            {schedule.notes && (
              <p className="text-[#F2F0E9]/70">Notes: {schedule.notes}</p>
            )}
          </div>
        )}

        {role === "borrower" && schedule?.status === "alternative_proposed" && (
          <Button
            size="sm"
            variant="primary"
            loading={busy === "schedule-confirm"}
            onClick={() => submitScheduleAction("confirm")}
          >
            Confirm Final Schedule
          </Button>
        )}

        {role === "borrower" && (!schedule || schedule.status === "declined") && (
          <div className="space-y-3">
            <p className="text-xs text-[#F2F0E9]/70">
              Propose a handover date, time, and campus location directly on BORROWBUD.
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <Input
                label="Handover Date"
                type="date"
                value={schedDate}
                onChange={(e) => setSchedDate(e.target.value)}
              />
              <Input
                label="Time (e.g. 2:30 PM)"
                value={schedTime}
                onChange={(e) => setSchedTime(e.target.value)}
                placeholder="2:30 PM"
              />
            </div>
            <Input
              label="Campus Meeting Location"
              value={schedLocation}
              onChange={(e) => setSchedLocation(e.target.value)}
              placeholder="Central Library Entrance"
            />
            <Input
              label="Notes (Optional)"
              value={schedNotes}
              onChange={(e) => setSchedNotes(e.target.value)}
              placeholder="I will wear a blue jacket"
            />
            <Button
              size="sm"
              variant="primary"
              loading={busy === "schedule-propose"}
              disabled={!schedDate || !schedTime.trim() || !schedLocation.trim()}
              onClick={() => submitScheduleAction("propose")}
            >
              Send Proposed Schedule
            </Button>
          </div>
        )}

        {role === "lender" && schedule?.status === "awaiting_response" && (
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="primary"
              loading={busy === "schedule-accept"}
              onClick={() => submitScheduleAction("accept")}
            >
              Accept Schedule
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setShowAlternativeForm((v) => !v)}
            >
              Propose Alternative
            </Button>
            <Button
              size="sm"
              variant="ghost"
              loading={busy === "schedule-decline"}
              onClick={() => submitScheduleAction("decline")}
            >
              Decline
            </Button>
          </div>
        )}

        {role === "lender" && showAlternativeForm && (
          <div className="space-y-3 border-t border-white/10 pt-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <Input
                label="Alternative Date"
                type="date"
                value={schedDate}
                onChange={(e) => setSchedDate(e.target.value)}
              />
              <Input
                label="Alternative Time"
                value={schedTime}
                onChange={(e) => setSchedTime(e.target.value)}
                placeholder="4:00 PM"
              />
            </div>
            <Input
              label="Alternative Campus Location"
              value={schedLocation}
              onChange={(e) => setSchedLocation(e.target.value)}
              placeholder="CSE Block Lobby"
            />
            <Button
              size="sm"
              variant="primary"
              loading={busy === "schedule-propose_alternative"}
              disabled={!schedDate || !schedTime.trim() || !schedLocation.trim()}
              onClick={() => submitScheduleAction("propose_alternative")}
            >
              Send Alternative Schedule
            </Button>
          </div>
        )}
      </div>
    );
  }

  const selectedLender = interestedLenders.find((l) => l.selectionStatus === "selected");

  if (isRequester) {
    return (
      <GlassCard className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-[#F2F0E9]">
              <UserCheck className="h-4 w-4 text-[#B9F12F]" />
              Interested Campus Lenders
            </h2>
            <p className="mt-0.5 text-xs text-[#F2F0E9]/65">
              Select your preferred lender on BORROWBUD. Contact numbers unlock only with explicit lender consent.
            </p>
          </div>
        </div>

        {selectedLender && (
          <div className="rounded-2xl border border-[#B9F12F]/35 bg-[#B9F12F]/8 p-4 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-bold text-[#F2F0E9]">
                Selected Lender: {selectedLender.fullName}
              </p>
              <StatusPill status="selected" />
            </div>

            {selectedLender.contactShareConsent === null && (
              <p className="text-xs text-[#F2F0E9]/75">
                Waiting for {selectedLender.fullName} to confirm whether to share their WhatsApp number.
              </p>
            )}

            {selectedLender.contactShareConsent === true && revealedContactNumber && (
              <div className="flex items-center gap-2 text-sm font-semibold text-[#B9F12F]">
                <Phone className="h-4 w-4" />
                <span className="font-mono">{revealedContactNumber}</span>
              </div>
            )}

            {selectedLender.contactShareConsent === false && (
              <p className="flex items-center gap-1.5 text-xs text-[#F2F0E9]/75">
                <Lock className="h-3.5 w-3.5 text-amber-300" />
                {selectedLender.fullName} chose to keep their number private. Coordinate meeting time and handover on BORROWBUD.
              </p>
            )}

            {renderScheduleSection("borrower")}
          </div>
        )}

        {interestedLenders.length === 0 ? (
          <p className="text-xs text-[#F2F0E9]/60">
            No students have responded yet. Opted-in peers will appear here once they express interest.
          </p>
        ) : (
          <div className="space-y-2.5">
            {interestedLenders.map((l) => (
              <div
                key={l.responderId}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/4 p-3.5"
              >
                <div className="flex items-center gap-3">
                  <Avatar name={l.fullName} src={l.avatarUrl} size="sm" />
                  <div>
                    <p className="text-sm font-bold text-[#F2F0E9]">{l.fullName}</p>
                    <p className="text-xs text-[#F2F0E9]/60">
                      {l.branchCode} · Year {l.academicYear} · via {l.source}
                    </p>
                  </div>
                </div>

                {!selectedLender && isPending ? (
                  <Button
                    size="sm"
                    variant="primary"
                    loading={busy === `select-${l.responderId}`}
                    onClick={() => selectLender(l.responderId)}
                  >
                    Select Lender
                  </Button>
                ) : (
                  <StatusPill status={l.selectionStatus} />
                )}
              </div>
            ))}
          </div>
        )}
      </GlassCard>
    );
  }

  return (
    <GlassCard className="space-y-4">
      <h2 className="flex items-center gap-2 text-base font-bold text-[#F2F0E9]">
        <ShieldCheck className="h-4 w-4 text-[#B9F12F]" />
        Lender Response
      </h2>

      {myResponse?.selectionStatus === "selected" ? (
        <div className="space-y-3 rounded-2xl border border-[#B9F12F]/35 bg-[#B9F12F]/8 p-4">
          <p className="text-sm font-bold text-[#F2F0E9]">
            The borrower selected you! Do you consent to share your WhatsApp number?
          </p>
          {myResponse.contactShareConsent !== null ? (
            <>
              <p className="flex items-center gap-1.5 text-xs text-[#B9F12F]">
                <CheckCircle2 className="h-4 w-4" />
                {myResponse.contactShareConsent
                  ? "Consent granted: Your number is shared with the borrower."
                  : "Kept private: Coordinate meeting and handover on BORROWBUD."}
              </p>
              {renderScheduleSection("lender")}
            </>
          ) : (
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="primary"
                loading={busy === "consent-true"}
                onClick={() => submitConsent(true)}
              >
                YES, SHARE MY NUMBER
              </Button>
              <Button
                size="sm"
                variant="outline"
                loading={busy === "consent-false"}
                onClick={() => submitConsent(false)}
              >
                NO, KEEP PRIVATE
              </Button>
            </div>
          )}
        </div>
      ) : isPending ? (
        <div className="flex flex-wrap items-center gap-3">
          <Button
            size="sm"
            variant={myResponse?.response === "interested" ? "primary" : "outline"}
            loading={busy === "interested"}
            onClick={() => submitInterest("interested")}
          >
            <ThumbsUp className="h-3.5 w-3.5" />
            I Can Lend (Interested)
          </Button>
          <Button
            size="sm"
            variant={myResponse?.response === "not_interested" ? "secondary" : "ghost"}
            loading={busy === "not_interested"}
            onClick={() => submitInterest("not_interested")}
          >
            <ThumbsDown className="h-3.5 w-3.5" />
            Not Interested
          </Button>
        </div>
      ) : (
        <p className="text-xs text-[#F2F0E9]/65">
          This request is no longer pending responses.
        </p>
      )}
    </GlassCard>
  );
}
