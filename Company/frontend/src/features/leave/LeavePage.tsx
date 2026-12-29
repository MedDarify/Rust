"use client";

import { CalendarDays, Check, Plus, X } from "lucide-react";
import { useState } from "react";

import { LeaveStatusBadge } from "@/components/shared/Badges";
import { DataTable, type Column } from "@/components/shared/DataTable";
import { DateField } from "@/components/shared/DatePicker";
import { SelectField, TextAreaField } from "@/components/shared/Field";
import { FormDialog } from "@/components/shared/FormDialog";
import { PageHeader } from "@/components/shared/PageHeader";
import { Person } from "@/components/shared/Person";
import { ErrorState, LoadingRows } from "@/components/shared/States";
import { Button } from "@/components/ui/button";
import { LEAVE_KINDS, LEAVE_KIND_LABEL } from "@/constant/labels";
import { useNotify } from "@/core/notify";
import { useSession } from "@/core/session";
import { useApi, useRefresh } from "@/core/use-api";
import { useNew } from "@/core/use-new";
import { api } from "@/types/api";
import type { LeaveKind, LeaveRequest, LeaveStatus } from "@/types/types";
import { optional, text } from "@/utils/form";
import { daysBetween, formatDate, plural, today } from "@/utils/format";
import { AwayCalendar } from "./AwayCalendar";

