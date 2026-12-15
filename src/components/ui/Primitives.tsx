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
      ? 'bg-white border-[#E11D48]/40 text-[#BE123C] shadow-[#E11D48]/10'
      : toast.type === 'info'
      ? 'bg-white border-[#3730A3]/35 text-[#3730A3] shadow-[#3730A3]/10'
      : 'bg-white border-[#16A34A]/40 text-[#15803D] shadow-[#16A34A]/10';

  return (
    <div className="fixed bottom-5 right-5 z-50 max-w-md w-full px-4 pointer-events-auto">
      <div className={`flex items-start justify-between gap-3 px-4 py-3.5 rounded-2xl border shadow-xl ${styles}`}>
        <div className="flex items-start gap-2.5 text-sm font-medium">
          {toast.type === 'error' ? (
            <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0 text-[#E11D48]" />
          ) : toast.type === 'info' ? (
            <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0 text-[#3730A3]" />
          ) : (
            <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0 text-[#16A34A]" />
          )}
          <span>{toast.message}</span>
        </div>
        <button
          onClick={onDismiss}
          aria-label="Dismiss notification"
          className="p-1 text-[#565472] hover:text-[#25243A] rounded-lg hover:bg-[#F8F7FC]"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}

/**
 * Accessible status indicator: always pairs semantic color with an explicit icon and label (never color alone).
 */
export function StatusLabel({ status }: { status: string }) {
  const normalized = status.toLowerCase();
  if (['resolved', 'closed', 'accepted', 'completed', 'active'].includes(normalized)) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#15803D]">
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-[#16A34A]" />
        <span>{status}</span>
      </span>
    );
  }
  if (['high concern', 'urgent', 'declined', 'revoked', 'deactivated'].includes(normalized)) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#BE123C]">
        <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-[#E11D48]" />
        <span>{status}</span>
      </span>
    );
  }
  if (['action recommended', 'moderate concern', 'additional information required', 'proposed alternative', 'rescheduled'].includes(normalized)) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#B45309]">
        <FileCheck2 className="w-3.5 h-3.5 shrink-0 text-[#F59E0B]" />
        <span>{status}</span>
      </span>
    );
  }
  if (['investigation in progress', 'assigned to investigator', 'in progress', 'report submitted'].includes(normalized)) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#3730A3]">
        <Search className="w-3.5 h-3.5 shrink-0 text-[#3730A3]" />
        <span>{status}</span>
      </span>
    );
  }
  if (['low concern'].includes(normalized)) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F766E]">
        <ShieldCheck className="w-3.5 h-3.5 shrink-0 text-[#0D9488]" />
        <span>{status}</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#565472]">
      <Clock className="w-3.5 h-3.5 shrink-0 text-[#787596]" />
      <span>{status}</span>
    </span>
  );
}

export function KpiCard({
  label,
  value,
  subtext,
  tone = 'indigo',
}: {
  label: string;
  value: string | number;
  subtext?: string;
  tone?: 'indigo' | 'teal' | 'coral' | 'emerald' | 'amber';
}) {
  const accentMap: Record<string, string> = {
    indigo: 'from-[#3730A3] to-[#6366F1]',
    teal: 'from-[#0D9488] to-[#14B8A6]',
    coral: 'from-[#F97360] to-[#FB923C]',
    emerald: 'from-[#16A34A] to-[#22C55E]',
    amber: 'from-[#F59E0B] to-[#FBBF24]',
  };
  return (
    <div className="bg-white border border-[#E5E3F1] rounded-2xl p-5 flex flex-col justify-between gap-2 shadow-[0_2px_10px_rgba(37,36,58,0.03)] hover:shadow-[0_6px_20px_rgba(55,48,163,0.08)] hover:border-[#3730A3]/25 transition-all relative overflow-hidden">
      <div className={`h-1 w-10 rounded-full bg-gradient-to-r ${accentMap[tone]}`} aria-hidden="true" />
      <span className="text-xs font-medium text-[#565472] pt-0.5">{label}</span>
      <span className="text-2xl font-bold text-[#25243A] font-mono-num tabular-nums">{value}</span>
      {subtext && <span className="text-xs text-[#787596]">{subtext}</span>}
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
    <div className="bg-white border border-[#E5E3F1] rounded-2xl p-10 text-center space-y-3 shadow-[0_2px_12px_rgba(37,36,58,0.03)]">
      <h3 className="text-base font-semibold text-[#3730A3]">{title}</h3>
      <p className="text-sm text-[#565472] max-w-md mx-auto">{description}</p>
      {actionLabel && onAction && (
        <div className="pt-2">
          <button
            onClick={onAction}
            className="px-5 py-2.5 bg-gradient-to-r from-[#3730A3] to-[#4338CA] text-white text-sm font-semibold rounded-xl hover:from-[#312E81] hover:to-[#3730A3] shadow-sm transition-all whitespace-nowrap"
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#25243A]/50 backdrop-blur-[2px] p-4 overflow-y-auto">
      <div className={`bg-white border border-[#E5E3F1] rounded-2xl w-full ${maxWidth} max-h-[90vh] flex flex-col shadow-2xl shadow-[#3730A3]/10`}>
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E5E3F1] bg-gradient-to-r from-[#F8F7FC] to-white rounded-t-2xl">
          <h3 className="text-lg font-bold text-[#3730A3]">{title}</h3>
          <button
            onClick={onClose}
            aria-label="Close dialog"
            className="p-1.5 text-[#565472] hover:text-[#25243A] rounded-lg hover:bg-[#E5E3F1]/50"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-6 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}
