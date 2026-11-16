import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Lock,
  Minus,
  Plus,
  Save,
  ScanBarcode,
  Search,
  X,
} from 'lucide-react';
import {
  Link,
  useInRouterContext,
  useNavigate,
  useParams,
} from 'react-router';
import {
  Badge,
  Button,
  DateText,
  EmptyState,
  Input,
  Money,
  Num,
  Select,
  Sheet,
} from '../components/ui';
import {
  OPNAME_REASONS,
  OPNAME_REASON_LABELS,
  OPNAME_SCOPE_LABELS,
  cancelStockOpnameSession,
  finalizeStockOpname,
  getAdminStockOpnameById,
  saveOpnameCounts,
} from '../lib/api';
import { BarcodeScannerModal } from './BarcodeScannerModal';
import { useAuth } from './AuthContext';

const STATUS_META = {
  draft: { label: 'Draft', variant: 'warn' },
  finalized: { label: 'Selesai', variant: 'ok' },
  cancelled: { label: 'Dibatalkan', variant: 'mute' },
};

const FILTER_MODES = [
  { id: 'all', label: 'Semua' },
  { id: 'uncounted', label: 'Belum Dihitung' },
  { id: 'diff', label: 'Ada Selisih' },
  { id: 'matched', label: 'Sesuai' },
];

const SELECTABLE_REASONS = OPNAME_REASONS.filter((r) => r !== 'none');

function canAutoFocusSearch() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(hover: hover) and (pointer: fine)').matches;
}

function useSafeNavigate() {
  const inRouter = useInRouterContext();
  // eslint-disable-next-line react-hooks/rules-of-hooks
  return inRouter ? useNavigate() : null;
}

function useOptionalAuth() {
  try {
    return useAuth();
  } catch {
    return null;
  }
}

function useSafeOpnameId(explicitId) {
  const inRouter = useInRouterContext();
  // eslint-disable-next-line react-hooks/rules-of-hooks
  const params = inRouter ? useParams() : {};
  return explicitId || params?.opnameId || '';
}

function hydrateLocalItems(items = []) {
  return (Array.isArray(items) ? items : []).map((it) => {
    const hasPhysical = it.physical_qty !== null && it.physical_qty !== undefined;
    return {
      ...it,
      physicalInput: hasPhysical ? String(Math.max(0, Math.floor(Number(it.physical_qty)))) : '',
      reason: it.reason || 'none',
      note: it.note || '',
    };
  });
}

function computeItemDerived(item) {
  const raw = String(item.physicalInput ?? '').trim();
  if (raw === '') {
    return {
      counted: false,
      physicalQty: null,
      diffQty: 0,
      diffValue: 0,
      missingReason: false,
    };
  }
  const parsed = Math.max(0, Math.floor(Number(raw)));
  const sys = Number(item.system_qty ?? 0);
  const diffQty = parsed - sys;
  const unitCost = Number(item.unit_cost ?? 0);
  const diffValue = diffQty * unitCost;
  const missingReason = diffQty !== 0 && (!item.reason || item.reason === 'none');
  return {
    counted: true,
    physicalQty: parsed,
    diffQty,
    diffValue,
    missingReason,
  };
}

function renderSignedDiffValue(val) {
  const n = Number(val || 0);
  if (n > 0) {
    return (
      <span className="font-semibold text-ok-700 tabular-nums">
        +<Money value={n} />
      </span>
    );
  }
  if (n < 0) {
    return (
      <span className="font-semibold text-primary-700 tabular-nums">
        <Money value={n} />
      </span>
    );
  }
  return (
    <span className="text-text-3 tabular-nums">
      <Money value={0} />
    </span>
  );
}

