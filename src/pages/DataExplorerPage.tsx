import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, Cpu, Database, RefreshCw, Upload, XCircle } from 'lucide-react';
import { KpiCard, SectionCard } from '../components/ui/Badges';
import { useRushwise } from '../context/RushwiseContext';
import { MODEL_ARTIFACT } from '../engine/mlInference';

export const DataExplorerPage: React.FC = () => {
  const { dataset, engineered, reloadBundled, uploadCustomCsvs, loading, error } = useRushwise();

  const [ordersFileText, setOrdersFileText] = useState<string | null>(null);
  const [prepFileText, setPrepFileText] = useState<string | null>(null);
  const [calFileText, setCalFileText] = useState<string | null>(null);
  const [uploadNames, setUploadNames] = useState<{ orders?: string; prep?: string; cal?: string }>({});

  const handleFileChange = (kind: 'orders' | 'prep' | 'cal', file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result ?? '');
      if (kind === 'orders') setOrdersFileText(text);
      if (kind === 'prep') setPrepFileText(text);
      if (kind === 'cal') setCalFileText(text);
      setUploadNames((prev) => ({ ...prev, [kind]: file.name }));
    };
    reader.readAsText(file);
  };

  const canIngestCustom = Boolean(ordersFileText && prepFileText && calFileText);
  const summary = dataset?.summary;
  const hw = MODEL_ARTIFACT.meta.hardware;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          label="Total Order Records"
          value={summary ? summary.totalOrderRows.toLocaleString() : '—'}
          sublabel={summary ? `${summary.totalOrderUnits.toLocaleString()} total units across ${summary.channels.length} channels` : ''}
          accent="emerald"
        />
        <KpiCard
          label="Menu Items & Prep Rows"
          value={summary ? `${summary.uniqueMenuItems} items` : '—'}
          sublabel={summary ? `${summary.totalPreparationRows.toLocaleString()} preparation records` : ''}
          accent="slate"
        />
        <KpiCard
          label="Date Range & Coverage"
          value={summary ? `${summary.calendarCoveragePct}%` : '—'}
          sublabel={
            summary
              ? `${summary.dateMin} → ${summary.dateMax} (${summary.totalCalendarDays}/${summary.calendarSpanDays} days)`
              : ''
          }
          accent="emerald"
        />
        <KpiCard
          label="Data Quality Status"
          value={summary?.qualityStatus ?? '—'}
          sublabel={
            summary
              ? `${summary.totalMissingValues} missing values · ${summary.unknownMenuItems.length} item mismatches`
              : ''
          }
          accent={
            summary?.qualityStatus === 'HEALTHY'
              ? 'emerald'
              : summary?.qualityStatus === 'WARNINGS'
              ? 'amber'
              : 'red'
          }
        />
      </div>

      <SectionCard
        title="CSV Data Ingestion Engine (PapaParse)"
        subtitle="Upload all three CSV files independently or reload the bundled 180-day synthetic dataset"
        action={
          <button
            onClick={() => void reloadBundled()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm text-xs font-semibold bg-[#3A2314] text-[#FFFDF9] hover:bg-[#241710] disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Load Bundled Synthetic Datasets
          </button>
        }
      >
        {error && (
          <div className="mb-4 p-3 rounded-sm bg-[#F8E8E3] border border-[#7A2E1D] text-xs text-[#7A2E1D]">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[
            {
              key: 'orders' as const,
              label: '1. orders.csv',
              cols: 'date, time_period, menu_item, item_category, quantity_ordered, order_channel',
              fileLabel: uploadNames.orders,
            },
            {
              key: 'prep' as const,
              label: '2. menu_preparation.csv',
              cols: 'date, time_period, menu_item, quantity_prepared, quantity_sold, unsold_quantity, shortage_quantity',
              fileLabel: uploadNames.prep,
            },
            {
              key: 'cal' as const,
              label: '3. calendar.csv',
              cols: 'date, day_of_week, is_weekend, is_holiday, is_festival_or_event, is_promotion',
              fileLabel: uploadNames.cal,
            },
          ].map((slot) => (
            <label
              key={slot.key}
              className="block texture-weave border border-dashed border-[#B59E84] hover:border-[#3A2314] rounded-sm p-4 cursor-pointer transition-colors"
            >
              <div className="flex items-center justify-between text-xs font-semibold text-[#1E130D] mb-1">
                <span>{slot.label}</span>
                <Upload className="w-3.5 h-3.5 text-[#5C3A21]" />
              </div>
              <p className="text-[11px] text-[#6E4F3A] mb-2 leading-snug">{slot.cols}</p>
              <div className="text-[11px] font-mono text-[#3A2314] font-semibold">
                {slot.fileLabel ? `Staged: ${slot.fileLabel}` : 'Click to select CSV file...'}
              </div>
              <input
                type="file"
                accept=".csv,text/csv"
                className="hidden"
                onChange={(e) => handleFileChange(slot.key, e.target.files?.[0])}
              />
            </label>
          ))}
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-[#6E4F3A]">
            Active Source: <strong className="text-[#1E130D]">{dataset?.sourceLabel ?? 'None'}</strong>
          </div>
          <button
            disabled={!canIngestCustom}
            onClick={() => {
              if (ordersFileText && prepFileText && calFileText) {
                uploadCustomCsvs(ordersFileText, prepFileText, calFileText, 'Custom Uploaded CSV Bundle');
              }
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-sm text-xs font-semibold bg-[#6B4226] text-[#FFFDF9] hover:bg-[#3A2314] disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Database className="w-3.5 h-3.5" /> Validate & Ingest Uploaded CSVs
          </button>
        </div>
      </SectionCard>

      {summary && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          <SectionCard
            title="Validation Diagnostics & Quality Checks"
            subtitle="Schema, date format, non-negativity, duplicate keys, missing dates & cross-file consistency"
          >
            <div className="space-y-2.5">
              {summary.issues.map((iss) => {
                const icon =
                  iss.severity === 'error' ? (
                    <XCircle className="w-4 h-4 text-[#7A2E1D] shrink-0" />
                  ) : iss.severity === 'warning' ? (
                    <AlertTriangle className="w-4 h-4 text-[#9C5B21] shrink-0" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4 text-[#3A2314] shrink-0" />
                  );
                return (
                  <div
                    key={iss.id}
                    className="bg-[#FAF7F2] border border-[#D8CBB8] rounded-sm p-3 flex items-start gap-2.5 text-xs"
                  >
                    {icon}
                    <div>
                      <div className="font-semibold text-[#1E130D]">
                        [{iss.file}] {iss.code}
                      </div>
                      <p className="text-[#4E3728] mt-0.5">{iss.message}</p>
                      {iss.examples && iss.examples.length > 0 && (
                        <div className="text-[11px] font-mono text-[#7D6452] mt-1">
                          Examples: {iss.examples.join(', ')}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </SectionCard>

          <SectionCard
            title="Per-File Metrics & Train/Test Coverage"
            subtitle="Strict chronological split guarantees zero future target leakage"
            variant="parchment"
          >
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b-2 border-[#2C1D14] text-[#7D6452] uppercase text-[10px] tracking-[0.1em]">
                    <th className="py-2 px-2">File</th>
                    <th className="py-2 px-2 text-right">Rows</th>
                    <th className="py-2 px-2 text-right">Missing</th>
                    <th className="py-2 px-2 text-right">Bad Dates</th>
                    <th className="py-2 px-2 text-right">Dup Keys</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DDD0C0]">
                  {[summary.files.orders, summary.files.preparation, summary.files.calendar].map((f) => (
                    <tr key={f.fileName}>
                      <td className="py-2 px-2 font-mono font-semibold text-[#1E130D]">{f.fileName}</td>
                      <td className="py-2 px-2 text-right font-mono">{f.rowCount.toLocaleString()}</td>
                      <td className="py-2 px-2 text-right font-mono">{f.missingValues}</td>
                      <td className="py-2 px-2 text-right font-mono">{f.invalidDates}</td>
                      <td className="py-2 px-2 text-right font-mono">{f.duplicateIds}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mt-4 bg-[#FFFFFF] border border-[#D8CBB8] rounded-sm p-3.5 space-y-2 text-xs">
              <div className="flex items-center gap-1.5 text-[#3A2314] font-semibold">
                <Cpu className="w-3.5 h-3.5" /> Offline Training & Browser Inference Audit
              </div>
              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <div>
                  <span className="text-[#7D6452] block">Train Window (80%)</span>
                  <span className="font-mono font-semibold text-[#1E130D]">
                    {MODEL_ARTIFACT.meta.warmup_cutoff} → {engineered?.splitDate} ({MODEL_ARTIFACT.meta.train_days}d)
                  </span>
                </div>
                <div>
                  <span className="text-[#7D6452] block">Chronological Test (20%)</span>
                  <span className="font-mono font-semibold text-[#1E130D]">
                    {engineered?.splitDate} → {engineered?.latestDate} ({MODEL_ARTIFACT.meta.test_days}d)
                  </span>
                </div>
                <div>
                  <span className="text-[#7D6452] block">Hardware Probe</span>
                  <span className="font-mono font-semibold text-[#1E130D]">
                    {hw.nvidia_gpu ? `${hw.nvidia_gpu} (${hw.vram_mib})` : 'CPU Only'}
                  </span>
                </div>
                <div>
                  <span className="text-[#7D6452] block">Training Device</span>
                  <span className="font-mono font-semibold text-[#1E130D]">
                    CPU ({hw.sklearn_version ? `sklearn ${hw.sklearn_version}` : 'scikit-learn'})
                  </span>
                </div>
              </div>
              <p className="text-[11px] text-[#6E4F3A] pt-1 border-t border-[#EAE0D3]">{hw.note}</p>
            </div>
          </SectionCard>
        </div>
      )}
    </div>
  );
};
