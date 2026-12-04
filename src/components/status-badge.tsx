import { Badge } from "@/components/ui/badge";

const STATUS_STYLES: Record<string, { label: string; variant: "default" | "primary" | "success" | "warning" | "danger" | "info" | "muted" }> = {
  ACTIVE: { label: "Active", variant: "success" },
  EXPIRED: { label: "Expired", variant: "muted" },
  ARCHIVED: { label: "Archived", variant: "muted" },
  DISCOVERED: { label: "Discovered", variant: "muted" },
  MATCHED: { label: "Matched", variant: "info" },
  DOCUMENTS_GENERATED: { label: "Docs ready", variant: "primary" },
  PENDING_SUBMISSION: { label: "Awaiting approval", variant: "warning" },
  SUBMITTED: { label: "Submitted", variant: "success" },
  EMAIL_SENT: { label: "Email sent", variant: "success" },
  INTERVIEW: { label: "Interview", variant: "success" },
  REJECTED: { label: "Rejected", variant: "danger" },
  WITHDRAWN: { label: "Withdrawn", variant: "muted" },
  FAILED: { label: "Failed", variant: "danger" },
  QUEUED: { label: "Queued", variant: "info" },
  PAUSED: { label: "Paused", variant: "warning" },
  submitted: { label: "Submitted", variant: "success" },
  paused: { label: "Paused", variant: "warning" },
  failed: { label: "Failed", variant: "danger" },
};

export function StatusBadge({ status, className }: { status: string; className?: string }) {
  const config = STATUS_STYLES[status] ?? { label: status.replace(/_/g, " "), variant: "default" as const };
  return (
    <Badge variant={config.variant} className={className}>
      {config.label}
    </Badge>
  );
}

export function scoreTone(score: number) {
  if (score >= 85) return "success" as const;
  if (score >= 75) return "primary" as const;
  if (score >= 55) return "warning" as const;
  return "danger" as const;
}
