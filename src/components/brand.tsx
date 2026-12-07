import { cn } from "@/lib/utils";

export function BrandMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className={cn("h-10 w-10 shrink-0", className)}
    >
      <defs>
        <linearGradient id="je-logo-grad" x1="0" y1="64" x2="64" y2="0" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="var(--brand-start)" />
          <stop offset="100%" stopColor="var(--brand-end)" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="18" fill="url(#je-logo-grad)" />
      <path
        d="M22 18h14v20.5c0 7.2-4.2 11.5-11 11.5-3.3 0-6.2-.8-8.5-2.3l2.8-5.2c1.5 1 3.2 1.6 5 1.6 3 0 4.7-1.7 4.7-5.4V23.8H22V18Z"
        fill="white"
        fillOpacity="0.96"
      />
      <path d="M39.5 36.5 50 26l1.8 9.2-4.1-1.3-6.1 6.2-2.1-3.6Z" fill="white" fillOpacity="0.92" />
      <path d="M42.2 41.5 50 33.7" stroke="white" strokeOpacity="0.92" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

export function BrandWordmark({ className, subtitle = "Your career, engineered." }: { className?: string; subtitle?: string | null }) {
  return (
    <div className={cn("min-w-0", className)}>
      <div className="text-[15px] font-semibold tracking-tight text-foreground">Job Engineer</div>
      {subtitle ? <div className="text-[11px] text-muted-foreground">{subtitle}</div> : null}
    </div>
  );
}
