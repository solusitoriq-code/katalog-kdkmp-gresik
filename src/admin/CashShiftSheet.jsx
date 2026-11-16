import { useEffect, useMemo, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Clock, Lock, Unlock } from 'lucide-react';
import { Badge, Button, DateText, Input, Money, Num, Select, Sheet } from '../components/ui';
import {
  addCashDrawerLog,
  closeCashShift,
  getCashDrawerLogs,
  listCashShifts,
  openCashShift,
} from '../lib/api';
import { formatDigitsInput, parseFormattedInt } from '../lib/format';
import { buildCashShiftSummary } from './posUtils';

const DRAWER_CATEGORIES = [
  { value: 'kembalian', label: 'Tambah Modal / Kembalian' },
  { value: 'operasional', label: 'Biaya Operasional' },
  { value: 'setor_kas', label: 'Setor Kas Koperasi' },
  { value: 'lainnya', label: 'Lainnya' },
];

export function CashShiftSheet({
  open,
  onClose,
  villageId,
  activeShift = null,
  orders = [],
  initialHistory = null,
  initialDrawerLogs = null,
  actorUserId = null,
  isDemo = undefined,
  onShiftChange,
}) {
  const [tab, setTab] = useState('drawer');
  const [openingCashInput, setOpeningCashInput] = useState('0');
  const [openingNote, setOpeningNote] = useState('');

  const [drawerType, setDrawerType] = useState('out');
  const [drawerAmountInput, setDrawerAmountInput] = useState('');
  const [drawerCategory, setDrawerCategory] = useState('operasional');
  const [drawerNote, setDrawerNote] = useState('');

  const [actualCashInput, setActualCashInput] = useState('');
  const [closeNote, setCloseNote] = useState('');

  const [drawerLogs, setDrawerLogs] = useState(() => initialDrawerLogs || []);
  const [history, setHistory] = useState(() => initialHistory || []);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (!open || !villageId) return undefined;
    if (initialDrawerLogs && initialHistory) {
      return undefined;
    }

    let cancelled = false;
    const apiOpts = { actorUserId, ...(isDemo !== undefined ? { isDemo } : {}) };

    Promise.resolve()
      .then(() => {
        if (cancelled) return null;
        setLoading(true);
        setError('');
        setNotice('');
        return Promise.all([
          activeShift?.id
            ? getCashDrawerLogs({ shiftId: activeShift.id, villageId }, apiOpts)
            : Promise.resolve([]),
          listCashShifts({ villageId, limit: 5 }, apiOpts),
        ]);
      })
      .then((res) => {
        if (cancelled || !res) return;
        const [logsData, shiftsData] = res;
        if (!initialDrawerLogs) setDrawerLogs(logsData || []);
        if (!initialHistory) {
          setHistory((shiftsData || []).filter((s) => s.status === 'closed').slice(0, 5));
        }
      })
      .catch((err) => {
        if (!cancelled) setError(err?.message || 'Gagal memuat data shift.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, villageId, activeShift?.id, actorUserId, isDemo, initialDrawerLogs, initialHistory]);

  const summary = useMemo(
    () => buildCashShiftSummary({ shift: activeShift, orders, drawerLogs }),
    [activeShift, orders, drawerLogs]
  );

  const parsedActualCash = parseFormattedInt(actualCashInput);
  const closeDiff =
    parsedActualCash !== null ? parsedActualCash - summary.expectedCash : null;

  async function handleOpenShift(e) {
    e.preventDefault();
    setError('');
    setNotice('');
    const openingCash = parseFormattedInt(openingCashInput) ?? 0;
    if (openingCash < 0) {
      setError('Modal awal tidak boleh negatif.');
      return;
    }

    setSubmitting(true);
    try {
      const apiOpts = { actorUserId, ...(isDemo !== undefined ? { isDemo } : {}) };
      const created = await openCashShift(
        { villageId, openingCash, note: openingNote },
        apiOpts
      );
      setDrawerLogs([]);
      setOpeningCashInput('0');
      setOpeningNote('');
      setTab('drawer');
      setNotice('Shift kasir dibuka.');
      onShiftChange?.(created);
    } catch (err) {
      setError(err?.message || 'Gagal membuka shift.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleAddDrawerLog(e) {
    e.preventDefault();
    if (!activeShift?.id) return;
    setError('');
    setNotice('');
    const amount = parseFormattedInt(drawerAmountInput);
    if (!amount || amount <= 0) {
      setError('Masukkan nominal kas lebih dari Rp 0.');
      return;
    }

    setSubmitting(true);
    try {
      const apiOpts = { actorUserId, villageId, ...(isDemo !== undefined ? { isDemo } : {}) };
      const created = await addCashDrawerLog(
        {
          shiftId: activeShift.id,
          type: drawerType,
          amount,
          category: drawerCategory,
          note: drawerNote,
        },
        apiOpts
      );
      setDrawerLogs((prev) => [created, ...prev]);
      setDrawerAmountInput('');
      setDrawerNote('');
      setNotice(drawerType === 'in' ? 'Kas masuk dicatat.' : 'Kas keluar dicatat.');
    } catch (err) {
      setError(err?.message || 'Gagal mencatat mutasi laci.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCloseShift(e) {
    e.preventDefault();
    if (!activeShift?.id) return;
    setError('');
    setNotice('');

    if (parsedActualCash === null || parsedActualCash < 0) {
      setError('Isi jumlah kas fisik di laci.');
      return;
    }

    setSubmitting(true);
    try {
      const apiOpts = { actorUserId, villageId, ...(isDemo !== undefined ? { isDemo } : {}) };
      const closed = await closeCashShift(
        {
          shiftId: activeShift.id,
          actualCash: parsedActualCash,
          note: closeNote,
        },
        apiOpts
      );
      setHistory((prev) => [closed, ...prev].slice(0, 5));
      setDrawerLogs([]);
      setActualCashInput('');
      setCloseNote('');
      setNotice('Shift kasir ditutup.');
      onShiftChange?.(null);
    } catch (err) {
      setError(err?.message || 'Gagal menutup shift.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Sheet open={open} onClose={onClose} title="Shift Kasir" dialogOnLg>
      <div className="space-y-4">
        {error && (
          <div
            role="alert"
            className="rounded-lg border border-primary-100 bg-primary-50 px-3 py-2 text-xs font-medium text-primary-700"
          >
            {error}
          </div>
        )}
        {notice && (
          <div className="rounded-lg border border-border bg-ok-50 px-3 py-2 text-xs font-medium text-ok-700">
            {notice}
          </div>
        )}

        {!activeShift ? (
          <form onSubmit={handleOpenShift} className="space-y-3 rounded-xl border border-border bg-surface p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-bold text-text">
                <Unlock className="h-4 w-4 text-primary-700" />
                <span>Buka Shift Kasir</span>
              </div>
              <Badge variant="mute">Nonaktif</Badge>
            </div>

            <Input
              id="shift-opening-cash"
              label="Modal Awal Laci (Rp)"
              prefix="Rp"
              inputMode="numeric"
              value={openingCashInput}
              onChange={(e) => setOpeningCashInput(formatDigitsInput(e.target.value))}
              placeholder="0"
            />

            <Input
              id="shift-opening-note"
              label="Catatan Shift (Opsional)"
              value={openingNote}
              onChange={(e) => setOpeningNote(e.target.value)}
              placeholder="Contoh: Shift pagi"
            />

            <Button type="submit" disabled={submitting} className="w-full min-h-11">
              {submitting ? 'Memproses...' : 'Buka Shift'}
            </Button>
          </form>
        ) : (
          <div className="space-y-4">
            <div className="rounded-xl border border-border bg-surface-3/40 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <Badge variant="ok">Shift Aktif</Badge>
                <span className="inline-flex items-center gap-1 text-xs text-text-2">
                  <Clock className="h-3.5 w-3.5" />
                  <DateText value={activeShift.opened_at} mode="datetime" />
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-lg bg-surface p-2 border border-border">
                  <div className="text-text-2">Modal Awal</div>
                  <Money value={summary.openingCash} className="mt-0.5 block font-bold text-text" />
                </div>
                <div className="rounded-lg bg-surface p-2 border border-border">
                  <div className="text-text-2">
                    Penjualan Tunai (<Num value={summary.cashSalesCount} />)
                  </div>
                  <Money value={summary.cashSales} className="mt-0.5 block font-bold text-text" />
                </div>
                <div className="rounded-lg bg-surface p-2 border border-border">
                  <div className="text-text-2">Kas Masuk / Keluar</div>
                  <div className="mt-0.5 flex items-center gap-1.5 font-semibold">
                    <Money value={summary.cashIn} className="text-ok-700" />
                    <span className="text-text-3">/</span>
                    <Money value={summary.cashOut} className="text-primary-700" />
                  </div>
                </div>
                <div className="rounded-lg bg-surface p-2 border border-border">
                  <div className="text-text-2">Kas Sistem Laci</div>
                  <Money value={summary.expectedCash} className="mt-0.5 block font-bold text-primary-700" />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 rounded-lg bg-surface-3 p-1">
              <button
                type="button"
                onClick={() => setTab('drawer')}
                className={`min-h-11 rounded-md px-3 text-xs font-semibold transition-colors cursor-pointer ${
                  tab === 'drawer' ? 'bg-surface text-text shadow-xs' : 'text-text-2 hover:text-text'
                }`}
              >
                Kas Masuk / Keluar
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab('close');
                  if (!actualCashInput) {
                    setActualCashInput(formatDigitsInput(summary.expectedCash));
                  }
                }}
                className={`min-h-11 rounded-md px-3 text-xs font-semibold transition-colors cursor-pointer ${
                  tab === 'close' ? 'bg-surface text-text shadow-xs' : 'text-text-2 hover:text-text'
                }`}
              >
                Tutup Shift
              </button>
            </div>

            {tab === 'drawer' ? (
              <div className="space-y-3">
                <form onSubmit={handleAddDrawerLog} className="space-y-3 rounded-xl border border-border bg-surface p-3.5">
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setDrawerType('in')}
                      className={`flex min-h-11 items-center justify-center gap-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                        drawerType === 'in'
                          ? 'border-ok-700 bg-ok-50 text-ok-700'
                          : 'border-border bg-surface text-text-2'
                      }`}
                    >
                      <ArrowDownLeft className="h-4 w-4" />
                      <span>Kas Masuk</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDrawerType('out')}
                      className={`flex min-h-11 items-center justify-center gap-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                        drawerType === 'out'
                          ? 'border-primary-700 bg-primary-50 text-primary-700'
                          : 'border-border bg-surface text-text-2'
                      }`}
                    >
                      <ArrowUpRight className="h-4 w-4" />
                      <span>Kas Keluar</span>
                    </button>
                  </div>

                  <Input
                    id="drawer-amount"
                    label="Nominal (Rp)"
                    prefix="Rp"
                    inputMode="numeric"
                    value={drawerAmountInput}
                    onChange={(e) => setDrawerAmountInput(formatDigitsInput(e.target.value))}
                    placeholder="50.000"
                  />

                  <Select
                    id="drawer-category"
                    label="Keperluan"
                    value={drawerCategory}
                    onChange={(e) => setDrawerCategory(e.target.value)}
                  >
                    {DRAWER_CATEGORIES.map((cat) => (
                      <option key={cat.value} value={cat.value}>
                        {cat.label}
                      </option>
                    ))}
                  </Select>

                  <Input
                    id="drawer-note"
                    label="Catatan (Opsional)"
                    value={drawerNote}
                    onChange={(e) => setDrawerNote(e.target.value)}
                    placeholder="Keterangan singkat"
                  />

                  <Button type="submit" disabled={submitting} className="w-full min-h-11">
                    {submitting ? 'Menyimpan...' : 'Catat Mutasi Kas'}
                  </Button>
                </form>

                {loading ? (
                  <p className="text-xs text-text-2">Memuat riwayat kas...</p>
                ) : drawerLogs.length > 0 ? (
                  <div className="space-y-2">
                    <div className="text-xs font-semibold text-text-2">Mutasi Shift Ini</div>
                    <ul className="space-y-1.5">
                      {drawerLogs.map((log) => (
                        <li
                          key={log.id}
                          className="flex items-center justify-between gap-2 rounded-lg border border-border bg-surface px-3 py-2 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <Badge variant={log.type === 'in' ? 'ok' : 'warn'}>
                                {log.type === 'in' ? 'Masuk' : 'Keluar'}
                              </Badge>
                              <span className="truncate font-medium text-text">
                                {log.note || log.category}
                              </span>
                            </div>
                            <div className="mt-0.5 text-text-3">
                              <DateText value={log.created_at} mode="time" />
                            </div>
                          </div>
                          <Money
                            value={log.amount}
                            className={`shrink-0 font-bold ${
                              log.type === 'in' ? 'text-ok-700' : 'text-primary-700'
                            }`}
                          />
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </div>
            ) : (
              <form onSubmit={handleCloseShift} className="space-y-3 rounded-xl border border-border bg-surface p-3.5">
                <div className="flex items-center gap-2 text-sm font-bold text-text">
                  <Lock className="h-4 w-4 text-primary-700" />
                  <span>Rekonsiliasi & Tutup Shift</span>
                </div>

                <Input
                  id="shift-actual-cash"
                  label="Uang Fisik di Laci (Rp)"
                  prefix="Rp"
                  inputMode="numeric"
                  value={actualCashInput}
                  onChange={(e) => setActualCashInput(formatDigitsInput(e.target.value))}
                  placeholder="0"
                />

                {closeDiff !== null && (
                  <div className="flex items-center justify-between rounded-lg border border-border bg-surface-3/50 px-3 py-2 text-xs">
                    <span className="text-text-2">Selisih (Fisik - Sistem)</span>
                    <div className="flex items-center gap-1.5">
                      <Badge
                        variant={
                          closeDiff === 0 ? 'ok' : closeDiff > 0 ? 'primary' : 'warn'
                        }
                      >
                        {closeDiff === 0 ? 'Pas' : closeDiff > 0 ? 'Lebih' : 'Kurang'}
                      </Badge>
                      <Money value={closeDiff} className="font-bold text-text" />
                    </div>
                  </div>
                )}

                <Input
                  id="shift-close-note"
                  label="Catatan Tutup Shift (Opsional)"
                  value={closeNote}
                  onChange={(e) => setCloseNote(e.target.value)}
                  placeholder="Contoh: Setoran sesuai"
                />

                <Button type="submit" disabled={submitting} className="w-full min-h-11">
                  {submitting ? 'Menutup...' : 'Tutup Shift Kasir'}
                </Button>
              </form>
            )}
          </div>
        )}

        {history.length > 0 && (
          <div className="space-y-2 border-t border-border pt-3">
            <div className="text-xs font-semibold text-text-2">Riwayat Shift Terakhir</div>
            <ul className="space-y-2">
              {history.map((item) => (
                <li
                  key={item.id}
                  className="rounded-lg border border-border bg-surface p-2.5 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-text">
                      <DateText value={item.opened_at} mode="datetime" />
                    </span>
                    <Badge
                      variant={
                        Number(item.diff_cash || 0) === 0
                          ? 'ok'
                          : Number(item.diff_cash || 0) > 0
                            ? 'primary'
                            : 'warn'
                      }
                    >
                      Selisih <Money value={item.diff_cash ?? 0} />
                    </Badge>
                  </div>
                  <div className="flex items-center justify-between text-text-2">
                    <span>
                      Sistem: <Money value={item.expected_cash ?? 0} />
                    </span>
                    <span>
                      Fisik: <Money value={item.actual_cash ?? 0} />
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </Sheet>
  );
}

export default CashShiftSheet;