export function LeavePage() {
  const { session, can } = useSession();
  const { data, error, mutate } = useApi<LeaveRequest[]>("/api/leave");
  const [asking, setAsking] = useNew();
  const [busy, setBusy] = useState<string | null>(null);
  const notify = useNotify();
  const refresh = useRefresh();
  const me = session.employee.id;

  const decide = async (request: LeaveRequest, status: LeaveStatus) => {
    setBusy(request.id);
    try {
      await api.leave.decide(request.id, status);
      const done = { APPROVED: "Time off approved", REJECTED: "Time off rejected", CANCELLED: "Request cancelled", PENDING: "" };
      notify.success(done[status]);
    } catch (cause) {
      notify.error("Couldn't change this request", cause);
    } finally {
      setBusy(null);
      void refresh();
    }
  };

  if (error && !data) return <ErrorState error={error} onRetry={() => mutate()} />;
  const waiting = data?.filter((request) => request.can_decide) ?? [];
  const mine = data?.filter((request) => request.employee_id === me);
  const others = data?.filter((request) => request.employee_id !== me && !request.can_decide);

  const dates: Column<LeaveRequest>[] = [
    {
      header: "Dates",
      sort: (request) => request.start_date,
      cell: (request) => (
        <>
          <p>
            {formatDate(request.start_date)}
            {request.end_date !== request.start_date && ` to ${formatDate(request.end_date)}`}
          </p>
          <p className="text-xs text-muted-foreground">
            {LEAVE_KIND_LABEL[request.kind]}, {plural(daysBetween(request.start_date, request.end_date), "day")}
          </p>
        </>
      ),
    },
    {
      header: "Reason",
      cell: (request) => <span className="block max-w-xs truncate">{request.reason || "None given"}</span>,
      className: "hidden lg:table-cell",
    },
    {
      header: "Status",
      sort: (request) => request.status,
      cell: (request) => (
        <>
          <LeaveStatusBadge status={request.status} />
          {request.decided_by_name && request.status !== "CANCELLED" && (
            <p className="mt-1 text-xs text-muted-foreground">by {request.decided_by_name}</p>
          )}
        </>
      ),
    },
  ];
  const who: Column<LeaveRequest> = {
    header: "Name",
    sort: (request) => request.employee_name,
    cell: (request) => <Person id={request.employee_id} name={request.employee_name} detail={request.department_name} />,
  };

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Time off" description="Ask for days off and see what was decided.">
        <Button onClick={() => setAsking(true)}>
          <Plus /> Ask for time off
        </Button>
      </PageHeader>

      {can("approve_leave") && waiting.length > 0 && (
        <section aria-label="Waiting for your answer">
          <h2 className="mb-3 font-display text-xl font-medium tracking-tight">Waiting for your answer</h2>
          <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
            {waiting.map((request) => (
              <li key={request.id} className="flex flex-col gap-4 rounded-2xl bg-card p-4">
                <Person id={request.employee_id} name={request.employee_name} detail={request.department_name} />
                <div className="text-sm">
                  <p className="font-medium">
                    {formatDate(request.start_date)} to {formatDate(request.end_date)}
                  </p>
                  <p className="text-muted-foreground">
                    {LEAVE_KIND_LABEL[request.kind]}, {plural(daysBetween(request.start_date, request.end_date), "day")}
                    {request.reason && `. ${request.reason}`}
                  </p>
                </div>
                <div className="mt-auto flex gap-2">
                  <Button
                    disabled={busy === request.id}
                    aria-label={`Approve time off for ${request.employee_name}`}
                    onClick={() => decide(request, "APPROVED")}
                  >
                    <Check /> Approve
                  </Button>
                  <Button
                    variant="outline"
                    disabled={busy === request.id}
                    aria-label={`Reject time off for ${request.employee_name}`}
                    onClick={() => decide(request, "REJECTED")}
                  >
                    <X /> Reject
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {data && can("approve_leave") && <AwayCalendar leave={data} />}

      <section aria-label="Your requests" className="overflow-hidden rounded-2xl bg-card">
        <h2 className="px-4 pt-5 pb-2 font-display text-xl font-medium tracking-tight">Your requests</h2>
        {mine ? (
          <DataTable
            label="Your requests"
            rows={mine}
            rowKey={(request) => request.id}
            pageSize={8}
            empty={{ icon: CalendarDays, title: "You haven't asked for time off yet" }}
            columns={[
              ...dates,
              {
                header: "",
                numeric: true,
                cell: (request) =>
                  (request.status === "PENDING" || (request.status === "APPROVED" && request.start_date > today())) && (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={busy === request.id}
                      onClick={() => decide(request, "CANCELLED")}
                    >
                      Cancel request
                    </Button>
                  ),
              },
            ]}
          />
        ) : (
          <LoadingRows rows={3} />
        )}
      </section>

      {can("approve_leave") && (
        <section aria-label="Everyone else" className="overflow-hidden rounded-2xl bg-card">
          <h2 className="px-4 pt-5 pb-2 font-display text-xl font-medium tracking-tight">Everyone else</h2>
          <DataTable
            label="Everyone else"
            rows={others}
            rowKey={(request) => request.id}
            pageSize={10}
            empty={{ icon: CalendarDays, title: "Nobody else has asked yet" }}
            columns={[who, ...dates]}
          />
        </section>
      )}

      <FormDialog
        open={asking}
        onOpenChange={setAsking}
        title="Ask for time off"
        description="Your team lead or HR gets back to you."
        submitLabel="Send request"
        successMessage="Request sent"
        onSubmit={(form) =>
          api.leave.create({
            kind: text(form, "kind") as LeaveKind,
            start_date: text(form, "start_date"),
            end_date: text(form, "end_date"),
            reason: optional(form, "reason"),
          })
        }
      >
        <SelectField label="Kind" name="kind">
          {LEAVE_KINDS.map((kind) => (
            <option key={kind} value={kind}>
              {LEAVE_KIND_LABEL[kind]}
            </option>
          ))}
        </SelectField>
        <DaysOff />
        <TextAreaField label="Reason" name="reason" maxLength={1000} hint="Optional. Only approvers see it." />
      </FormDialog>
    </div>
  );
}

/** The last day follows when the first one moves past it. */
function DaysOff() {
  const [start, setStart] = useState(today(1));
  const [end, setEnd] = useState(today(1));
  return (
    <div>
      <div className="grid gap-4 sm:grid-cols-2">
        <DateField
          label="First day"
          name="start_date"
          value={start}
          onChange={(day) => {
            if (!day) return;
            setStart(day);
            if (end < day) setEnd(day);
          }}
        />
        <DateField label="Last day" name="end_date" value={end} min={start} onChange={(day) => day && setEnd(day)} />
      </div>
      <p aria-live="polite" className="mt-1.5 text-xs text-muted-foreground">
        {plural(daysBetween(start, end), "day")}, weekends included.
      </p>
    </div>
  );
}
