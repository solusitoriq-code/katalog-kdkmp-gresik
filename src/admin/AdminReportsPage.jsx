import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  ChevronDown,
  Download,
  Printer,
  Lock,
  AlertTriangle,
} from 'lucide-react';
import { useInRouterContext, useLocation } from 'react-router';
import {
  Badge,
  Button,
  DateText,
  EmptyState,
  Money,
  Num,
  Select,
  Sheet,
  Skeleton,
} from '../components/ui';
import {
  getInventoryExportData,
  getOperationalReport,
  getSalesExportData,
} from '../lib/api';
import { useQuery } from '../lib/hooks/useQuery';
import { getJakartaTodayDateString, shiftIsoDate } from '../lib/inventory';
import { downloadOperationalReportCsv } from '../lib/reportCsv';
import { useAuth } from './AuthContext';

const REPORT_TABS = [
  { id: 'sales', label: 'Penjualan' },
  { id: 'inventory', label: 'Persediaan' },
];

const SALES_CSV_OPTIONS = [
  { id: 'transactions', label: 'Per Transaksi' },
  { id: 'transaction_items', label: 'Detail Item Transaksi' },
  { id: 'product_sales', label: 'Rekap per Produk' },
  { id: 'daily', label: 'Rekap Harian' },
];

const INVENTORY_CSV_OPTIONS = [
  { id: 'all_products', label: 'Semua Stok Produk' },
  { id: 'low_stock', label: 'Stok Menipis' },
  { id: 'stock_movements', label: 'Detail Mutasi Stok' },
  { id: 'movements', label: 'Ringkasan Mutasi Stok' },
  { id: 'manual_adjustments', label: 'Edit Manual Stok' },
];

const VALID_TABS = new Set(REPORT_TABS.map((t) => t.id));

const DATE_PRESETS = [
  { id: 'today', label: 'Hari ini' },
  { id: '7d', label: '7 Hari' },
  { id: '30d', label: '30 Hari' },
  { id: 'month', label: 'Bulan ini' },
  { id: 'custom', label: 'Kustom' },
];

function computePresetRange(presetId, todayStr) {
  if (presetId === 'today') return { from: todayStr, to: todayStr };
  if (presetId === '30d') return { from: shiftIsoDate(todayStr, -29), to: todayStr };
  if (presetId === 'month') return { from: `${todayStr.slice(0, 7)}-01`, to: todayStr };
  return { from: shiftIsoDate(todayStr, -6), to: todayStr };
}

function useOptionalAuth() {
  try {
    return useAuth();
  } catch {
    return null;
  }
}

function useRouterSearch() {
  const inRouter = useInRouterContext();
  // eslint-disable-next-line react-hooks/rules-of-hooks
  const loc = inRouter ? useLocation() : null;
  return loc?.search || '';
}

function resolveTabParam(searchStr, fallbackSection) {
  if (searchStr) {
    const params = new URLSearchParams(searchStr);
    const tab = String(params.get('tab') || '').trim().toLowerCase();
    if (VALID_TABS.has(tab)) return tab;
  }
  const cleanFallback = String(fallbackSection || '').trim().toLowerCase();
  return VALID_TABS.has(cleanFallback) ? cleanFallback : 'sales';
}

function MetricCard({ label, children, badge = null, toneClass = 'text-text', footer = null }) {
  return (
    <div className="flex flex-col justify-between gap-1.5 rounded-xl border border-border bg-surface p-3 sm:gap-2 sm:p-4">
      <div className="flex items-center justify-between gap-1.5">
        <span className="text-[11px] sm:text-xs font-medium text-text-2 leading-tight">{label}</span>
        {badge}
      </div>
      <div className={`text-lg font-bold sm:text-xl md:text-2xl ${toneClass}`}>{children}</div>
      {footer ? <div className="text-[11px] sm:text-xs text-text-3 leading-snug">{footer}</div> : null}
    </div>
  );
}