export function StockOpnameWorkPage({
  opnameId: explicitOpnameId = '',
  initialOpname = null,
}) {
  const auth = useOptionalAuth();
  const hasAuth = Boolean(auth);

  const navigate = useSafeNavigate();
  const inRouter = useInRouterContext();
  const opnameId = useSafeOpnameId(explicitOpnameId);

  const role = auth?.role || 'village_admin';
  const isSuperAdmin = role === 'super_admin';
  const activeVillageId = auth?.activeVillageId || null;
  const actorUserId = auth?.user?.id || null;
  const isDemo = Boolean(auth?.session?.is_demo);

  const [opname, setOpname] = useState(() => initialOpname || null);
  const [localItems, setLocalItems] = useState(() =>
    hydrateLocalItems(initialOpname?.items || [])
  );
  const [loading, setLoading] = useState(!initialOpname);
  const [loadError, setLoadError] = useState('');

  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState('all');
  const [highlightedId, setHighlightedId] = useState('');
  const [scanMessage, setScanMessage] = useState({ type: '', text: '' });
  const [scannerOpen, setScannerOpen] = useState(false);

  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [finalizing, setFinalizing] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [showValidation, setShowValidation] = useState(false);
  const [finalizeSheetOpen, setFinalizeSheetOpen] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  const searchInputRef = useRef(null);
  const qtyInputRefs = useRef(new Map());
  const cardRefs = useRef(new Map());

  const isDraft = opname?.status === 'draft';
  const isFinalized = opname?.status === 'finalized';
  const isCancelled = opname?.status === 'cancelled';
  const isReadOnly = isSuperAdmin || !isDraft;

  const goToList = useCallback(() => {
    if (navigate) {
      navigate('/admin/stock-opname');
    } else if (typeof window !== 'undefined') {
      window.location.href = '/admin/stock-opname';
    }
  }, [navigate]);

  const hydrateFromSession = useCallback((loaded) => {
    setOpname(loaded);
    setLocalItems(hydrateLocalItems(loaded?.items || []));
    setDirty(false);
    setShowValidation(false);
  }, []);

  const fetchSession = useCallback(async () => {
    if (initialOpname && !hasAuth) return;
    if (!opnameId) {
      setLoadError('ID sesi stock opname tidak ditemukan.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadError('');
    try {
      const loaded = await getAdminStockOpnameById(opnameId, {
        isDemo,
        actorUserId,
        villageId: activeVillageId,
        isSuperAdmin,
      });
      if (!loaded) {
        setLoadError('Sesi stock opname tidak ditemukan.');
        setOpname(null);
      } else {
        hydrateFromSession(loaded);
      }
    } catch (err) {
      setLoadError(err?.message || 'Gagal memuat sesi stock opname.');
    } finally {
      setLoading(false);
    }
  }, [
    initialOpname,
    hasAuth,
    opnameId,
    isDemo,
    actorUserId,
    activeVillageId,
    isSuperAdmin,
    hydrateFromSession,
  ]);

  useEffect(() => {
    if (initialOpname) return undefined;
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      fetchSession();
    });
    return () => {
      active = false;
    };
  }, [initialOpname, fetchSession]);

  useEffect(() => {
    if (isDraft && !isSuperAdmin && canAutoFocusSearch() && searchInputRef.current) {
      searchInputRef.current.focus();
    }
  }, [isDraft, isSuperAdmin]);

  const metrics = useMemo(() => {
    let countedCount = 0;
    let uncountedCount = 0;
    let diffItemsCount = 0;
    let matchedCount = 0;
    let missingReasonCount = 0;
    let netDiffQty = 0;
    let netDiffValue = 0;

    for (const item of localItems) {
      const d = computeItemDerived(item);
      if (!d.counted) {
        uncountedCount += 1;
      } else {
        countedCount += 1;
        if (d.diffQty === 0) {
          matchedCount += 1;
        } else {
          diffItemsCount += 1;
          netDiffQty += d.diffQty;
          netDiffValue += d.diffValue;
          if (d.missingReason) {
            missingReasonCount += 1;
          }
        }
      }
    }

    return {
      totalItems: localItems.length,
      countedCount,
      uncountedCount,
      diffItemsCount,
      matchedCount,
      missingReasonCount,
      netDiffQty,
      netDiffValue,
    };
  }, [localItems]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return localItems.filter((item) => {
      const d = computeItemDerived(item);
      if (filterMode === 'uncounted' && d.counted) return false;
      if (filterMode === 'diff' && (!d.counted || d.diffQty === 0)) return false;
      if (filterMode === 'matched' && (!d.counted || d.diffQty !== 0)) return false;

      if (q) {
        const hay = `${item.product_name || ''} ${item.product_barcode || ''} ${
          item.category_name || ''
        }`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [localItems, filterMode, searchQuery]);

  const updateItemField = (itemId, patch) => {
    if (isReadOnly) return;
    setFeedback({ type: '', text: '' });
    setDirty(true);
    setLocalItems((prev) =>
      prev.map((it) => {
        if (it.id !== itemId) return it;
        const next = { ...it, ...patch };
        const d = computeItemDerived(next);
        if (d.counted && d.diffQty === 0) {
          next.reason = 'none';
        }
        return next;
      })
    );
  };

  const handlePhysicalChange = (itemId, rawVal) => {
    if (isReadOnly) return;
    if (rawVal === '') {
      updateItemField(itemId, { physicalInput: '', reason: 'none' });
      return;
    }
    const digitsOnly = String(rawVal).replace(/[^0-9]/g, '');
    if (digitsOnly === '') {
      updateItemField(itemId, { physicalInput: '', reason: 'none' });
      return;
    }
    const normalized = String(Math.max(0, parseInt(digitsOnly, 10)));
    updateItemField(itemId, { physicalInput: normalized });
  };

  const handleStepQty = (item, delta) => {
    if (isReadOnly) return;
    const raw = String(item.physicalInput ?? '').trim();
    const base = raw === '' ? Number(item.system_qty ?? 0) : Math.max(0, parseInt(raw, 10) || 0);
    const nextQty = Math.max(0, base + delta);
    updateItemField(item.id, { physicalInput: String(nextQty) });
  };

  const handleMatchSystemQty = (item) => {
    if (isReadOnly) return;
    updateItemField(item.id, {
      physicalInput: String(Math.max(0, Math.floor(Number(item.system_qty ?? 0)))),
      reason: 'none',
    });
  };

  const handleFillRemainingSystem = () => {
    if (isReadOnly) return;
    setDirty(true);
    setFeedback({ type: '', text: '' });
    setLocalItems((prev) =>
      prev.map((it) => {
        if (String(it.physicalInput ?? '').trim() !== '') return it;
        return {
          ...it,
          physicalInput: String(Math.max(0, Math.floor(Number(it.system_qty ?? 0)))),
          reason: 'none',
        };
      })
    );
  };

  const focusAndHighlightItem = useCallback((matchedItem) => {
    if (!matchedItem) return;
    setFilterMode('all');
    setSearchQuery('');
    setHighlightedId(matchedItem.id);
    setScanMessage({
      type: 'ok',
      text: `Ditemukan: ${matchedItem.product_name}`,
    });
    setTimeout(() => {
      const cardEl = cardRefs.current.get(matchedItem.id);
      if (cardEl && typeof cardEl.scrollIntoView === 'function') {
        cardEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      const qtyEl = qtyInputRefs.current.get(matchedItem.id);
      if (qtyEl && typeof qtyEl.focus === 'function') {
        qtyEl.focus();
        if (typeof qtyEl.select === 'function') {
          qtyEl.select();
        }
      }
    }, 30);
  }, []);

  const handleBarcodeMatch = useCallback(
    (code) => {
      const clean = String(code || '').trim().toLowerCase();
      if (!clean) return;
      const exactBarcode = localItems.find(
        (it) => String(it.product_barcode || '').trim().toLowerCase() === clean
      );
      if (exactBarcode) {
        focusAndHighlightItem(exactBarcode);
        return;
      }
      setScanMessage({
        type: 'error',
        text: `Barcode "${code}" tidak termasuk dalam sesi opname ini.`,
      });
    },
    [localItems, focusAndHighlightItem]
  );

  const handleSearchOrScanSubmit = (e) => {
    e.preventDefault();
    const raw = searchQuery.trim();
    if (!raw) return;
    const clean = raw.toLowerCase();

    const exactBarcode = localItems.find(
      (it) => String(it.product_barcode || '').trim().toLowerCase() === clean
    );
    if (exactBarcode) {
      focusAndHighlightItem(exactBarcode);
      return;
    }

    if (filteredItems.length === 1) {
      focusAndHighlightItem(filteredItems[0]);
      return;
    }

    if (/^[0-9]{6,}$/.test(raw)) {
      setScanMessage({
        type: 'error',
        text: `Barcode "${raw}" tidak termasuk dalam sesi opname ini.`,
      });
    }
  };

  const buildItemsPayload = useCallback(() => {
    return localItems.map((it) => {
      const raw = String(it.physicalInput ?? '').trim();
      const physicalQty = raw === '' ? null : Math.max(0, parseInt(raw, 10) || 0);
      const diffQty = physicalQty === null ? 0 : physicalQty - Number(it.system_qty ?? 0);
      return {
        item_id: it.id,
        product_id: it.product_id,
        physical_qty: physicalQty,
        reason: diffQty === 0 ? 'none' : it.reason || 'none',
        note: String(it.note || '').trim() || null,
      };
    });
  }, [localItems]);

  const handleSaveDraft = async () => {
    if (isReadOnly || saving || localItems.length === 0) return;
    setSaving(true);
    setFeedback({ type: '', text: '' });
    try {
      const updated = await saveOpnameCounts(opname.id, buildItemsPayload(), {
        isDemo,
        actorUserId,
        villageId: opname.village_id || activeVillageId,
        isSuperAdmin: false,
      });
      hydrateFromSession(updated);
      setFeedback({ type: 'ok', text: 'Hitungan draft tersimpan.' });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err?.message || 'Gagal menyimpan hitungan draft.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleOpenFinalizeSheet = () => {
    if (isReadOnly) return;
    setShowValidation(true);
    setFeedback({ type: '', text: '' });
    setFinalizeSheetOpen(true);
  };

  const handleConfirmFinalize = async () => {
    if (isReadOnly || finalizing) return;
    if (metrics.uncountedCount > 0 || metrics.missingReasonCount > 0) {
      setShowValidation(true);
      return;
    }

    setFinalizing(true);
    setFeedback({ type: '', text: '' });
    try {
      const villageScope = opname.village_id || activeVillageId;
      if (dirty || localItems.length > 0) {
        await saveOpnameCounts(opname.id, buildItemsPayload(), {
          isDemo,
          actorUserId,
          villageId: villageScope,
          isSuperAdmin: false,
        });
      }
      const finalized = await finalizeStockOpname(opname.id, {
        isDemo,
        actorUserId,
        villageId: villageScope,
        isSuperAdmin: false,
      });
      hydrateFromSession(finalized);
      setFinalizeSheetOpen(false);
      setFeedback({
        type: 'ok',
        text: 'Stock opname selesai. Stok produk telah diperbarui dan sesi terkunci permanen.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err?.message || 'Gagal menyelesaikan stock opname.',
      });
    } finally {
      setFinalizing(false);
    }
  };

  const handleCancelSession = async () => {
    if (isReadOnly || cancelling) return;
    setCancelling(true);
    setFeedback({ type: '', text: '' });
    try {
      const cancelled = await cancelStockOpnameSession(opname.id, {
        isDemo,
        actorUserId,
        villageId: opname.village_id || activeVillageId,
        isSuperAdmin: false,
      });
      hydrateFromSession(cancelled);
      setConfirmCancel(false);
      setFeedback({ type: 'ok', text: 'Sesi stock opname dibatalkan.' });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err?.message || 'Gagal membatalkan sesi stock opname.',
      });
    } finally {
      setCancelling(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-3">
        <div className="h-12 animate-pulse rounded-xl border border-border bg-surface-3" />
        <div className="h-24 animate-pulse rounded-xl border border-border bg-surface-3" />
        <div className="h-40 animate-pulse rounded-xl border border-border bg-surface-3" />
      </div>
    );
  }

  if (loadError || !opname) {
    return (
      <div className="rounded-xl border border-border bg-surface py-10">
        <EmptyState
          message={loadError || 'Sesi stock opname tidak ditemukan.'}
          actionLabel="Kembali ke Daftar"
          onAction={goToList}
        />
      </div>
    );
  }

  const statusMeta = STATUS_META[opname.status] || STATUS_META.draft;
  const scopeLabel =
    opname.scope_type === 'category' && opname.category_name
      ? `${OPNAME_SCOPE_LABELS.category}: ${opname.category_name}`
      : OPNAME_SCOPE_LABELS[opname.scope_type] || 'Semua Produk';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          {inRouter ? (
            <Link
              to="/admin/stock-opname"
              className="inline-flex min-h-11 items-center gap-1.5 text-xs font-semibold text-text-2 hover:text-primary-700 md:min-h-0"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Daftar Stock Opname
            </Link>
          ) : (
            <a
              href="/admin/stock-opname"
              className="inline-flex min-h-11 items-center gap-1.5 text-xs font-semibold text-text-2 hover:text-primary-700 md:min-h-0"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Daftar Stock Opname
            </a>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-bold text-text tabular-nums md:text-2xl">
              {opname.opname_number}
            </h1>
            <Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-text-3">
            <span className="font-medium text-text-2">{scopeLabel}</span>
            {isSuperAdmin && <span>{opname.kdkmp_name}</span>}
            <span>
              Dibuat <DateText value={opname.created_at} mode="datetime" />
            </span>
          </div>

          {opname.note && <p className="text-xs text-text-2">{opname.note}</p>}
        </div>
      </div>

      {isFinalized && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-ok-700/30 bg-ok-50 px-3 py-2.5 text-xs font-medium text-ok-700">
          <Lock className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            Sesi selesai &amp; terkunci permanen
            {opname.finalized_at ? (
              <>
                {' '}
                pada <DateText value={opname.finalized_at} mode="datetime" />
              </>
            ) : null}
            .
          </span>
        </div>
      )}

      {isCancelled && (
        <div className="flex items-center gap-2 rounded-xl border border-border bg-surface-3 px-3 py-2.5 text-xs font-medium text-text-2">
          <Lock className="h-4 w-4 shrink-0 text-text-3" aria-hidden="true" />
          <span>Sesi stock opname dibatalkan.</span>
        </div>
      )}

      {isSuperAdmin && isDraft && (
        <div className="flex items-center gap-2 rounded-xl border border-border bg-surface-3 px-3 py-2.5 text-xs font-medium text-text-2">
          <Lock className="h-4 w-4 shrink-0 text-text-3" aria-hidden="true" />
          <span>Mode baca-saja untuk Super Admin.</span>
        </div>
      )}

      {feedback.text && (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={`rounded-xl border px-3 py-2.5 text-xs font-medium ${
            feedback.type === 'error'
              ? 'border-primary-700/30 bg-primary-50 text-primary-700'
              : 'border-ok-700/30 bg-ok-50 text-ok-700'
          }`}
        >
          {feedback.text}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-xl border border-border bg-surface p-3">
          <p className="text-xs font-medium text-text-3">Sudah Dihitung</p>
          <p className="mt-1 text-lg font-bold text-text tabular-nums">
            <Num value={metrics.countedCount} /> / <Num value={metrics.totalItems} />
          </p>
        </div>
        <div className="rounded-xl border border-border bg-surface p-3">
          <p className="text-xs font-medium text-text-3">Item Berselisih</p>
          <p className="mt-1 text-lg font-bold text-text tabular-nums">
            <Num value={metrics.diffItemsCount} />
          </p>
        </div>
        <div className="rounded-xl border border-border bg-surface p-3">
          <p className="text-xs font-medium text-text-3">Selisih Qty</p>
          <p
            className={`mt-1 text-lg font-bold tabular-nums ${
              metrics.netDiffQty > 0
                ? 'text-ok-700'
                : metrics.netDiffQty < 0
                ? 'text-primary-700'
                : 'text-text-3'
            }`}
          >
            <Num value={metrics.netDiffQty} prefix={metrics.netDiffQty > 0 ? '+' : ''} />
          </p>
        </div>
        <div className="rounded-xl border border-border bg-surface p-3">
          <p className="text-xs font-medium text-text-3">Nilai Selisih</p>
          <p className="mt-1 text-lg font-bold tabular-nums">
            {renderSignedDiffValue(metrics.netDiffValue)}
          </p>
        </div>
      </div>

      <div className="space-y-3 rounded-xl border border-border bg-surface p-3">
        <form onSubmit={handleSearchOrScanSubmit} className="flex items-stretch gap-2">
          <div className="relative min-w-0 flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-3"
              aria-hidden="true"
            />
            <Input
              ref={searchInputRef}
              aria-label="Scan barcode atau cari produk"
              placeholder="Scan barcode atau cari produk..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                if (scanMessage.text) setScanMessage({ type: '', text: '' });
              }}
              className="pl-9 pr-9"
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="Bersihkan pencarian"
                onClick={() => {
                  setSearchQuery('');
                  setHighlightedId('');
                }}
                className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-text-3 hover:bg-surface-3 hover:text-text"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>

          {!isReadOnly && (
            <Button
              type="button"
              variant="secondary"
              className="min-h-11 shrink-0"
              onClick={() => setScannerOpen(true)}
            >
              <ScanBarcode className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Scan Barcode</span>
            </Button>
          )}
        </form>

        {scanMessage.text && (
          <p
            role={scanMessage.type === 'error' ? 'alert' : 'status'}
            className={`text-xs font-medium ${
              scanMessage.type === 'error' ? 'text-primary-700' : 'text-ok-700'
            }`}
          >
            {scanMessage.text}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Filter item opname">
            {FILTER_MODES.map((m) => {
              const active = filterMode === m.id;
              const badgeCount =
                m.id === 'all'
                  ? metrics.totalItems
                  : m.id === 'uncounted'
                  ? metrics.uncountedCount
                  : m.id === 'diff'
                  ? metrics.diffItemsCount
                  : metrics.matchedCount;
              return (
                <button
                  key={m.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setFilterMode(m.id)}
                  className={`min-h-11 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                    active
                      ? 'border-primary-700 bg-primary-50 text-primary-700'
                      : 'border-border bg-surface text-text-2 hover:bg-surface-3'
                  }`}
                >
                  {m.label} (<Num value={badgeCount} />)
                </button>
              );
            })}
          </div>

          {!isReadOnly && metrics.uncountedCount > 0 && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="min-h-11"
              onClick={handleFillRemainingSystem}
            >
              <Check className="h-4 w-4" aria-hidden="true" />
              Samakan Sisa = Sistem (<Num value={metrics.uncountedCount} />)
            </Button>
          )}
        </div>
      </div>

      {filteredItems.length === 0 ? (
        <div className="rounded-xl border border-border bg-surface py-10">
          <EmptyState
            message="Tidak ada produk pada filter ini."
            actionLabel={filterMode !== 'all' || searchQuery ? 'Tampilkan Semua' : undefined}
            onAction={
              filterMode !== 'all' || searchQuery
                ? () => {
                    setFilterMode('all');
                    setSearchQuery('');
                  }
                : undefined
            }
          />
        </div>
      ) : (
        <div className="space-y-3">
          {filteredItems.map((item) => {
            const derived = computeItemDerived(item);
            const isHighlighted = highlightedId === item.id;
            const showReasonError =
              showValidation && derived.counted && derived.missingReason;

            let diffBadge = <Badge variant="warn">Belum Dihitung</Badge>;
            if (derived.counted) {
              if (derived.diffQty > 0) {
                diffBadge = (
                  <Badge variant="ok">
                    <Num value={derived.diffQty} prefix="+" /> {item.product_unit}
                  </Badge>
                );
              } else if (derived.diffQty < 0) {
                diffBadge = (
                  <Badge variant="primary">
                    <Num value={derived.diffQty} /> {item.product_unit}
                  </Badge>
                );
              } else {
                diffBadge = <Badge variant="mute">Sesuai</Badge>;
              }
            }

            return (
              <article
                key={item.id}
                ref={(el) => {
                  if (el) cardRefs.current.set(item.id, el);
                  else cardRefs.current.delete(item.id);
                }}
                data-highlighted={isHighlighted ? 'true' : undefined}
                className={`space-y-3 rounded-xl border p-3 transition-colors ${
                  isHighlighted
                    ? 'border-primary-700 bg-primary-50 ring-2 ring-primary-700'
                    : 'border-border bg-surface'
                }`}
              >
                <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-sm font-bold text-text">{item.product_name}</h2>
                      {diffBadge}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-text-3">
                      {item.category_name && <span>{item.category_name}</span>}
                      {item.product_barcode && (
                        <span className="tabular-nums">{item.product_barcode}</span>
                      )}
                      <span>
                        Sistem:{' '}
                        <strong className="text-text tabular-nums">
                          <Num value={item.system_qty} /> {item.product_unit}
                        </strong>
                      </span>
                      <span>
                        HPP: <Money value={item.unit_cost} />
                      </span>
                      {derived.counted && derived.diffQty !== 0 && (
                        <span>Selisih: {renderSignedDiffValue(derived.diffValue)}</span>
                      )}
                    </div>
                  </div>

                  {isReadOnly ? (
                    <div className="flex items-center justify-between gap-4 rounded-lg bg-surface-3 px-3 py-2 text-xs md:justify-end">
                      <span className="text-text-3">Fisik:</span>
                      <strong className="text-sm text-text tabular-nums">
                        {derived.counted ? (
                          <>
                            <Num value={derived.physicalQty} /> {item.product_unit}
                          </>
                        ) : (
                          '-'
                        )}
                      </strong>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          aria-label={`Kurangi jumlah fisik ${item.product_name}`}
                          onClick={() => handleStepQty(item, -1)}
                          className="flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-border bg-surface text-text hover:bg-surface-3"
                        >
                          <Minus className="h-4 w-4" aria-hidden="true" />
                        </button>
                        <input
                          ref={(el) => {
                            if (el) qtyInputRefs.current.set(item.id, el);
                            else qtyInputRefs.current.delete(item.id);
                          }}
                          type="number"
                          inputMode="numeric"
                          min="0"
                          step="1"
                          placeholder="-"
                          aria-label={`Jumlah fisik ${item.product_name}`}
                          value={item.physicalInput}
                          onChange={(e) => handlePhysicalChange(item.id, e.target.value)}
                          className="min-h-11 w-24 rounded-xl border border-border bg-surface px-2 text-center text-base font-bold text-text tabular-nums outline-none focus:border-primary-700 focus:ring-1 focus:ring-primary-700"
                        />
                        <button
                          type="button"
                          aria-label={`Tambah jumlah fisik ${item.product_name}`}
                          onClick={() => handleStepQty(item, 1)}
                          className="flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-border bg-surface text-text hover:bg-surface-3"
                        >
                          <Plus className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>

                      <Button
                        type="button"
                        variant={derived.counted && derived.diffQty === 0 ? 'primary' : 'secondary'}
                        size="sm"
                        className="min-h-11"
                        onClick={() => handleMatchSystemQty(item)}
                      >
                        Sesuai
                      </Button>
                    </div>
                  )}
                </div>

                {derived.counted && derived.diffQty !== 0 && (
                  <div className="grid grid-cols-1 gap-2 border-t border-border pt-2.5 md:grid-cols-2">
                    {isReadOnly ? (
                      <div className="text-xs text-text-2">
                        Alasan:{' '}
                        <strong className="text-text">
                          {OPNAME_REASON_LABELS[item.reason] || item.reason}
                        </strong>
                        {item.note ? ` · ${item.note}` : ''}
                      </div>
                    ) : (
                      <>
                        <Select
                          label="Alasan Selisih"
                          aria-label={`Alasan selisih ${item.product_name}`}
                          value={item.reason || 'none'}
                          onChange={(e) =>
                            updateItemField(item.id, { reason: e.target.value })
                          }
                          error={showReasonError ? 'Alasan selisih wajib dipilih.' : ''}
                        >
                          <option value="none">Pilih alasan...</option>
                          {SELECTABLE_REASONS.map((r) => (
                            <option key={r} value={r}>
                              {OPNAME_REASON_LABELS[r] || r}
                            </option>
                          ))}
                        </Select>

                        <Input
                          label="Catatan Item (Opsional)"
                          aria-label={`Catatan ${item.product_name}`}
                          placeholder="Keterangan singkat..."
                          value={item.note || ''}
                          onChange={(e) =>
                            updateItemField(item.id, { note: e.target.value })
                          }
                          maxLength={200}
                        />
                      </>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {!isReadOnly && (
        <div className="sticky bottom-14 z-20 rounded-xl border border-border bg-surface p-3 shadow-sm md:bottom-0">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-text-2 tabular-nums">
              <strong className="text-text">
                <Num value={metrics.countedCount} />/<Num value={metrics.totalItems} />
              </strong>{' '}
              dihitung · Nilai selisih: {renderSignedDiffValue(metrics.netDiffValue)}
              {dirty && <span className="ml-2 text-warn-700">· Belum disimpan</span>}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {confirmCancel ? (
                <>
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    className="min-h-11"
                    disabled={cancelling}
                    onClick={handleCancelSession}
                  >
                    Ya, Batalkan
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="min-h-11"
                    onClick={() => setConfirmCancel(false)}
                  >
                    Kembali
                  </Button>
                </>
              ) : (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="min-h-11 text-primary-700"
                  onClick={() => setConfirmCancel(true)}
                >
                  Batalkan Sesi
                </Button>
              )}

              <Button
                type="button"
                variant="secondary"
                className="min-h-11"
                disabled={saving || finalizing}
                onClick={handleSaveDraft}
              >
                <Save className="h-4 w-4" aria-hidden="true" />
                {saving ? 'Menyimpan...' : 'Simpan Draft'}
              </Button>

              <Button
                type="button"
                variant="primary"
                className="min-h-11"
                disabled={saving || finalizing || metrics.totalItems === 0}
                onClick={handleOpenFinalizeSheet}
              >
                <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
                Selesaikan Opname
              </Button>
            </div>
          </div>
        </div>
      )}

      <BarcodeScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        mode="raw"
        title="Scan Barcode Stock Opname"
        onScan={(code) => {
          setScannerOpen(false);
          handleBarcodeMatch(code);
        }}
      />

      <Sheet
        open={finalizeSheetOpen}
        onClose={() => !finalizing && setFinalizeSheetOpen(false)}
        title="Selesaikan Stock Opname"
        dialogOnLg
        footer={
          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              className="min-h-11"
              onClick={() => setFinalizeSheetOpen(false)}
              disabled={finalizing}
            >
              Kembali
            </Button>
            <Button
              type="button"
              variant="primary"
              className="min-h-11"
              disabled={
                finalizing ||
                metrics.uncountedCount > 0 ||
                metrics.missingReasonCount > 0
              }
              onClick={handleConfirmFinalize}
            >
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              {finalizing ? 'Menyelesaikan...' : 'Konfirmasi Selesaikan'}
            </Button>
          </div>
        }
      >
        <div className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-2 rounded-xl border border-border bg-surface-3 p-3">
            <div>
              <p className="text-text-3">Total Produk</p>
              <p className="mt-0.5 text-sm font-bold text-text tabular-nums">
                <Num value={metrics.totalItems} />
              </p>
            </div>
            <div>
              <p className="text-text-3">Item Berubah Stok</p>
              <p className="mt-0.5 text-sm font-bold text-text tabular-nums">
                <Num value={metrics.diffItemsCount} />
              </p>
            </div>
            <div>
              <p className="text-text-3">Selisih Qty Bersih</p>
              <p className="mt-0.5 text-sm font-bold text-text tabular-nums">
                <Num
                  value={metrics.netDiffQty}
                  prefix={metrics.netDiffQty > 0 ? '+' : ''}
                />
              </p>
            </div>
            <div>
              <p className="text-text-3">Nilai Selisih</p>
              <p className="mt-0.5 text-sm font-bold tabular-nums">
                {renderSignedDiffValue(metrics.netDiffValue)}
              </p>
            </div>
          </div>

          {metrics.uncountedCount > 0 && (
            <div className="space-y-2 rounded-xl border border-primary-700/30 bg-primary-50 p-3 text-primary-700">
              <p className="font-semibold">
                Masih ada <Num value={metrics.uncountedCount} /> produk yang belum diisi
                jumlah fisiknya.
              </p>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="min-h-11"
                onClick={handleFillRemainingSystem}
              >
                Isi Sisa Sesuai Sistem (<Num value={metrics.uncountedCount} />)
              </Button>
            </div>
          )}

          {metrics.missingReasonCount > 0 && (
            <div className="space-y-2 rounded-xl border border-primary-700/30 bg-primary-50 p-3 text-primary-700">
              <p className="font-semibold">
                <Num value={metrics.missingReasonCount} /> item berselisih belum memilih
                alasan selisih.
              </p>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="min-h-11"
                onClick={() => {
                  setFinalizeSheetOpen(false);
                  setFilterMode('diff');
                }}
              >
                Tampilkan Item Berselisih
              </Button>
            </div>
          )}

          {metrics.uncountedCount === 0 && metrics.missingReasonCount === 0 && (
            <div className="rounded-xl border border-border bg-surface-3 p-3 text-text-2">
              Stok produk yang berselisih akan disesuaikan dengan jumlah fisik dan sesi
              opname ini dikunci permanen.
            </div>
          )}
        </div>
      </Sheet>
    </div>
  );
}

export default StockOpnameWorkPage;
