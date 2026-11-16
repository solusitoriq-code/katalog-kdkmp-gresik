import { useMemo, useState } from 'react';
import {
  BarChart3,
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
  Skeleton,
} from '../components/ui';
import { getOperationalReport } from '../lib/api';
import { useQuery } from '../lib/hooks/useQuery';
import { getJakartaTodayDateString, shiftIsoDate } from '../lib/inventory';
import {
  downloadOperationalReportCsv,
  getOpnameReasonLabel,
} from '../lib/reportCsv';
import { useAuth } from './AuthContext';

const REPORT_TABS = [
  { id: 'sales', label: 'Penjualan' },
  { id: 'profit', label: 'Laba Kotor' },
  { id: 'inventory', label: 'Persediaan' },
  { id: 'purchasing', label: 'Pembelian' },
  { id: 'opname_and_shifts', label: 'Opname & Kasir' },
];

const VALID_TABS = new Set(REPORT_TABS.map((t) => t.id));

const DATE_PRESETS = [
  { id: 'today', label: 'Hari ini' },
  { id: '7d', label: '7 Hari' },
  { id: '30d', label: '30 Hari' },
  { id: 'month', label: 'Bulan ini' },
  { id: 'custom', label: 'Kustom' },
];

const SCOPE_LABELS = {
  all: 'Semua Produk',
  category: 'Per Kategori',
  low_stock: 'Stok Menipis',
  selected: 'Pilih Manual',
};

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
    <div className="flex flex-col justify-between gap-2 rounded-xl border border-border bg-surface p-4">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-text-2">{label}</span>
        {badge}
      </div>
      <div className={`text-xl font-bold md:text-2xl ${toneClass}`}>{children}</div>
      {footer ? <div className="text-xs text-text-3">{footer}</div> : null}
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