function SectionCard({ title, action = null, children }) {
  return (
    <section className="rounded-xl border border-border bg-surface p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-bold text-text">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

function MiniCsvButton({ label = 'CSV', disabled = false, onClick }) {
  return (
    <Button
      type="button"
      variant="secondary"
      size="sm"
      disabled={disabled}
      className="no-print min-h-11"
      onClick={onClick}
    >
      <Download className="h-3.5 w-3.5" aria-hidden="true" />
      <span>{label}</span>
    </Button>
  );
}

function CsvExportMenu({
  options = [],
  disabled = false,
  isExporting = false,
  isOpen = false,
  onToggle,
  onClose,
  onSelect,
}) {
  const containerRef = useRef(null);
  const [useMobileSheet, setUseMobileSheet] = useState(false);

  useEffect(() => {
    if (!isOpen || useMobileSheet) return undefined;
    const handlePointerDown = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        onClose();
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, useMobileSheet, onClose]);

  const handleToggleClick = () => {
    if (!isOpen && typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      setUseMobileSheet(window.matchMedia('(max-width: 639px)').matches);
    }
    onToggle();
  };

  return (
    <div ref={containerRef} className="relative flex-1 sm:flex-initial">
      <Button
        type="button"
        variant="secondary"
        disabled={disabled}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        onClick={handleToggleClick}
        className="min-h-11 w-full sm:w-auto"
      >
        <Download className="h-4 w-4" aria-hidden="true" />
        <span>{isExporting ? 'Menyiapkan CSV...' : 'Unduh CSV'}</span>
        <ChevronDown className="h-4 w-4" aria-hidden="true" />
      </Button>

      {isOpen && !useMobileSheet && (
        <div
          role="menu"
          aria-label="Pilihan unduh CSV"
          className="absolute left-0 z-30 mt-1.5 w-60 max-w-[calc(100vw-2rem)] rounded-xl border border-border bg-surface p-1.5 shadow-lg sm:left-auto sm:right-0"
        >
          {options.map((opt) => (
            <button
              key={opt.id}
              type="button"
              role="menuitem"
              onClick={() => {
                onClose();
                onSelect(opt.id);
              }}
              className="flex min-h-11 w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-semibold text-text transition-colors hover:bg-surface-3 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5 shrink-0 text-text-2" aria-hidden="true" />
              <span>{opt.label}</span>
            </button>
          ))}
        </div>
      )}

      {useMobileSheet && (
        <Sheet
          open={isOpen}
          onClose={onClose}
          title="Unduh CSV"
        >
          <div role="menu" aria-label="Pilihan unduh CSV" className="space-y-2">
            {options.map((opt) => (
              <button
                key={opt.id}
                type="button"
                role="menuitem"
                onClick={() => {
                  onClose();
                  onSelect(opt.id);
                }}
                className="flex min-h-11 w-full items-center gap-3 rounded-lg border border-border bg-surface px-3.5 py-2.5 text-left text-sm font-semibold text-text transition-colors hover:bg-surface-3 cursor-pointer"
              >
                <Download className="h-4 w-4 shrink-0 text-primary-700" aria-hidden="true" />
                <span>{opt.label}</span>
              </button>
            ))}
          </div>
        </Sheet>
      )}
    </div>
  );
}

function DailySalesChart({ daily = [] }) {
  const list = Array.isArray(daily) ? daily : [];
  const maxSales = list.reduce((m, d) => Math.max(m, Number(d?.net_sales || 0)), 0);

  return (
    <SectionCard
      title="Grafik Penjualan Harian"
      action={
        <span className="text-xs font-medium text-text-3">
          Tertinggi: <Money value={maxSales} />
        </span>
      }
    >
      <div className="w-full overflow-x-auto pb-1">
        <div
          className={`flex h-44 items-end gap-2 md:gap-3 ${
            list.length > 14 ? 'min-w-[560px]' : 'min-w-full'
          }`}
        >
          {list.length === 0 ? (
            <div className="flex h-full w-full items-center justify-center text-xs text-text-3">
              Belum ada data penjualan.
            </div>
          ) : (
            list.map((day) => {
              const net = Number(day?.net_sales || 0);
              const heightPct =
                maxSales > 0 && net > 0 ? Math.max(10, Math.round((net / maxSales) * 100)) : 0;
              return (
                <div
                  key={day.date}
                  className="group flex h-full min-w-0 flex-1 flex-col items-center justify-end"
                  title={`${day.date}: ${day.order_count} nota`}
                >
                  <Num
                    value={day.order_count || 0}
                    className={`mb-1 text-[10px] font-bold tabular-nums ${
                      day.order_count > 0 ? 'text-text-2' : 'text-transparent select-none'
                    }`}
                  />
                  <div className="flex h-32 w-full items-end justify-center">
                    {net > 0 ? (
                      <div
                        style={{ height: `${heightPct}%` }}
                        className="w-full max-w-[28px] rounded-t bg-primary-700 transition-all duration-300"
                      />
                    ) : (
                      <div className="h-1 w-full max-w-[28px] rounded-t bg-border/70" />
                    )}
                  </div>
                  <span className="mt-2 text-[10px] font-medium text-text-3 tabular-nums">
                    {day.day_label}
                  </span>
                </div>
              );
            })
          )}
        </div>
      </div>
    </SectionCard>
  );
}

function SuperAdminAreaSection({
  section,
  byVillage = [],
  bySubdistrict = [],
  isExportingCsv = false,
  onDownloadVillageCsv,
}) {
  const villagesList = Array.isArray(byVillage) ? byVillage : [];
  const subList = Array.isArray(bySubdistrict) ? bySubdistrict : [];

  return (
    <div className="space-y-4">
      <SectionCard
        title="Rekap per KDKMP"
        action={
          villagesList.length > 0 ? (
            <MiniCsvButton
              label="CSV KDKMP"
              disabled={isExportingCsv}
              onClick={onDownloadVillageCsv}
            />
          ) : null
        }
      >
        {villagesList.length === 0 ? (
          <p className="text-xs text-text-3">Belum ada data KDKMP.</p>
        ) : (
          <>
            <ul className="divide-y divide-border md:hidden print:hidden" aria-label="Rekap per KDKMP mobile">
              {villagesList.map((row) => (
                <li
                  key={row.village_id}
                  className="flex items-start justify-between gap-3 py-2.5 first:pt-0 last:pb-0 text-xs"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-text">{row.village_name}</p>
                    <p className="mt-0.5 text-text-3">Kec. {row.subdistrict_name}</p>
                  </div>
                  <div className="shrink-0 text-right tabular-nums">
                    {section === 'sales' ? (
                      <>
                        <div className="text-sm font-bold text-primary-700">
                          <Money value={row.net_sales} />
                        </div>
                        <div className="text-text-3">
                          <Num value={row.order_count} /> nota
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="font-semibold text-text">
                          <Num value={row.total_sku} /> SKU · <Num value={row.total_units} /> unit
                        </div>
                        <div className={Number(row.low_stock_count || 0) > 0 ? 'font-semibold text-warn-700' : 'text-text-3'}>
                          Menipis: <Num value={row.low_stock_count} />
                        </div>
                      </>
                    )}
                  </div>
                </li>
              ))}
            </ul>

            <div className="hidden overflow-x-auto md:block print:block">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-border text-text-3">
                    <th className="py-2 pr-3 font-medium">KDKMP</th>
                    <th className="py-2 pr-3 font-medium">Kec.</th>
                    {section === 'sales' ? (
                      <>
                        <th className="py-2 pr-3 text-right font-medium">Nota</th>
                        <th className="py-2 text-right font-medium">Omzet Bersih</th>
                      </>
                    ) : (
                      <>
                        <th className="py-2 pr-3 text-right font-medium">SKU</th>
                        <th className="py-2 pr-3 text-right font-medium">Total Unit</th>
                        <th className="py-2 text-right font-medium">Menipis</th>
                      </>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/70">
                  {villagesList.map((row) => (
                    <tr key={row.village_id}>
                      <td className="py-2.5 pr-3 font-medium text-text">{row.village_name}</td>
                      <td className="py-2.5 pr-3 text-text-2">{row.subdistrict_name}</td>
                      {section === 'sales' ? (
                        <>
                          <td className="py-2.5 pr-3 text-right tabular-nums">
                            <Num value={row.order_count} />
                          </td>
                          <td className="py-2.5 text-right font-semibold text-text tabular-nums">
                            <Money value={row.net_sales} />
                          </td>
                        </>
                      ) : (
                        <>
                          <td className="py-2.5 pr-3 text-right tabular-nums">
                            <Num value={row.total_sku} />
                          </td>
                          <td className="py-2.5 pr-3 text-right tabular-nums">
                            <Num value={row.total_units} />
                          </td>
                          <td className="py-2.5 text-right font-semibold text-text tabular-nums">
                            <Num value={row.low_stock_count} />
                          </td>
                        </>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </SectionCard>

      {subList.length > 0 && (
        <SectionCard title="Rekap per Kecamatan">
          <ul className="divide-y divide-border md:hidden print:hidden" aria-label="Rekap per kecamatan mobile">
            {subList.map((row) => (
              <li
                key={row.subdistrict_id}
                className="flex items-start justify-between gap-3 py-2.5 first:pt-0 last:pb-0 text-xs"
              >
                <span className="truncate text-sm font-semibold text-text">
                  Kec. {row.subdistrict_name}
                </span>
                <div className="shrink-0 text-right tabular-nums">
                  {section === 'sales' ? (
                    <>
                      <div className="text-sm font-bold text-primary-700">
                        <Money value={row.net_sales} />
                      </div>
                      <div className="text-text-3">
                        <Num value={row.order_count} /> nota
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="font-semibold text-text">
                        <Num value={row.total_sku} /> SKU · <Num value={row.total_units} /> unit
                      </div>
                      <div className={Number(row.low_stock_count || 0) > 0 ? 'font-semibold text-warn-700' : 'text-text-3'}>
                        Menipis: <Num value={row.low_stock_count} />
                      </div>
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>

          <div className="hidden overflow-x-auto md:block print:block">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-border text-text-3">
                  <th className="py-2 pr-3 font-medium">Kecamatan</th>
                  {section === 'sales' ? (
                    <>
                      <th className="py-2 pr-3 text-right font-medium">Nota</th>
                      <th className="py-2 text-right font-medium">Omzet Bersih</th>
                    </>
                  ) : (
                    <>
                      <th className="py-2 pr-3 text-right font-medium">SKU</th>
                      <th className="py-2 pr-3 text-right font-medium">Total Unit</th>
                      <th className="py-2 text-right font-medium">Menipis</th>
                    </>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {subList.map((row) => (
                  <tr key={row.subdistrict_id}>
                    <td className="py-2.5 pr-3 font-medium text-text">
                      Kec. {row.subdistrict_name}
                    </td>
                    {section === 'sales' ? (
                      <>
                        <td className="py-2.5 pr-3 text-right tabular-nums">
                          <Num value={row.order_count} />
                        </td>
                        <td className="py-2.5 text-right font-semibold text-text tabular-nums">
                          <Money value={row.net_sales} />
                        </td>
                      </>
                    ) : (
                      <>
                        <td className="py-2.5 pr-3 text-right tabular-nums">
                          <Num value={row.total_sku} />
                        </td>
                        <td className="py-2.5 pr-3 text-right tabular-nums">
                          <Num value={row.total_units} />
                        </td>
                        <td className="py-2.5 text-right font-semibold text-text tabular-nums">
                          <Num value={row.low_stock_count} />
                        </td>
                      </>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SectionCard>
      )}
    </div>
  );
}

function SalesReportView({ report, isExportingCsv = false, onDownloadDailyCsv }) {
  const s = report?.summary || {};
  const byPayment = report?.by_payment_method || [];
  const byDelivery = report?.by_delivery_method || [];
  const daily = report?.daily || [];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <MetricCard label="Omzet Bersih" toneClass="text-primary-700">
          <Money value={s.net_sales} />
        </MetricCard>
        <MetricCard
          label="Nota Selesai"
          footer={
            <span>
              Item: <Num value={s.items_count} />
            </span>
          }
        >
          <Num value={s.order_count} />
        </MetricCard>
        <MetricCard label="Rata-rata Nota">
          <Money value={s.average_order_value} />
        </MetricCard>
        <MetricCard
          label="Penjualan Produk"
          footer={
            <span>
              Diskon <Money value={s.discount_total} /> · Ongkir <Money value={s.delivery_fee_total} />
            </span>
          }
        >
          <Money value={s.product_sales} />
        </MetricCard>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <SectionCard title="Metode Pembayaran">
          {byPayment.length === 0 ? (
            <p className="text-xs text-text-3">Belum ada transaksi selesai.</p>
          ) : (
            <div className="space-y-2">
              {byPayment.map((pm) => (
                <div
                  key={pm.payment_method}
                  className="flex items-center justify-between gap-2 border-b border-border/70 py-1.5 text-xs last:border-b-0"
                >
                  <span className="font-medium text-text">{pm.payment_method}</span>
                  <div className="text-right tabular-nums">
                    <div className="font-semibold text-text">
                      <Money value={pm.net_sales} />
                    </div>
                    <div className="text-text-3">
                      <Num value={pm.order_count} /> nota
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </SectionCard>

        <SectionCard title="Metode Pengiriman">
          {byDelivery.length === 0 ? (
            <p className="text-xs text-text-3">Belum ada transaksi selesai.</p>
          ) : (
            <div className="space-y-2">
              {byDelivery.map((dm) => (
                <div
                  key={dm.delivery_method}
                  className="flex items-center justify-between gap-2 border-b border-border/70 py-1.5 text-xs last:border-b-0"
                >
                  <span className="font-medium text-text">{dm.delivery_method}</span>
                  <div className="text-right tabular-nums">
                    <div className="font-semibold text-text">
                      <Money value={dm.net_sales} />
                    </div>
                    <div className="text-text-3">
                      <Num value={dm.order_count} /> nota
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </SectionCard>
      </div>

      <DailySalesChart daily={daily} />

      <SectionCard
        title="Rincian Harian Penjualan"
        action={
          daily.length > 0 ? (
            <MiniCsvButton
              label="CSV Harian"
              disabled={isExportingCsv}
              onClick={onDownloadDailyCsv}
            />
          ) : null
        }
      >
        {daily.length === 0 ? (
          <p className="text-xs text-text-3">Belum ada data pada rentang tanggal ini.</p>
        ) : (
          <>
            <ul className="divide-y divide-border md:hidden print:hidden" aria-label="Rincian harian mobile">
              {daily.map((day) => (
                <li
                  key={day.date}
                  className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0 text-xs"
                >
                  <div className="tabular-nums">
                    <div className="text-sm font-semibold text-text">
                      <DateText value={day.date} />
                    </div>
                    <div className="text-text-3">
                      <Num value={day.order_count} /> nota
                    </div>
                  </div>
                  <Money
                    value={day.net_sales}
                    className="shrink-0 text-sm font-bold text-primary-700 tabular-nums"
                  />
                </li>
              ))}
            </ul>

            <div className="hidden overflow-x-auto md:block print:block">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-border text-text-3">
                    <th className="py-2 pr-3 font-medium">Tanggal</th>
                    <th className="py-2 pr-3 text-right font-medium">Nota</th>
                    <th className="py-2 text-right font-medium">Omzet Bersih</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/70">
                  {daily.map((day) => (
                    <tr key={day.date}>
                      <td className="py-2 pr-3 font-medium text-text tabular-nums">
                        <DateText value={day.date} />
                      </td>
                      <td className="py-2 pr-3 text-right tabular-nums">
                        <Num value={day.order_count} />
                      </td>
                      <td className="py-2 text-right font-semibold text-text tabular-nums">
                        <Money value={day.net_sales} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </SectionCard>
    </div>
  );
}

function InventoryReportView({
  report,
  isExportingCsv = false,
  onDownloadAllProductsCsv,
  onDownloadLowStockCsv,
  onDownloadMovementsCsv,
  onDownloadDetailMovementsCsv,
  onDownloadManualCsv,
}) {
  const s = report?.summary || {};
  const lowStock = report?.low_stock_products || [];
  const movements = report?.movements_summary || [];
  const manualAdjustments = report?.manual_adjustments || [];
  const showVillageCol = !report?.village_id;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        <MetricCard
          label="Total SKU"
          footer={
            <span>
              Pantau: <Num value={s.tracked_sku} />
            </span>
          }
        >
          <Num value={s.total_sku} />
        </MetricCard>
        <MetricCard label="Total Unit Fisik">
          <Num value={s.total_units} />
        </MetricCard>
        <MetricCard
          label="Stok Menipis"
          toneClass={Number(s.low_stock_count || 0) > 0 ? 'text-warn-700' : 'text-ok-700'}
          footer={
            <span>
              Habis: <Num value={s.out_of_stock_count} />
            </span>
          }
        >
          <Num value={s.low_stock_count} />
        </MetricCard>
      </div>

      <SectionCard
        title="Daftar Stok Menipis"
        action={
          <div className="flex flex-wrap items-center gap-2">
            {lowStock.length > 0 ? (
              <Badge variant="warn">
                <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                <Num value={lowStock.length} /> SKU
              </Badge>
            ) : (
              <Badge variant="ok">Aman</Badge>
            )}
            {lowStock.length > 0 && (
              <MiniCsvButton
                label="CSV Stok Menipis"
                disabled={isExportingCsv}
                onClick={onDownloadLowStockCsv}
              />
            )}
            <MiniCsvButton
              label="CSV Semua Stok"
              disabled={isExportingCsv}
              onClick={onDownloadAllProductsCsv}
            />
          </div>
        }
      >
        {lowStock.length === 0 ? (
          <p className="text-xs text-text-3">Tidak ada produk di bawah batas minimum stok.</p>
        ) : (
          <>
            <ul className="divide-y divide-border md:hidden print:hidden" aria-label="Daftar stok menipis mobile">
              {lowStock.map((item) => (
                <li
                  key={item.product_id}
                  className="flex items-start justify-between gap-3 py-2.5 first:pt-0 last:pb-0 text-xs"
                >
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-2 break-words text-sm font-semibold text-text">
                      {item.name} <span className="text-xs font-normal text-text-3">({item.unit})</span>
                    </p>
                    {showVillageCol && (
                      <p className="mt-0.5 text-text-2">{item.kdkmp_name}</p>
                    )}
                    <p className="mt-0.5 text-text-3 tabular-nums">
                      Batas min: <Num value={item.min_stock} />
                    </p>
                  </div>
                  <div className="shrink-0 text-right tabular-nums">
                    <div className="text-sm font-bold text-primary-700">
                      Stok <Num value={item.stock_qty} />
                    </div>
                    <div className="text-text-2">
                      <Money value={item.price} />
                    </div>
                  </div>
                </li>
              ))}
            </ul>

            <div className="hidden overflow-x-auto md:block print:block">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-border text-text-3">
                    <th className="py-2 pr-3 font-medium">Produk</th>
                    {showVillageCol && <th className="py-2 pr-3 font-medium">KDKMP</th>}
                    <th className="py-2 pr-3 text-right font-medium">Stok</th>
                    <th className="py-2 pr-3 text-right font-medium">Min</th>
                    <th className="py-2 text-right font-medium">Harga Jual</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/70">
                  {lowStock.map((item) => (
                    <tr key={item.product_id}>
                      <td className="py-2.5 pr-3 font-medium text-text">
                        {item.name} <span className="text-text-3">({item.unit})</span>
                      </td>
                      {showVillageCol && (
                        <td className="py-2.5 pr-3 text-text-2">{item.kdkmp_name}</td>
                      )}
                      <td className="py-2.5 pr-3 text-right font-semibold text-primary-700 tabular-nums">
                        <Num value={item.stock_qty} />
                      </td>
                      <td className="py-2.5 pr-3 text-right text-text-2 tabular-nums">
                        <Num value={item.min_stock} />
                      </td>
                      <td className="py-2.5 text-right font-semibold text-text tabular-nums">
                        <Money value={item.price} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </SectionCard>

      <SectionCard
        title="Ringkasan Mutasi Stok"
        action={
          <div className="flex flex-wrap items-center gap-2">
            <MiniCsvButton
              label="CSV Mutasi"
              disabled={isExportingCsv}
              onClick={onDownloadMovementsCsv}
            />
            <MiniCsvButton
              label="CSV Detail Mutasi"
              disabled={isExportingCsv}
              onClick={onDownloadDetailMovementsCsv}
            />
          </div>
        }
      >
        <ul className="divide-y divide-border md:hidden print:hidden" aria-label="Ringkasan mutasi stok mobile">
          {movements.map((mv) => (
            <li key={mv.movement_type} className="space-y-2 py-2.5 first:pt-0 last:pb-0 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-text">{mv.label}</span>
                <span className="text-text-3 tabular-nums">
                  <Num value={mv.movement_count} />× mutasi
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2 rounded-lg bg-surface-3/60 px-2.5 py-2 tabular-nums">
                <div>
                  <div className="text-[11px] text-text-3">Masuk</div>
                  <div className="font-semibold text-ok-700">
                    <Num value={mv.total_in} prefix={mv.total_in > 0 ? '+' : ''} />
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-text-3">Keluar</div>
                  <div className="font-semibold text-primary-700">
                    <Num value={mv.total_out} prefix={mv.total_out > 0 ? '-' : ''} />
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[11px] text-text-3">Selisih</div>
                  <div className="font-bold text-text">
                    <Num value={mv.net_qty} prefix={mv.net_qty > 0 ? '+' : ''} />
                  </div>
                </div>
              </div>
            </li>
          ))}
        </ul>

        <div className="hidden overflow-x-auto md:block print:block">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-border text-text-3">
                <th className="py-2 pr-3 font-medium">Jenis Mutasi</th>
                <th className="py-2 pr-3 text-right font-medium">Frekuensi</th>
                <th className="py-2 pr-3 text-right font-medium">Masuk</th>
                <th className="py-2 pr-3 text-right font-medium">Keluar</th>
                <th className="py-2 text-right font-medium">Selisih Unit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70">
              {movements.map((mv) => (
                <tr key={mv.movement_type}>
                  <td className="py-2 pr-3 font-medium text-text">{mv.label}</td>
                  <td className="py-2 pr-3 text-right tabular-nums">
                    <Num value={mv.movement_count} />
                  </td>
                  <td className="py-2 pr-3 text-right text-ok-700 tabular-nums">
                    <Num value={mv.total_in} prefix={mv.total_in > 0 ? '+' : ''} />
                  </td>
                  <td className="py-2 pr-3 text-right text-primary-700 tabular-nums">
                    <Num value={mv.total_out} prefix={mv.total_out > 0 ? '-' : ''} />
                  </td>
                  <td className="py-2 text-right font-semibold text-text tabular-nums">
                    <Num value={mv.net_qty} prefix={mv.net_qty > 0 ? '+' : ''} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>

      <SectionCard
        title="Catatan Edit Stok Manual (POS Asli / Koreksi)"
        action={
          manualAdjustments.length > 0 ? (
            <MiniCsvButton
              label="CSV Edit Manual"
              disabled={isExportingCsv}
              onClick={onDownloadManualCsv}
            />
          ) : null
        }
      >
        {manualAdjustments.length === 0 ? (
          <p className="text-xs text-text-3">
            Belum ada catatan edit stok manual pada periode ini.
          </p>
        ) : (
          <>
            <ul className="divide-y divide-border md:hidden print:hidden" aria-label="Catatan edit stok manual mobile">
              {manualAdjustments.map((adj) => {
                const delta = Number(adj.qty_delta || 0);
                return (
                  <li
                    key={adj.id}
                    className="flex items-start justify-between gap-3 py-2.5 first:pt-0 last:pb-0 text-xs"
                  >
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <p className="line-clamp-2 break-words text-sm font-semibold text-text">
                        {adj.product_name}{' '}
                        <span className="text-xs font-normal text-text-3">({adj.unit})</span>
                      </p>
                      <p className="text-text-2 break-words">{adj.note || '-'}</p>
                      <p className="text-text-3 tabular-nums">
                        <DateText value={adj.created_at} mode="datetime" />
                        {showVillageCol && adj.kdkmp_name ? ` · ${adj.kdkmp_name}` : ''}
                      </p>
                    </div>
                    <div className="shrink-0 text-right tabular-nums">
                      <div
                        className={`text-sm font-bold ${
                          delta > 0
                            ? 'text-ok-700'
                            : delta < 0
                              ? 'text-primary-700'
                              : 'text-text-2'
                        }`}
                      >
                        <Num value={delta} prefix={delta > 0 ? '+' : ''} />
                      </div>
                      <div className="text-text-3">
                        <Num value={adj.qty_before} /> &rarr; <Num value={adj.qty_after} />
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>

            <div className="hidden overflow-x-auto md:block print:block">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-border text-text-3">
                    <th className="py-2 pr-3 font-medium">Waktu</th>
                    {showVillageCol && <th className="py-2 pr-3 font-medium">KDKMP</th>}
                    <th className="py-2 pr-3 font-medium">Produk</th>
                    <th className="py-2 pr-3 font-medium">Catatan</th>
                    <th className="py-2 pr-3 text-right font-medium">Awal &rarr; Akhir</th>
                    <th className="py-2 text-right font-medium">Selisih</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/70">
                  {manualAdjustments.map((adj) => {
                    const delta = Number(adj.qty_delta || 0);
                    return (
                      <tr key={adj.id}>
                        <td className="py-2.5 pr-3 text-text-2 whitespace-nowrap tabular-nums">
                          <DateText value={adj.created_at} mode="datetime" />
                        </td>
                        {showVillageCol && (
                          <td className="py-2.5 pr-3 text-text-2">{adj.kdkmp_name}</td>
                        )}
                        <td className="py-2.5 pr-3 font-medium text-text">
                          {adj.product_name}{' '}
                          <span className="text-text-3">({adj.unit})</span>
                        </td>
                        <td className="py-2.5 pr-3 text-text-2">{adj.note || '-'}</td>
                        <td className="py-2.5 pr-3 text-right text-text-2 tabular-nums">
                          <Num value={adj.qty_before} /> &rarr; <Num value={adj.qty_after} />
                        </td>
                        <td
                          className={`py-2.5 text-right font-semibold tabular-nums ${
                            delta > 0
                              ? 'text-ok-700'
                              : delta < 0
                                ? 'text-primary-700'
                                : 'text-text-2'
                          }`}
                        >
                          <Num value={delta} prefix={delta > 0 ? '+' : ''} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </SectionCard>
    </div>
  );
}

export function AdminReportsPage({
  initialReport = null,
  initialSection = null,
  initialFrom = '',
  initialTo = '',
  initialVillageId = null,
  initialCsvMenuOpen = false,
}) {
  const auth = useOptionalAuth();
  const routerSearch = useRouterSearch();
  const isSuperAdmin = auth?.role === 'super_admin';
  const activeVillageId = auth?.activeVillageId || '';
  const activeVillage = auth?.activeVillage || null;
  const villages = useMemo(() => auth?.villages || [], [auth?.villages]);
  const isDemo = auth?.session?.is_demo ? true : undefined;
  const actorUserId = auth?.user?.id || auth?.session?.user?.id;

  const todayStr = useMemo(() => getJakartaTodayDateString(), []);
  const defaultRange = useMemo(() => computePresetRange('7d', todayStr), [todayStr]);

  const resolvedInitFrom = initialFrom || initialReport?.from_date || defaultRange.from;
  const resolvedInitTo = initialTo || initialReport?.to_date || defaultRange.to;
  const resolvedInitSection = useMemo(
    () => resolveTabParam(routerSearch, initialSection || initialReport?.section),
    [routerSearch, initialSection, initialReport?.section]
  );

  const [tabState, setTabState] = useState({ search: routerSearch, tabId: null });
  const activeTab =
    tabState.search === routerSearch && tabState.tabId
      ? tabState.tabId
      : resolvedInitSection;

  const [preset, setPreset] = useState(initialFrom || initialTo ? 'custom' : '7d');
  const [fromDate, setFromDate] = useState(resolvedInitFrom);
  const [toDate, setToDate] = useState(resolvedInitTo);
  const [selectedVillageId, setSelectedVillageId] = useState(() => {
    if (initialVillageId !== null && initialVillageId !== undefined) return initialVillageId || 'all';
    if (isSuperAdmin) return initialReport?.village_id || 'all';
    return activeVillageId;
  });
  const [isCsvMenuOpen, setIsCsvMenuOpen] = useState(initialCsvMenuOpen);
  const [isExportingCsv, setIsExportingCsv] = useState(false);
  const [exportNotice, setExportNotice] = useState(null);
  const exportCacheRef = useRef(new Map());

  const effectiveVillageId = isSuperAdmin
    ? selectedVillageId === 'all' || !selectedVillageId
      ? null
      : selectedVillageId
    : activeVillageId || initialReport?.village_id || null;

  const matchesInitialReport =
    Boolean(initialReport) &&
    activeTab === (initialReport.section || resolvedInitSection) &&
    fromDate === (initialReport.from_date || resolvedInitFrom) &&
    toDate === (initialReport.to_date || resolvedInitTo) &&
    (effectiveVillageId || null) === (initialReport.village_id || null);

  const isDateOrderValid = fromDate <= toDate;

  const {
    data: reportData,
    isLoading,
    error,
    refetch,
  } = useQuery(
    () => {
      if (!effectiveVillageId && !isSuperAdmin) return Promise.resolve(null);
      if (!isDateOrderValid) return Promise.resolve(null);
      return getOperationalReport(
        {
          villageId: effectiveVillageId,
          from: fromDate,
          to: toDate,
          section: activeTab,
          isSuperAdmin,
        },
        { isDemo }
      );
    },
    [activeTab, effectiveVillageId, fromDate, toDate, isSuperAdmin, isDemo],
    { enabled: !matchesInitialReport && isDateOrderValid }
  );

  const report = matchesInitialReport ? initialReport : reportData;

  const scopeLabel = useMemo(() => {
    if (isSuperAdmin) {
      if (!effectiveVillageId) return 'Semua KDKMP';
      const found = villages.find((v) => v.id === effectiveVillageId);
      return found?.business_name || found?.name || 'KDKMP';
    }
    return activeVillage?.business_name || activeVillage?.name || 'KDKMP';
  }, [isSuperAdmin, effectiveVillageId, villages, activeVillage]);

  const activeTabLabel =
    REPORT_TABS.find((t) => t.id === activeTab)?.label || 'Laporan';

  const handleSelectPreset = (presetId) => {
    setPreset(presetId);
    setExportNotice(null);
    if (presetId !== 'custom') {
      const next = computePresetRange(presetId, todayStr);
      setFromDate(next.from);
      setToDate(next.to);
    }
  };

  const handleDownloadCsv = async (dataset = 'primary') => {
    if (!report || isExportingCsv) return;
    setExportNotice(null);

    const directDatasets =
      dataset === 'by_village' ||
      (activeTab === 'sales' && (dataset === 'primary' || dataset === 'daily')) ||
      (activeTab === 'inventory' && dataset === 'movements');

    if (directDatasets) {
      const res = downloadOperationalReportCsv(activeTab, report, {
        dataset,
        scopeLabel,
      });
      setExportNotice({
        type: 'ok',
        filename: res.filename,
        rowCount: res.rowCount,
      });
      return;
    }

    setIsExportingCsv(true);
    try {
      let exportPayload;

      if (activeTab === 'sales') {
        const cacheKey = `sales::${effectiveVillageId || 'all'}::${fromDate}::${toDate}`;
        exportPayload = exportCacheRef.current.get(cacheKey);
        if (!exportPayload) {
          exportPayload = await getSalesExportData(
            {
              villageId: effectiveVillageId,
              from: fromDate,
              to: toDate,
              channel: 'all',
              isSuperAdmin,
            },
            { isDemo, actorUserId }
          );
          exportCacheRef.current.set(cacheKey, exportPayload);
        }
      } else {
        const invDataset = dataset === 'primary' ? 'low_stock' : dataset;
        const isStaticSnapshot = invDataset === 'all_products' || invDataset === 'low_stock';
        const cacheKey = isStaticSnapshot
          ? `inv::${invDataset}::${effectiveVillageId || 'all'}`
          : `inv::${invDataset}::${effectiveVillageId || 'all'}::${fromDate}::${toDate}`;
        let cached = exportCacheRef.current.get(cacheKey);
        if (!cached) {
          cached = await getInventoryExportData(
            {
              villageId: effectiveVillageId,
              from: fromDate,
              to: toDate,
              dataset: invDataset,
              isSuperAdmin,
            },
            { isDemo, actorUserId }
          );
          exportCacheRef.current.set(cacheKey, cached);
        }
        exportPayload = isStaticSnapshot
          ? { ...cached, from_date: fromDate, to_date: toDate }
          : cached;
      }

      const res = downloadOperationalReportCsv(activeTab, exportPayload, {
        dataset,
        scopeLabel,
      });
      setExportNotice({
        type: 'ok',
        filename: res.filename,
        rowCount: res.rowCount,
      });
    } catch (err) {
      setExportNotice({
        type: 'error',
        message: err?.message || 'Gagal mengunduh CSV.',
      });
    } finally {
      setIsExportingCsv(false);
    }
  };

  const handlePrint = () => {
    if (typeof window !== 'undefined' && typeof window.print === 'function') {
      window.print();
    }
  };

  const csvOptions = activeTab === 'sales' ? SALES_CSV_OPTIONS : INVENTORY_CSV_OPTIONS;

  const villageSelectOptions = useMemo(
    () => [
      { value: 'all', label: 'Semua KDKMP' },
      ...villages.map((v) => ({
        value: v.id,
        label: v.business_name || v.name,
      })),
    ],
    [villages]
  );

  return (
    <div className="space-y-5">
      {/* Header & Aksi Utama */}
      <div className="no-print flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <BarChart3 className="h-5 w-5 text-primary-700" aria-hidden="true" />
          <h1 className="text-xl font-bold text-text md:text-2xl">Laporan</h1>
          {isSuperAdmin && (
            <Badge variant="mute">
              <Lock className="h-3 w-3" aria-hidden="true" />
              Super Admin · Mode Baca
            </Badge>
          )}
        </div>

        <div className="flex w-full items-center gap-2 sm:w-auto">
          <CsvExportMenu
            options={csvOptions}
            disabled={!report || isLoading || isExportingCsv}
            isExporting={isExportingCsv}
            isOpen={isCsvMenuOpen}
            onToggle={() => setIsCsvMenuOpen((prev) => !prev)}
            onClose={() => setIsCsvMenuOpen(false)}
            onSelect={(datasetId) => handleDownloadCsv(datasetId)}
          />
          <Button
            type="button"
            variant="primary"
            disabled={!report || isLoading}
            onClick={handlePrint}
            className="min-h-11 shrink-0"
          >
            <Printer className="h-4 w-4" aria-hidden="true" />
            <span>Cetak Laporan</span>
          </Button>
        </div>
      </div>

      {exportNotice && (
        <div
          role={exportNotice.type === 'error' ? 'alert' : 'status'}
          className={`no-print rounded-lg border px-3 py-2 text-xs font-medium ${
            exportNotice.type === 'error'
              ? 'border-primary-700/30 bg-primary-50 text-primary-700'
              : 'border-ok-700/30 bg-ok-50 text-ok-700'
          }`}
        >
          {exportNotice.type === 'error' ? (
            exportNotice.message
          ) : (
            <span>
              Berhasil mengunduh {exportNotice.filename} (<Num value={exportNotice.rowCount} /> baris)
            </span>
          )}
        </div>
      )}

      {/* Tab Bagian Laporan */}
      <div
        role="tablist"
        aria-label="Kategori laporan"
        className="no-print flex gap-1.5 overflow-x-auto pb-1"
      >
        {REPORT_TABS.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => {
                setTabState({ search: routerSearch, tabId: tab.id });
                setIsCsvMenuOpen(false);
                setExportNotice(null);
              }}
              className={`min-h-11 shrink-0 rounded-lg px-3.5 text-xs font-semibold transition-colors cursor-pointer ${
                isActive
                  ? 'bg-primary-700 text-white'
                  : 'border border-border bg-surface text-text-2 hover:bg-surface-3'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Filter Periode & Filter KDKMP */}
      <div className="no-print flex flex-col gap-3 rounded-xl border border-border bg-surface p-3.5 lg:flex-row lg:items-end lg:justify-between">
        <div className="space-y-2.5 min-w-0">
          <div
            role="radiogroup"
            aria-label="Rentang tanggal laporan"
            className="no-scrollbar flex flex-nowrap gap-1.5 overflow-x-auto pb-1"
          >
            {DATE_PRESETS.map((opt) => {
              const isActive = preset === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={isActive}
                  onClick={() => handleSelectPreset(opt.id)}
                  className={`min-h-11 shrink-0 rounded-lg px-3 text-xs font-semibold transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-primary-700 text-white'
                      : 'border border-border bg-surface text-text-2 hover:bg-surface-3'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {preset === 'custom' && (
            <div className="grid grid-cols-2 gap-2.5 sm:flex sm:flex-wrap sm:items-center">
              <label className="flex flex-col gap-1 text-xs font-medium text-text-2">
                <span>Dari</span>
                <input
                  type="date"
                  value={fromDate}
                  onChange={(e) => {
                    setFromDate(e.target.value);
                    setExportNotice(null);
                  }}
                  className="min-h-11 w-full sm:w-auto rounded-lg border border-border bg-surface px-3 text-base md:text-sm text-text tabular-nums"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs font-medium text-text-2">
                <span>Sampai</span>
                <input
                  type="date"
                  value={toDate}
                  onChange={(e) => {
                    setToDate(e.target.value);
                    setExportNotice(null);
                  }}
                  className="min-h-11 w-full sm:w-auto rounded-lg border border-border bg-surface px-3 text-base md:text-sm text-text tabular-nums"
                />
              </label>
            </div>
          )}
        </div>

        {isSuperAdmin && (
          <div className="w-full lg:w-72">
            <Select
              label="Filter KDKMP"
              value={selectedVillageId}
              onChange={(e) => {
                setSelectedVillageId(e.target.value);
                setExportNotice(null);
              }}
              options={villageSelectOptions}
            />
          </div>
        )}
      </div>

      {!isDateOrderValid && (
        <EmptyState message="Tanggal awal tidak boleh melebihi tanggal akhir." />
      )}

      {isDateOrderValid && error && (
        <EmptyState
          message={error?.message || 'Gagal memuat laporan.'}
          actionLabel="Muat Ulang"
          onAction={() => {
            exportCacheRef.current.clear();
            refetch();
          }}
        />
      )}

      {isDateOrderValid && !error && (
        <div id="admin-report-printable" className="space-y-4">
          <div className="print-only border-b border-border pb-3">
            <h1 className="text-lg font-bold text-text">
              Laporan {activeTabLabel} · {scopeLabel}
            </h1>
            <p className="text-xs text-text-2">
              Periode: <DateText value={fromDate} /> - <DateText value={toDate} />
            </p>
          </div>

          {isLoading && !report ? (
            <div className="space-y-4" aria-busy="true">
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <Skeleton className="h-24 w-full rounded-xl" />
                <Skeleton className="h-24 w-full rounded-xl" />
                <Skeleton className="h-24 w-full rounded-xl" />
                <Skeleton className="h-24 w-full rounded-xl" />
              </div>
              <Skeleton className="h-64 w-full rounded-xl" />
            </div>
          ) : report ? (
            <>
              {activeTab === 'sales' && (
                <SalesReportView
                  report={report}
                  isExportingCsv={isExportingCsv}
                  onDownloadDailyCsv={() => handleDownloadCsv('daily')}
                />
              )}
              {activeTab === 'inventory' && (
                <InventoryReportView
                  report={report}
                  isExportingCsv={isExportingCsv}
                  onDownloadAllProductsCsv={() => handleDownloadCsv('all_products')}
                  onDownloadLowStockCsv={() => handleDownloadCsv('low_stock')}
                  onDownloadMovementsCsv={() => handleDownloadCsv('movements')}
                  onDownloadDetailMovementsCsv={() => handleDownloadCsv('stock_movements')}
                  onDownloadManualCsv={() => handleDownloadCsv('manual_adjustments')}
                />
              )}

              {isSuperAdmin && !report.village_id && (
                <SuperAdminAreaSection
                  section={activeTab}
                  byVillage={report.by_village}
                  bySubdistrict={report.by_subdistrict}
                  isExportingCsv={isExportingCsv}
                  onDownloadVillageCsv={() => handleDownloadCsv('by_village')}
                />
              )}
            </>
          ) : null}
        </div>
      )}
    </div>
  );
}

export default AdminReportsPage;
