import React from 'react';
import { AlertSeverity, RiskCategory, RushLevel } from '../../types/rushwise';

export const RushBadge: React.FC<{ level: RushLevel; score?: number }> = ({ level, score }) => {
  const styles: Record<RushLevel, string> = {
    HIGH: 'bg-[#7A2E1D] text-[#FFF9F4] border-[#5B1F12]',
    NORMAL: 'bg-[#F1E6D6] text-[#3B2618] border-[#C5B097]',
    LOW: 'bg-[#FFFFFF] text-[#7D6452] border-[#D8CBB8]',
  };
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-sm text-[11px] font-semibold border tracking-[0.12em] uppercase ${styles[level]}`}
    >
      <span
        className={`w-1.5 h-1.5 rounded-full ${
          level === 'HIGH' ? 'bg-[#F8D9CF]' : level === 'NORMAL' ? 'bg-[#6B4226]' : 'bg-[#A68F7B]'
        }`}
      />
      {level} RUSH{score !== undefined ? ` · ${score}/100` : ''}
    </span>
  );
};

export const RiskBadge: React.FC<{ risk: RiskCategory }> = ({ risk }) => {
  const styles: Record<RiskCategory, string> = {
    CRITICAL: 'bg-[#7A2E1D] text-[#FFF9F4] border-[#5B1F12]',
    'HIGH RISK': 'bg-[#F5E4D3] text-[#7C4418] border-[#C78F5E]',
    'MODERATE RISK': 'bg-[#F4EDE2] text-[#4E3728] border-[#CBB8A1]',
    'LOW RISK': 'bg-[#FFFFFF] text-[#5C3A21] border-[#D6C7B4]',
  };
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-sm text-[10px] font-semibold border tracking-[0.08em] uppercase ${styles[risk]}`}
    >
      {risk}
    </span>
  );
};

export const SeverityBadge: React.FC<{ severity: AlertSeverity }> = ({ severity }) => {
  const styles: Record<AlertSeverity, string> = {
    CRITICAL: 'bg-[#7A2E1D] text-[#FFF9F4] border-[#5B1F12]',
    HIGH: 'bg-[#F5E4D3] text-[#7C4418] border-[#C78F5E]',
    MODERATE: 'bg-[#F4EDE2] text-[#4E3728] border-[#CBB8A1]',
    INFO: 'bg-[#FFFFFF] text-[#7D6452] border-[#D8CBB8]',
  };
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-sm text-[10px] font-semibold border tracking-[0.1em] uppercase ${styles[severity]}`}
    >
      {severity}
    </span>
  );
};

export const KpiCard: React.FC<{
  label: string;
  value: string | number;
  sublabel?: string;
  accent?: 'emerald' | 'amber' | 'red' | 'slate';
  icon?: React.ReactNode;
}> = ({ label, value, sublabel, accent = 'slate', icon }) => {
  const topBorder = {
    emerald: 'border-t-2 border-t-[#3A2314]',
    amber: 'border-t-2 border-t-[#9C5B21]',
    red: 'border-t-2 border-t-[#7A2E1D]',
    slate: 'border-t border-t-[#D5C6B3]',
  }[accent];

  const isCompact = String(value).length > 16;

  return (
    <div
      className={`texture-paper border border-[#DDD0C0] ${topBorder} rounded-sm p-4 shadow-[0_1px_2px_rgba(36,23,16,0.04)] flex flex-col justify-between`}
    >
      <div className="flex items-center justify-between text-[10px] font-semibold text-[#7D6452] uppercase tracking-[0.16em]">
        <span>{label}</span>
        {icon && <span className="text-[#6E4F3A]">{icon}</span>}
      </div>
      <div
        className={`mt-2.5 font-editorial font-bold text-[#1E130D] tabular-nums tracking-tight ${
          isCompact ? 'text-xl leading-snug' : 'text-2xl'
        }`}
      >
        {value}
      </div>
      {sublabel && <div className="mt-1.5 text-[11px] text-[#6E4F3A] leading-snug">{sublabel}</div>}
    </div>
  );
};

export const SectionCard: React.FC<{
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  variant?: 'paper' | 'parchment';
}> = ({ title, subtitle, action, children, className = '', variant = 'paper' }) => (
  <section
    className={`${
      variant === 'parchment' ? 'texture-parchment' : 'texture-paper'
    } border border-[#D8CBB8] rounded-sm p-5 shadow-[0_1px_3px_rgba(36,23,16,0.04)] print-card ${className}`}
  >
    <div className="flex flex-wrap items-start justify-between gap-3 pb-3 mb-4 border-b border-[#E6DACB]">
      <div>
        <h2 className="font-editorial text-base font-bold text-[#1E130D] tracking-tight">{title}</h2>
        {subtitle && <p className="text-xs text-[#6E4F3A] mt-0.5">{subtitle}</p>}
      </div>
      {action}
    </div>
    {children}
  </section>
);