function MiniCsvButton({ label = 'CSV', onClick }) {
  return (
    <Button
      type="button"
      variant="secondary"
      size="sm"
      className="no-print"
      onClick={onClick}
    >
      <Download className="h-3.5 w-3.5" aria-hidden="true" />
      <span>{label}</span>
    </Button>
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

function SuperAdminAreaSection({ section, byVillage = [], bySubdistrict = [], onDownloadVillageCsv }) {
  const villagesList = Array.isArray(byVillage) ? byVillage : [];
  const subList = Array.isArray(bySubdistrict) ? bySubdistrict : [];

  return (
    <div className="space-y-4">
      <SectionCard
        title="Rekap per KDKMP"
        action={
          villagesList.length > 0 ? (
            <MiniCsvButton label="CSV KDKMP" onClick={onDownloadVillageCsv} />
          ) : null
        }
      >
        {villagesList.length === 0 ? (
          <p className="text-xs text-text-3">Belum ada data KDKMP.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-border text-text-3">
                  <th className="py-2 pr-3 font-medium">KDKMP</th>
                  <th className="py-2 pr-3 font-medium">Kec.</th>
                  {section === 'sales' && (
                    <>
                      <th className="py-2 pr-3 text-right font-medium">Nota</th>
                      <th className="py-2 text-right font-medium">Omzet Bersih</th>
                    </>
                  )}
                  {section === 'profit' && (
                    <>
                      <th className="py-2 pr-3 text-right font-medium">Omzet Produk</th>
                      <th className="py-2 pr-3 text-right font-medium">Laba Kotor</th>
                      <th className="py-2 text-right font-medium">Margin</th>
                    </>
                  )}
                  {section === 'inventory' && (
                    <>
                      <th className="py-2 pr-3 text-right font-medium">SKU</th>
                      <th className="py-2 pr-3 text-right font-medium">Menipis</th>
                      <th className="py-2 text-right font-medium">Valuasi</th>
                    </>
                  )}
                  {section === 'purchasing' && (
                    <>
                      <th className="py-2 pr-3 text-right font-medium">PO</th>
                      <th className="py-2 pr-3 text-right font-medium">Belanja</th>
                      <th className="py-2 text-right font-medium">Hutang</th>
                    </>
                  )}
                  {section === 'opname_and_shifts' && (
                    <>
                      <th className="py-2 pr-3 text-right font-medium">Opname</th>
                      <th className="py-2 pr-3 text-right font-medium">Selisih Opname</th>
                      <th className="py-2 pr-3 text-right font-medium">Shift</th>
                      <th className="py-2 text-right font-medium">Selisih Kas</th>
                    </>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {villagesList.map((row) => (
                  <tr key={row.village_id}>
                    <td className="py-2.5 pr-3 font-medium text-text">{row.village_name}</td>
                    <td className="py-2.5 pr-3 text-text-2">{row.subdistrict_name}</td>
                    {section === 'sales' && (
                      <>
                        <td className="py-2.5 pr-3 text-right">
                          <Num value={row.order_count} />
                        </td>
                        <td className="py-2.5 text-right font-semibold text-text">
                          <Money value={row.net_sales} />
                        </td>
                      </>
                    )}
                    {section === 'profit' && (
                      <>
                        <td className="py-2.5 pr-3 text-right">
                          <Money value={row.product_revenue} />
                        </td>
                        <td className="py-2.5 pr-3 text-right font-semibold text-ok-700">
                          <Money value={row.gross_profit} />
                        </td>
                        <td className="py-2.5 text-right">
                          <Num value={row.margin_percent} suffix="%" />
                        </td>
                      </>
                    )}
                    {section === 'inventory' && (
                      <>
                        <td className="py-2.5 pr-3 text-right">
                          <Num value={row.total_sku} />
                        </td>
                        <td className="py-2.5 pr-3 text-right">
                          <Num value={row.low_stock_count} />
                        </td>
                        <td className="py-2.5 text-right font-semibold text-text">
                          <Money value={row.inventory_valuation} />
                        </td>
                      </>
                    )}
                    {section === 'purchasing' && (
                      <>
                        <td className="py-2.5 pr-3 text-right">
                          <Num value={row.po_count} />
                        </td>
                        <td className="py-2.5 pr-3 text-right">
                          <Money value={row.total_spend} />
                        </td>
                        <td className="py-2.5 text-right font-semibold text-primary-700">
                          <Money value={row.outstanding_debt} />
                        </td>
                      </>
                    )}
                    {section === 'opname_and_shifts' && (
                      <>
                        <td className="py-2.5 pr-3 text-right">
                          <Num value={row.opname_count} />
                        </td>
                        <td className="py-2.5 pr-3 text-right">
                          <Money value={row.net_diff_value} />
                        </td>
                        <td className="py-2.5 pr-3 text-right">
                          <Num value={row.closed_shift_count} />
                        </td>
                        <td className="py-2.5 text-right">
                          <Money value={row.total_diff_cash} />
                        </td>
                      </>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      {subList.length > 0 && (
        <SectionCard title="Rekap per Kecamatan">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-border text-text-3">
                  <th className="py-2 pr-3 font-medium">Kecamatan</th>
                  {section === 'sales' && (
                    <>
                      <th className="py-2 pr-3 text-right font-medium">Nota</th>
                      <th className="py-2 text-right font-medium">Omzet Bersih</th>
                    </>
                  )}
                  {section === 'profit' && (
                    <>
                      <th className="py-2 pr-3 text-right font-medium">Omzet Produk</th>
                      <th className="py-2 pr-3 text-right font-medium">Laba Kotor</th>
                      <th className="py-2 text-right font-medium">Margin</th>
                    </>
                  )}
                  {section === 'inventory' && (
                    <>
                      <th className="py-2 pr-3 text-right font-medium">SKU</th>
                      <th className="py-2 pr-3 text-right font-medium">Menipis</th>
                      <th className="py-2 text-right font-medium">Valuasi</th>
                    </>
                  )}
                  {section === 'purchasing' && (
                    <>
                      <th className="py-2 pr-3 text-right font-medium">PO</th>
                      <th className="py-2 pr-3 text-right font-medium">Belanja</th>
                      <th className="py-2 text-right font-medium">Hutang</th>
                    </>
                  )}
                  {section === 'opname_and_shifts' && (
                    <>
                      <th className="py-2 pr-3 text-right font-medium">Opname</th>
                      <th className="py-2 pr-3 text-right font-medium">Selisih Opname</th>
                      <th className="py-2 pr-3 text-right font-medium">Shift</th>
                      <th className="py-2 text-right font-medium">Selisih Kas</th>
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
                    {section === 'sales' && (
                      <>
                        <td className="py-2.5 pr-3 text-right">
                          <Num value={row.order_count} />
                        </td>
                        <td className="py-2.5 text-right font-semibold text-text">
                          <Money value={row.net_sales} />
                        </td>
                      </>
                    )}
                    {section === 'profit' && (
                      <>
                        <td className="py-2.5 pr-3 text-right">
                          <Money value={row.product_revenue} />
                        </td>
                        <td className="py-2.5 pr-3 text-right font-semibold text-ok-700">
                          <Money value={row.gross_profit} />
                        </td>
                        <td className="py-2.5 text-right">
                          <Num value={row.margin_percent} suffix="%" />
                        </td>
                      </>
                    )}
                    {section === 'inventory' && (
                      <>
                        <td className="py-2.5 pr-3 text-right">
                          <Num value={row.total_sku} />
                        </td>
                        <td className="py-2.5 pr-3 text-right">
                          <Num value={row.low_stock_count} />
                        </td>
                        <td className="py-2.5 text-right font-semibold text-text">
                          <Money value={row.inventory_valuation} />
                        </td>
                      </>
                    )}
                    {section === 'purchasing' && (
                      <>
                        <td className="py-2.5 pr-3 text-right">
                          <Num value={row.po_count} />
                        </td>
                        <td className="py-2.5 pr-3 text-right">
                          <Money value={row.total_spend} />
                        </td>
                        <td className="py-2.5 text-right font-semibold text-primary-700">
                          <Money value={row.outstanding_debt} />
                        </td>
                      </>
                    )}
                    {section === 'opname_and_shifts' && (
                      <>
                        <td className="py-2.5 pr-3 text-right">
                          <Num value={row.opname_count} />
                        </td>
                        <td className="py-2.5 pr-3 text-right">
                          <Money value={row.net_diff_value} />
                        </td>
                        <td className="py-2.5 pr-3 text-right">
                          <Num value={row.closed_shift_count} />
                        </td>
                        <td className="py-2.5 text-right">
                          <Money value={row.total_diff_cash} />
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

function SalesReportView({ report }) {
  const s = report?.summary || {};
  const byChannel = report?.by_channel || [];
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

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <SectionCard title="Perbandingan Channel">
          <div className="space-y-2.5">
            {byChannel.map((ch) => (
              <div
                key={ch.channel}
                className="flex items-center justify-between gap-2 rounded-lg border border-border px-3 py-2.5"
              >
                <div>
                  <div className="text-xs font-semibold text-text">{ch.label}</div>
                  <div className="text-xs text-text-3">
                    <Num value={ch.order_count} /> nota
                  </div>
                </div>
                <Money value={ch.net_sales} className="text-sm font-bold text-text" />
              </div>
            ))}
          </div>
        </SectionCard>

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
                  <div className="text-right">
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
                  <div className="text-right">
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

      <SectionCard title="Rincian Harian Penjualan">
        {daily.length === 0 ? (
          <p className="text-xs text-text-3">Belum ada data pada rentang tanggal ini.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-border text-text-3">
                  <th className="py-2 pr-3 font-medium">Tanggal</th>
                  <th className="py-2 pr-3 text-right font-medium">Nota</th>
                  <th className="py-2 pr-3 text-right font-medium">Kasir (POS)</th>
                  <th className="py-2 pr-3 text-right font-medium">Katalog WA</th>
                  <th className="py-2 text-right font-medium">Omzet Bersih</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {daily.map((row) => (
                  <tr key={row.date}>
                    <td className="py-2 pr-3 font-medium text-text">
                      <DateText value={row.date} />
                    </td>
                    <td className="py-2 pr-3 text-right">
                      <Num value={row.order_count} />
                    </td>
                    <td className="py-2 pr-3 text-right">
                      <Money value={row.pos_sales} />
                    </td>
                    <td className="py-2 pr-3 text-right">
                      <Money value={row.catalog_wa_sales} />
                    </td>
                    <td className="py-2 text-right font-semibold text-text">
                      <Money value={row.net_sales} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>
    </div>
  );
}

function ProfitReportView({ report, onDownloadSlowMovingCsv }) {
  const s = report?.summary || {};
  const topProducts = report?.top_products || [];
  const slowMoving = report?.slow_moving_products || [];
  const showVillageCol = !report?.village_id;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <MetricCard label="Omzet Produk">
          <Money value={s.product_revenue} />
        </MetricCard>
        <MetricCard label="Total HPP">
          <Money value={s.cost_total} />
        </MetricCard>
        <MetricCard
          label="Laba Kotor"
          toneClass={Number(s.gross_profit || 0) >= 0 ? 'text-ok-700' : 'text-primary-700'}
        >
          <Money value={s.gross_profit} />
        </MetricCard>
        <MetricCard
          label="Margin Laba"
          footer={
            <span>
              <Num value={s.order_count} /> nota selesai
            </span>
          }
        >
          <Num value={s.margin_percent} suffix="%" />
        </MetricCard>
      </div>

      <SectionCard title="Top 10 Produk Terlaris">
        {topProducts.length === 0 ? (
          <p className="text-xs text-text-3">Belum ada produk terjual pada periode ini.</p>
        ) : (
          <>
            <div className="space-y-2.5 md:hidden">
              {topProducts.map((item, idx) => (
                <div
                  key={item.product_id || `${item.name}-${idx}`}
                  className="rounded-lg border border-border p-3 space-y-1.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-xs font-semibold text-text">{item.name}</div>
                      {showVillageCol && (
                        <div className="text-[11px] text-text-3">{item.kdkmp_name}</div>
                      )}
                    </div>
                    <Badge variant="ok">
                      <Num value={item.margin_percent} suffix="%" />
                    </Badge>
                  </div>
                  <div className="flex flex-wrap justify-between gap-2 text-xs text-text-2">
                    <span>
                      Terjual: <Num value={item.qty_sold} /> {item.unit}
                    </span>
                    <span className="font-semibold text-ok-700">
                      Laba: <Money value={item.gross_profit} />
                    </span>
                  </div>
                </div>
              ))}
            </div>

            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-border text-text-3">
                    <th className="py-2 pr-3 font-medium">Produk</th>
                    {showVillageCol && <th className="py-2 pr-3 font-medium">KDKMP</th>}
                    <th className="py-2 pr-3 text-right font-medium">Qty</th>
                    <th className="py-2 pr-3 text-right font-medium">Omzet</th>
                    <th className="py-2 pr-3 text-right font-medium">HPP</th>
                    <th className="py-2 pr-3 text-right font-medium">Laba Kotor</th>
                    <th className="py-2 text-right font-medium">Margin</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/70">
                  {topProducts.map((item, idx) => (
                    <tr key={item.product_id || `${item.name}-${idx}`}>
                      <td className="py-2.5 pr-3 font-medium text-text">
                        {item.name} <span className="text-text-3">({item.unit})</span>
                      </td>
                      {showVillageCol && (
                        <td className="py-2.5 pr-3 text-text-2">{item.kdkmp_name}</td>
                      )}
                      <td className="py-2.5 pr-3 text-right">
                        <Num value={item.qty_sold} />
                      </td>
                      <td className="py-2.5 pr-3 text-right">
                        <Money value={item.revenue} />
                      </td>
                      <td className="py-2.5 pr-3 text-right">
                        <Money value={item.cost_total} />
                      </td>
                      <td className="py-2.5 pr-3 text-right font-semibold text-ok-700">
                        <Money value={item.gross_profit} />
                      </td>
                      <td className="py-2.5 text-right">
                        <Num value={item.margin_percent} suffix="%" />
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
        title="Produk Slow-Moving (0 Penjualan)"
        action={
          <div className="flex items-center gap-2">
            <Badge variant="warn">
              <Num value={s.slow_moving_count ?? slowMoving.length} /> SKU
            </Badge>
            {slowMoving.length > 0 && (
              <MiniCsvButton label="CSV Slow-Moving" onClick={onDownloadSlowMovingCsv} />
            )}
          </div>
        }
      >
        {slowMoving.length === 0 ? (
          <p className="text-xs text-text-3">Semua produk memiliki penjualan pada periode ini.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-border text-text-3">
                  <th className="py-2 pr-3 font-medium">Produk</th>
                  {showVillageCol && <th className="py-2 pr-3 font-medium">KDKMP</th>}
                  <th className="py-2 pr-3 font-medium">Kategori</th>
                  <th className="py-2 pr-3 text-right font-medium">Stok</th>
                  <th className="py-2 pr-3 text-right font-medium">Harga Beli</th>
                  <th className="py-2 text-right font-medium">Nilai Stok</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {slowMoving.map((item) => (
                  <tr key={item.product_id}>
                    <td className="py-2 pr-3 font-medium text-text">
                      {item.name} <span className="text-text-3">({item.unit})</span>
                    </td>
                    {showVillageCol && (
                      <td className="py-2 pr-3 text-text-2">{item.kdkmp_name}</td>
                    )}
                    <td className="py-2 pr-3 text-text-2">{item.category_name || '-'}</td>
                    <td className="py-2 pr-3 text-right">
                      <Num value={item.stock_qty} />
                    </td>
                    <td className="py-2 pr-3 text-right">
                      <Money value={item.cost_price} />
                    </td>
                    <td className="py-2 text-right font-semibold text-text">
                      <Money value={item.stock_value} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>
    </div>
  );
}

function InventoryReportView({ report, onDownloadMovementsCsv }) {
  const s = report?.summary || {};
  const lowStock = report?.low_stock_products || [];
  const movements = report?.movements_summary || [];
  const showVillageCol = !report?.village_id;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <MetricCard
          label="Total SKU"
          footer={
            <span>
              Pantau stok: <Num value={s.tracked_sku} />
            </span>
          }
        >
          <Num value={s.total_sku} />
        </MetricCard>
        <MetricCard label="Total Unit Fisik">
          <Num value={s.total_units} />
        </MetricCard>
        <MetricCard label="Valuasi Persediaan" toneClass="text-primary-700">
          <Money value={s.inventory_valuation} />
        </MetricCard>
        <MetricCard
          label="Stok Menipis"
          toneClass={Number(s.low_stock_count || 0) > 0 ? 'text-warn-700' : 'text-ok-700'}
          footer={
            <span>
              Habis: <Num value={s.out_of_stock_count} /> SKU
            </span>
          }
        >
          <Num value={s.low_stock_count} />
        </MetricCard>
      </div>

      <SectionCard
        title="Daftar Stok Menipis"
        action={
          lowStock.length > 0 ? (
            <Badge variant="warn">
              <AlertTriangle className="h-3 w-3" aria-hidden="true" />
              <Num value={lowStock.length} /> SKU
            </Badge>
          ) : (
            <Badge variant="ok">Aman</Badge>
          )
        }
      >
        {lowStock.length === 0 ? (
          <p className="text-xs text-text-3">Tidak ada produk di bawah batas minimum stok.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-border text-text-3">
                  <th className="py-2 pr-3 font-medium">Produk</th>
                  {showVillageCol && <th className="py-2 pr-3 font-medium">KDKMP</th>}
                  <th className="py-2 pr-3 text-right font-medium">Stok</th>
                  <th className="py-2 pr-3 text-right font-medium">Min</th>
                  <th className="py-2 pr-3 text-right font-medium">Harga Beli</th>
                  <th className="py-2 text-right font-medium">Valuasi</th>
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
                    <td className="py-2.5 pr-3 text-right font-semibold text-primary-700">
                      <Num value={item.stock_qty} />
                    </td>
                    <td className="py-2.5 pr-3 text-right text-text-2">
                      <Num value={item.min_stock} />
                    </td>
                    <td className="py-2.5 pr-3 text-right">
                      <Money value={item.cost_price} />
                    </td>
                    <td className="py-2.5 text-right font-semibold text-text">
                      <Money value={item.valuation} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      <SectionCard
        title="Ringkasan Mutasi Stok"
        action={<MiniCsvButton label="CSV Mutasi" onClick={onDownloadMovementsCsv} />}
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-border text-text-3">
                <th className="py-2 pr-3 font-medium">Jenis Mutasi</th>
                <th className="py-2 pr-3 text-right font-medium">Frekuensi</th>
                <th className="py-2 pr-3 text-right font-medium">Masuk</th>
                <th className="py-2 pr-3 text-right font-medium">Keluar</th>
                <th className="py-2 pr-3 text-right font-medium">Selisih Unit</th>
                <th className="py-2 text-right font-medium">Nilai Estimasi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70">
              {movements.map((mv) => (
                <tr key={mv.movement_type}>
                  <td className="py-2 pr-3 font-medium text-text">{mv.label}</td>
                  <td className="py-2 pr-3 text-right">
                    <Num value={mv.movement_count} />
                  </td>
                  <td className="py-2 pr-3 text-right text-ok-700">
                    <Num value={mv.total_in} prefix={mv.total_in > 0 ? '+' : ''} />
                  </td>
                  <td className="py-2 pr-3 text-right text-primary-700">
                    <Num value={mv.total_out} prefix={mv.total_out > 0 ? '-' : ''} />
                  </td>
                  <td className="py-2 pr-3 text-right font-semibold text-text">
                    <Num value={mv.net_qty} prefix={mv.net_qty > 0 ? '+' : ''} />
                  </td>
                  <td className="py-2 text-right">
                    <Money value={mv.total_value} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>
    </div>
  );
}

function PurchasingReportView({ report, onDownloadSuppliersCsv }) {
  const s = report?.summary || {};
  const bySupplier = report?.by_supplier || [];
  const unpaidPos = report?.unpaid_pos || [];
  const showVillageCol = !report?.village_id;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <MetricCard
          label="Total Belanja PO"
          footer={
            <span>
              <Num value={s.po_count} /> PO diterima
            </span>
          }
        >
          <Money value={s.total_spend} />
        </MetricCard>
        <MetricCard label="Sudah Dibayar" toneClass="text-ok-700">
          <Money value={s.paid_in_period} />
        </MetricCard>
        <MetricCard
          label="Total Hutang PO"
          toneClass={Number(s.total_outstanding_debt || 0) > 0 ? 'text-primary-700' : 'text-text'}
          footer={
            <span>
              <Num value={s.unpaid_po_count} /> PO aktif
            </span>
          }
        >
          <Money value={s.total_outstanding_debt} />
        </MetricCard>
        <MetricCard
          label="Hutang Jatuh Tempo"
          toneClass={Number(s.overdue_debt || 0) > 0 ? 'text-primary-700' : 'text-text'}
          footer={
            <span>
              <Num value={s.overdue_count} /> PO lewat tempo
            </span>
          }
        >
          <Money value={s.overdue_debt} />
        </MetricCard>
      </div>

      <SectionCard
        title="Rekap per Supplier"
        action={
          bySupplier.length > 0 ? (
            <MiniCsvButton label="CSV Supplier" onClick={onDownloadSuppliersCsv} />
          ) : null
        }
      >
        {bySupplier.length === 0 ? (
          <p className="text-xs text-text-3">Belum ada PO diterima pada periode ini.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-border text-text-3">
                  <th className="py-2 pr-3 font-medium">Supplier</th>
                  <th className="py-2 pr-3 text-right font-medium">PO</th>
                  <th className="py-2 pr-3 text-right font-medium">Belanja</th>
                  <th className="py-2 pr-3 text-right font-medium">Dibayar</th>
                  <th className="py-2 text-right font-medium">Sisa Hutang</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {bySupplier.map((sup, idx) => (
                  <tr key={sup.supplier_id || `sup-${idx}`}>
                    <td className="py-2.5 pr-3 font-medium text-text">
                      <div className="flex items-center gap-1.5">
                        <span>{sup.supplier_name}</span>
                        {sup.is_po_agrinas && <Badge variant="warn">Agrinas</Badge>}
                      </div>
                    </td>
                    <td className="py-2.5 pr-3 text-right">
                      <Num value={sup.po_count} />
                    </td>
                    <td className="py-2.5 pr-3 text-right font-semibold text-text">
                      <Money value={sup.total_spend} />
                    </td>
                    <td className="py-2.5 pr-3 text-right text-ok-700">
                      <Money value={sup.paid_amount} />
                    </td>
                    <td className="py-2.5 text-right text-primary-700">
                      <Money value={sup.remaining_debt} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      <SectionCard title="Daftar Hutang PO Belum Lunas & Jatuh Tempo">
        {unpaidPos.length === 0 ? (
          <p className="text-xs text-text-3">Tidak ada tagihan PO yang belum lunas.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-border text-text-3">
                  <th className="py-2 pr-3 font-medium">Nomor PO</th>
                  {showVillageCol && <th className="py-2 pr-3 font-medium">KDKMP</th>}
                  <th className="py-2 pr-3 font-medium">Supplier</th>
                  <th className="py-2 pr-3 font-medium">Jatuh Tempo</th>
                  <th className="py-2 pr-3 text-right font-medium">Total</th>
                  <th className="py-2 text-right font-medium">Sisa Hutang</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {unpaidPos.map((po) => (
                  <tr key={po.po_id}>
                    <td className="py-2.5 pr-3 font-medium text-text">
                      <div>{po.po_number}</div>
                      <div className="text-[11px] text-text-3">
                        <DateText value={po.purchase_date} />
                      </div>
                    </td>
                    {showVillageCol && (
                      <td className="py-2.5 pr-3 text-text-2">{po.kdkmp_name}</td>
                    )}
                    <td className="py-2.5 pr-3 text-text-2">{po.supplier_name}</td>
                    <td className="py-2.5 pr-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {po.due_date ? <DateText value={po.due_date} /> : <span>-</span>}
                        {po.days_overdue > 0 && (
                          <Badge variant="primary">
                            +<Num value={po.days_overdue} /> hr
                          </Badge>
                        )}
                      </div>
                    </td>
                    <td className="py-2.5 pr-3 text-right">
                      <Money value={po.total_amount} />
                    </td>
                    <td className="py-2.5 text-right font-semibold text-primary-700">
                      <Money value={po.remaining_debt} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>
    </div>
  );
}

function OpnameAndShiftsReportView({ report, onDownloadShiftsCsv }) {
  const os = report?.opname_summary || {};
  const byReason = report?.opname_by_reason || [];
  const sessions = report?.opname_sessions || [];
  const ss = report?.shift_summary || {};
  const shifts = report?.shifts || [];
  const showVillageCol = !report?.village_id;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <MetricCard
          label="Sesi Opname Selesai"
          footer={
            <span>
              Diperiksa: <Num value={os.total_items_checked} /> SKU
            </span>
          }
        >
          <Num value={os.session_count} />
        </MetricCard>
        <MetricCard
          label="Selisih Nilai Opname"
          toneClass={Number(os.net_diff_value || 0) < 0 ? 'text-primary-700' : 'text-ok-700'}
          footer={
            <span>
              Susut <Money value={os.shrinkage_value} /> · Surplus <Money value={os.surplus_value} />
            </span>
          }
        >
          <Money value={os.net_diff_value} />
        </MetricCard>
        <MetricCard
          label="Shift Kasir Ditutup"
          footer={
            <span>
              Sesuai: <Num value={ss.matched_shift_count} /> · Selisih:{' '}
              <Num value={(ss.shortage_shift_count || 0) + (ss.surplus_shift_count || 0)} />
            </span>
          }
        >
          <Num value={ss.closed_shift_count} />
        </MetricCard>
        <MetricCard
          label="Total Selisih Kas"
          toneClass={Number(ss.total_diff_cash || 0) < 0 ? 'text-primary-700' : 'text-text'}
          footer={
            <span>
              Aktual <Money value={ss.total_actual_cash} />
            </span>
          }
        >
          <Money value={ss.total_diff_cash} />
        </MetricCard>
      </div>

      {byReason.length > 0 && (
        <SectionCard title="Alasan Selisih Stock Opname">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-border text-text-3">
                  <th className="py-2 pr-3 font-medium">Alasan</th>
                  <th className="py-2 pr-3 text-right font-medium">SKU</th>
                  <th className="py-2 pr-3 text-right font-medium">Selisih Qty</th>
                  <th className="py-2 text-right font-medium">Selisih Nilai</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {byReason.map((r) => (
                  <tr key={r.reason}>
                    <td className="py-2 pr-3 font-medium text-text">
                      {getOpnameReasonLabel(r.reason)}
                    </td>
                    <td className="py-2 pr-3 text-right">
                      <Num value={r.item_count} />
                    </td>
                    <td className="py-2 pr-3 text-right">
                      <Num value={r.net_diff_qty} prefix={r.net_diff_qty > 0 ? '+' : ''} />
                    </td>
                    <td className="py-2 text-right font-semibold text-text">
                      <Money value={r.net_diff_value} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SectionCard>
      )}

      <SectionCard title="Sesi Stock Opname Selesai">
        {sessions.length === 0 ? (
          <p className="text-xs text-text-3">Belum ada sesi stock opname final pada periode ini.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-border text-text-3">
                  <th className="py-2 pr-3 font-medium">Nomor Opname</th>
                  {showVillageCol && <th className="py-2 pr-3 font-medium">KDKMP</th>}
                  <th className="py-2 pr-3 font-medium">Cakupan</th>
                  <th className="py-2 pr-3 text-right font-medium">SKU</th>
                  <th className="py-2 pr-3 text-right font-medium">Selisih Qty</th>
                  <th className="py-2 pr-3 text-right font-medium">Selisih Nilai</th>
                  <th className="py-2 font-medium">Finalisasi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {sessions.map((so) => (
                  <tr key={so.id}>
                    <td className="py-2.5 pr-3 font-medium text-text">{so.opname_number}</td>
                    {showVillageCol && (
                      <td className="py-2.5 pr-3 text-text-2">{so.kdkmp_name}</td>
                    )}
                    <td className="py-2.5 pr-3 text-text-2">
                      {SCOPE_LABELS[so.scope_type] || so.scope_type}
                    </td>
                    <td className="py-2.5 pr-3 text-right">
                      <Num value={so.total_items} />
                    </td>
                    <td className="py-2.5 pr-3 text-right">
                      <Num value={so.total_diff_qty} prefix={so.total_diff_qty > 0 ? '+' : ''} />
                    </td>
                    <td className="py-2.5 pr-3 text-right font-semibold text-text">
                      <Money value={so.total_diff_value} />
                    </td>
                    <td className="py-2.5 text-text-2">
                      <DateText value={so.finalized_at} mode="datetime" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      <SectionCard
        title="Riwayat Tutup Shift Kasir"
        action={
          shifts.length > 0 ? (
            <MiniCsvButton label="CSV Shift Kasir" onClick={onDownloadShiftsCsv} />
          ) : null
        }
      >
        {shifts.length === 0 ? (
          <p className="text-xs text-text-3">Belum ada shift kasir yang ditutup pada periode ini.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-border text-text-3">
                  {showVillageCol && <th className="py-2 pr-3 font-medium">KDKMP</th>}
                  <th className="py-2 pr-3 font-medium">Tutup Shift</th>
                  <th className="py-2 pr-3 text-right font-medium">Modal</th>
                  <th className="py-2 pr-3 text-right font-medium">Seharusnya</th>
                  <th className="py-2 pr-3 text-right font-medium">Aktual</th>
                  <th className="py-2 text-right font-medium">Selisih</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {shifts.map((sh) => (
                  <tr key={sh.id}>
                    {showVillageCol && (
                      <td className="py-2.5 pr-3 font-medium text-text">{sh.kdkmp_name}</td>
                    )}
                    <td className="py-2.5 pr-3 text-text-2">
                      <DateText value={sh.closed_at} mode="datetime" />
                    </td>
                    <td className="py-2.5 pr-3 text-right">
                      <Money value={sh.opening_cash} />
                    </td>
                    <td className="py-2.5 pr-3 text-right">
                      <Money value={sh.expected_cash} />
                    </td>
                    <td className="py-2.5 pr-3 text-right">
                      <Money value={sh.actual_cash} />
                    </td>
                    <td
                      className={`py-2.5 text-right font-semibold ${
                        Number(sh.diff_cash || 0) < 0 ? 'text-primary-700' : 'text-ok-700'
                      }`}
                    >
                      <Money value={sh.diff_cash} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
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
}) {
  const auth = useOptionalAuth();
  const routerSearch = useRouterSearch();
  const isSuperAdmin = auth?.role === 'super_admin';
  const activeVillageId = auth?.activeVillageId || '';
  const activeVillage = auth?.activeVillage || null;
  const villages = useMemo(() => auth?.villages || [], [auth?.villages]);
  const isDemo = auth?.session?.is_demo ? true : undefined;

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

  const effectiveVillageId = isSuperAdmin
    ? selectedVillageId === 'all' || !selectedVillageId
      ? null
      : selectedVillageId
    : activeVillageId || null;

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
    if (presetId !== 'custom') {
      const next = computePresetRange(presetId, todayStr);
      setFromDate(next.from);
      setToDate(next.to);
    }
  };

  const handleDownloadCsv = (dataset = 'primary') => {
    if (!report) return;
    downloadOperationalReportCsv(activeTab, report, {
      dataset,
      scopeLabel,
    });
  };

  const handlePrint = () => {
    if (typeof window !== 'undefined' && typeof window.print === 'function') {
      window.print();
    }
  };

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

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            disabled={!report || isLoading}
            onClick={() => handleDownloadCsv('primary')}
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>Unduh CSV</span>
          </Button>
          <Button
            type="button"
            variant="primary"
            disabled={!report || isLoading}
            onClick={handlePrint}
          >
            <Printer className="h-4 w-4" aria-hidden="true" />
            <span>Cetak Laporan</span>
          </Button>
        </div>
      </div>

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
              onClick={() => setTabState({ search: routerSearch, tabId: tab.id })}
              className={`min-h-11 shrink-0 rounded-lg px-3.5 text-xs font-semibold transition-colors ${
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
        <div className="space-y-2.5">
          <div
            role="radiogroup"
            aria-label="Rentang tanggal laporan"
            className="flex flex-wrap gap-1.5"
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
                  className={`min-h-11 rounded-lg px-3 text-xs font-semibold transition-colors ${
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
            <div className="flex flex-wrap items-center gap-2">
              <label className="flex flex-col gap-1 text-xs font-medium text-text-2">
                <span>Dari</span>
                <input
                  type="date"
                  value={fromDate}
                  onChange={(e) => setFromDate(e.target.value)}
                  className="min-h-11 rounded-lg border border-border bg-surface px-3 text-sm text-text tabular-nums"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs font-medium text-text-2">
                <span>Sampai</span>
                <input
                  type="date"
                  value={toDate}
                  onChange={(e) => setToDate(e.target.value)}
                  className="min-h-11 rounded-lg border border-border bg-surface px-3 text-sm text-text tabular-nums"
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
              onChange={(e) => setSelectedVillageId(e.target.value)}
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
          onAction={() => refetch()}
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
              {activeTab === 'sales' && <SalesReportView report={report} />}
              {activeTab === 'profit' && (
                <ProfitReportView
                  report={report}
                  onDownloadSlowMovingCsv={() => handleDownloadCsv('slow_moving')}
                />
              )}
              {activeTab === 'inventory' && (
                <InventoryReportView
                  report={report}
                  onDownloadMovementsCsv={() => handleDownloadCsv('movements')}
                />
              )}
              {activeTab === 'purchasing' && (
                <PurchasingReportView
                  report={report}
                  onDownloadSuppliersCsv={() => handleDownloadCsv('suppliers')}
                />
              )}
              {activeTab === 'opname_and_shifts' && (
                <OpnameAndShiftsReportView
                  report={report}
                  onDownloadShiftsCsv={() => handleDownloadCsv('shifts')}
                />
              )}

              {isSuperAdmin && !report.village_id && (
                <SuperAdminAreaSection
                  section={activeTab}
                  byVillage={report.by_village}
                  bySubdistrict={report.by_subdistrict}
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
