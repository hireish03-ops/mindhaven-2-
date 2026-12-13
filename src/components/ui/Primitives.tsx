import React from 'react';
import { AlertTriangle, CheckCircle2, Clock, FileCheck2, Search, ShieldCheck, X } from 'lucide-react';

export function ToastBanner({
  toast,
  onDismiss,
}: {
  toast: { type: 'success' | 'error' | 'info'; message: string } | null;
  onDismiss: () => void;
}) {
  if (!toast) return null;
  const styles =
    toast.type === 'error'
      ? 'bg-white border-[#C85A54] text-[#8E3530]'
      : toast.type === 'info'
      ? 'bg-white border-[#334B67] text-[#334B67]'
      : 'bg-white border-[#78A99B] text-[#285447]';

  return (
    <div className="fixed bottom-5 right-5 z-50 max-w-md w-full px-4 pointer-events-auto">
      <div className={`flex items-start justify-between gap-3 px-4 py-3.5 rounded-xl border shadow-lg ${styles}`}>
        <div className="flex items-start gap-2.5 text-sm font-medium">
          {toast.type === 'error' ? (
            <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
          )}
          <span>{toast.message}</span>
        </div>
        <button
          onClick={onDismiss}
          aria-label="Dismiss notification"
          className="p-1 text-[#343B43]/60 hover:text-[#343B43] rounded"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}

/**
 * Zero-pill status indicator: pairs semantic text color with an explicit icon (never color alone, never pill boxes).
 */
export function StatusLabel({ status }: { status: string }) {
  const normalized = status.toLowerCase();
  if (['resolved', 'closed', 'accepted', 'completed', 'active'].includes(normalized)) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#2E6B58]">
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
        <span>{status}</span>
      </span>
    );
  }
  if (['action recommended', 'high concern', 'urgent', 'declined', 'revoked', 'deactivated'].includes(normalized)) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#9A5B13]">
        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
        <span>{status}</span>
      </span>
    );
  }
  if (['investigation in progress', 'assigned to investigator', 'in progress', 'report submitted'].includes(normalized)) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#334B67]">
        <Search className="w-3.5 h-3.5 shrink-0" />
        <span>{status}</span>
      </span>
    );
  }
  if (['low concern'].includes(normalized)) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#2E6B58]">
        <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
        <span>{status}</span>
      </span>
    );
  }
  if (['moderate concern', 'additional information required', 'proposed alternative', 'rescheduled'].includes(normalized)) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#9B6B16]">
        <FileCheck2 className="w-3.5 h-3.5 shrink-0" />
        <span>{status}</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#52606D]">
      <Clock className="w-3.5 h-3.5 shrink-0" />
      <span>{status}</span>
    </span>
  );
}

export function KpiCard({
  label,
  value,
  subtext,
}: {
  label: string;
  value: string | number;
  subtext?: string;
}) {
  return (
    <div className="bg-white border border-[#E2E8E5] rounded-xl p-5 flex flex-col justify-between gap-2">
      <span className="text-xs font-medium text-[#52606D]">{label}</span>
      <span className="text-2xl font-bold text-[#334B67] font-mono-num tabular-nums">{value}</span>
      {subtext && <span className="text-xs text-[#64748B]">{subtext}</span>}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
}: {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="bg-white border border-[#E2E8E5] rounded-xl p-10 text-center space-y-3">
      <h3 className="text-base font-semibold text-[#334B67]">{title}</h3>
      <p className="text-sm text-[#52606D] max-w-md mx-auto">{description}</p>
      {actionLabel && onAction && (
        <div className="pt-2">
          <button
            onClick={onAction}
            className="px-4 py-2 bg-[#334B67] text-white text-sm font-medium rounded-lg hover:bg-[#293D54] transition-colors whitespace-nowrap"
          >
            {actionLabel}
          </button>
        </div>
      )}
    </div>
  );
}

export function Modal({
  open,
  title,
  onClose,
  children,
  maxWidth = 'max-w-2xl',
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1F2933]/45 p-4 overflow-y-auto">
      <div className={`bg-white border border-[#E2E8E5] rounded-xl w-full ${maxWidth} max-h-[90vh] flex flex-col shadow-xl`}>
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E2E8E5]">
          <h3 className="text-lg font-semibold text-[#334B67]">{title}</h3>
          <button
            onClick={onClose}
            aria-label="Close dialog"
            className="p-1.5 text-[#52606D] hover:text-[#343B43] rounded-lg hover:bg-[#F6F8F7]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-6 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}
