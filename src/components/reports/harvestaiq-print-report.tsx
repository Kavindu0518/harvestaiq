import type { ReactNode } from "react";
import Image from "next/image";
import { BrandLogo } from "@/components/ui/brand-logo";
import type { ProfitDistributionSummary } from "@/lib/profit-payouts-constants";
import { roundCurrency } from "@/lib/sales-constants";

export interface PrintMetadataField {
  label: string;
  value: string;
}

export function formatPrintNumber(value: number): string {
  return roundCurrency(value).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function formatPrintLkrWhole(value: number): string {
  const rounded = Math.round(roundCurrency(value));
  if (rounded < 0) {
    return `-LKR ${Math.abs(rounded).toLocaleString("en-US")}`;
  }
  return `LKR ${rounded.toLocaleString("en-US")}`;
}

export function formatPrintSignedLkr(value: number): string {
  const rounded = roundCurrency(value);
  if (rounded < 0) {
    return `-LKR ${formatPrintNumber(Math.abs(rounded))}`;
  }
  return `LKR ${formatPrintNumber(rounded)}`;
}

export function PrintLetterhead({
  subtitle,
  refCode,
  confidentialLabel = "CONFIDENTIAL • MANAGEMENT AUDIT COPY",
}: {
  subtitle: string;
  refCode: string;
  confidentialLabel?: string;
}) {
  return (
    <header className="harvestaiq-letterhead flex items-center justify-between gap-4 rounded-t-md px-5 py-3 text-white">
      <div className="flex min-w-0 items-center gap-3">
        <BrandLogo variant="full" href={null} inverted size="sm" className="shrink-0" />
        <div className="min-w-0 border-l border-white/25 pl-3">
          <div className="text-[11px] font-bold tracking-tight text-white leading-tight">
            Audit Statement
          </div>
          <div className="mt-0.5 text-[8.5px] font-semibold uppercase tracking-[0.08em] text-emerald-100">
            {subtitle}
          </div>
        </div>
      </div>

      <div className="shrink-0 text-right">
        <div className="inline-block rounded border border-white/25 bg-white/15 px-2.5 py-0.5 font-mono text-[9.5px] font-bold tracking-wide text-white">
          REF: {refCode}
        </div>
        <div className="mt-1 text-[8px] font-semibold uppercase tracking-[0.11em] text-emerald-100/90">
          {confidentialLabel}
        </div>
      </div>
    </header>
  );
}

export function PrintContinuationHeader({
  leftTitle,
  rightContext,
}: {
  leftTitle: string;
  rightContext: string;
}) {
  return (
    <div className="mb-2.5 flex items-center justify-between border-b-2 border-[#064E3B] pb-1.5">
      <div className="flex items-center gap-2">
        <Image
          src="/images/harvestaiq-icon.png"
          alt="HarvestAIQ"
          width={668}
          height={382}
          priority
          unoptimized
          className="h-4 w-auto object-contain"
        />
        <span className="text-[11px] font-extrabold tracking-tight text-[#0F172A]">
          {leftTitle}
        </span>
      </div>
      <span className="text-[8.5px] font-medium text-[#64748B]">
        {rightContext}
      </span>
    </div>
  );
}

export function PrintMetadataGrid({
  fields,
}: {
  fields: readonly PrintMetadataField[];
}) {
  return (
    <div className="grid grid-cols-3 gap-x-5 gap-y-2 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2.5">
      {fields.map((field) => (
        <div key={field.label} className="min-w-0">
          <p className="text-[7.5px] font-bold uppercase tracking-[0.08em] text-[#64748B]">
            {field.label}
          </p>
          <p className="mt-0.5 truncate text-[10px] font-bold text-[#0F172A]">
            {field.value || "—"}
          </p>
        </div>
      ))}
    </div>
  );
}

export function PrintSectionHeading({
  number,
  title,
  rightLabel,
}: {
  number: string;
  title: string;
  rightLabel?: string;
}) {
  return (
    <div className="mb-1.5 flex items-center justify-between gap-2 border-b border-[#E2E8F0] pb-1">
      <div className="flex items-center gap-1.5">
        <span className="inline-flex items-center justify-center rounded border border-[#A7F3D0] bg-[#ECFDF5] px-1.5 py-0.5 font-mono text-[8.5px] font-bold text-[#047857]">
          {number}
        </span>
        <h3 className="text-[10.5px] font-extrabold uppercase tracking-[0.04em] text-[#0F172A]">
          {title}
        </h3>
      </div>
      {rightLabel ? (
        <span className="font-mono text-[8.5px] font-semibold text-[#475569]">
          {rightLabel}
        </span>
      ) : null}
    </div>
  );
}

export function PrintCalloutNote({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="mt-1.5 rounded border border-[#E2E8F0] border-l-[3px] border-l-[#047857] bg-[#F8FAFC] px-3 py-1.5 text-[8.5px] leading-snug text-[#334155]">
      <strong className="font-bold text-[#0F172A]">{label}: </strong>
      {children}
    </div>
  );
}

export function PrintSignatureBlocks({
  preparedByText,
  reviewedByTitle = "REVIEWED & APPROVED BY (OWNER ADMIN)",
}: {
  preparedByText: string;
  reviewedByTitle?: string;
}) {
  return (
    <div className="mt-2.5 grid grid-cols-2 gap-4 print-avoid-break">
      <div className="rounded border border-[#CBD5E1] bg-white px-3.5 py-2.5">
        <p className="text-[8px] font-bold uppercase tracking-[0.07em] text-[#475569]">
          PREPARED BY (FARM MANAGER)
        </p>
        <div className="mt-6 flex items-end justify-between gap-3 border-t border-dashed border-[#CBD5E1] pt-1.5 text-[8.5px] text-[#334155]">
          <span className="truncate font-semibold">
            Name &amp; Signature: {preparedByText}
          </span>
          <span className="shrink-0 font-mono text-[#64748B]">
            Date: ____ / ____ / ______
          </span>
        </div>
      </div>

      <div className="rounded border border-[#CBD5E1] bg-white px-3.5 py-2.5">
        <p className="text-[8px] font-bold uppercase tracking-[0.07em] text-[#475569]">
          {reviewedByTitle}
        </p>
        <div className="mt-6 flex items-end justify-between gap-3 border-t border-dashed border-[#CBD5E1] pt-1.5 text-[8.5px] text-[#334155]">
          <span className="font-semibold">
            Name &amp; Signature: ______________________
          </span>
          <span className="shrink-0 font-mono text-[#64748B]">
            Date: ____ / ____ / ______
          </span>
        </div>
      </div>
    </div>
  );
}

export function PrintPageFooter({
  leftText,
  centerText,
  pageNumber,
  totalPages,
}: {
  leftText: string;
  centerText: string;
  pageNumber: number;
  totalPages: number;
}) {
  return (
    <footer className="mt-auto flex items-center justify-between border-t border-[#E2E8F0] pt-1.5 text-[8px] text-[#64748B]">
      <span>{leftText}</span>
      <span>{centerText}</span>
      <span className="font-mono font-semibold text-[#334155]">
        Page {pageNumber} of {totalPages}
      </span>
    </footer>
  );
}

export function HarvestAIQPrintReport({
  children,
}: {
  children: ReactNode;
}) {
  return <div className="hidden print:block text-[#0F172A]">{children}</div>;
}

export function PrintProfitDistributionBlock({
  summary,
  payoutCount,
  title = "Manager Profit Distribution",
  periodLabel,
}: {
  summary: ProfitDistributionSummary;
  payoutCount: number;
  title?: string;
  periodLabel?: string;
}) {
  return (
    <div className="mt-2 rounded border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 print-avoid-break">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-1.5">
        <div className="flex items-center gap-1.5">
          <span className="inline-flex items-center justify-center rounded border border-[#A7F3D0] bg-[#ECFDF5] px-1.5 py-0.5 font-mono text-[7.5px] font-bold uppercase text-[#047857]">
            PAYOUTS
          </span>
          <span className="text-[9px] font-extrabold uppercase tracking-[0.04em] text-[#0F172A]">
            {title}
          </span>
          {periodLabel ? (
            <span className="text-[8px] font-medium text-[#64748B]">
              ({periodLabel})
            </span>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-3 text-[8px] tabular-nums text-[#334155]">
          <span>
            Net Profit:{" "}
            <strong className="font-bold text-[#0F172A]">
              {formatPrintLkrWhole(summary.netProfit)}
            </strong>
          </span>
          <span>
            Distributed:{" "}
            <strong className="font-bold text-[#047857]">
              {formatPrintLkrWhole(summary.totalDistributed)}
            </strong>{" "}
            ({payoutCount})
          </span>
          <span>
            Remaining:{" "}
            <strong
              className={`font-bold ${
                summary.remainingProfit < 0
                  ? "text-[#BE123C]"
                  : "text-[#0F172A]"
              }`}
            >
              {formatPrintLkrWhole(summary.remainingProfit)}
            </strong>
          </span>
        </div>
      </div>

      {summary.managerShares.length === 0 ? (
        <p className="mt-1.5 text-[8px] text-[#64748B]">
          No manager profit payouts recorded for this scope. Remaining
          undistributed balance: {formatPrintLkrWhole(summary.remainingProfit)}.
        </p>
      ) : (
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {summary.managerShares.map((share) => (
            <span
              key={share.managerId}
              className="inline-flex items-center gap-1.5 rounded border border-[#CBD5E1] bg-white px-2 py-0.5 text-[8px] text-[#0F172A]"
            >
              <span className="font-bold">{share.managerName}</span>
              <span className="font-mono text-[7.5px] text-[#64748B]">
                ({share.managerUserCode})
              </span>
              <span className="font-bold tabular-nums text-[#047857]">
                {formatPrintLkrWhole(share.totalAmount)}
              </span>
              <span className="rounded bg-[#ECFDF5] px-1 py-0.2 font-mono text-[7.5px] font-bold text-[#047857]">
                {share.sharePct.toFixed(1)}%
              </span>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
