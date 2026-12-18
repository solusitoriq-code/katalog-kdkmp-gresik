import { useState, useEffect, useMemo, useRef } from 'react';
import {
  ArrowLeft,
  Check,
  ScanBarcode,
  Star,
} from 'lucide-react';
import {
  Badge,
  Button,
  EmptyState,
  Input,
  Money,
  Num,
  Select,
  Sheet,
  Skeleton,
} from '../components/ui';
import { ProductImage } from '../components/ProductImage';
import {
  PRODUCT_STOCK_OPTIONS,
  adoptMasterProduct,
  getMasterProducts,
} from '../lib/api';
import { formatDigitsInput, parseFormattedInt } from '../lib/format';
import {
  MASTER_PICKER_PAGE_STEP,
  filterAndOrderMasterProducts,
} from './adminProductUtils';
import { BarcodeScannerModal } from './BarcodeScannerModal';
import { PackUnitFields } from './PackUnitFields';
import {
  PURCHASE_LIMIT_IDENTITY_OPTIONS,
  PURCHASE_LIMIT_PERIOD_OPTIONS,
} from '../lib/purchaseLimit';

export function MasterProductPickerSheet({
  open,
  onClose,
  villageId,
  categories = [],
  existingProducts = [],
  initialMasterProducts = null,
  initialSelectedMasterProduct = null,
  initialOnlyUnadopted = false,
  pageStep = MASTER_PICKER_PAGE_STEP,
  isDemo = false,
  actorUserId,
  onLoaded,
  onAdopted,
}) {
  const [masterProducts, setMasterProducts] = useState(
    () => initialMasterProducts ?? []
  );
  const [loading, setLoading] = useState(
    () => Boolean(open && initialMasterProducts === null)
  );
  const [loadError, setLoadError] = useState('');

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [onlyUnadopted, setOnlyUnadopted] = useState(() => Boolean(initialOnlyUnadopted));
  const [visibleCount, setVisibleCount] = useState(() =>
    Math.max(1, Number(pageStep) || MASTER_PICKER_PAGE_STEP)
  );
  const [scannerOpen, setScannerOpen] = useState(false);

  const onLoadedRef = useRef(onLoaded);
  useEffect(() => {
    onLoadedRef.current = onLoaded;
  }, [onLoaded]);

  const [selectedMaster, setSelectedMaster] = useState(
    () => initialSelectedMasterProduct
  );
  const [trackStock, setTrackStock] = useState(true);
  const [stockQtyInput, setStockQtyInput] = useState('0');
  const [minStockInput, setMinStockInput] = useState('0');
  const [stockStatus, setStockStatus] = useState('habis');
  const [isFeatured, setIsFeatured] = useState(false);
  const [retailOnly, setRetailOnly] = useState(true);
  const [purchaseLimitEnabled, setPurchaseLimitEnabled] = useState(false);
  const [purchaseLimitIdentity, setPurchaseLimitIdentity] = useState('ktp');
  const [purchaseLimitMaxQtyInput, setPurchaseLimitMaxQtyInput] = useState('1');
  const [purchaseLimitPeriod, setPurchaseLimitPeriod] = useState('daily');
  const [formError, setFormError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!open || initialMasterProducts !== null) return undefined;
    let active = true;

    Promise.resolve()
      .then(() => {
        if (!active) return null;
        setLoading(true);
        setLoadError('');
        return getMasterProducts({ activeOnly: true, isDemo, actorUserId });
      })
      .then((rows) => {
        if (!active || !rows) return;
        setMasterProducts(rows);
        setLoading(false);
        onLoadedRef.current?.(rows);
      })
      .catch((err) => {
        if (!active) return;
        setLoadError(err?.message || 'Gagal memuat daftar Master Produk.');
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [open, initialMasterProducts, isDemo, actorUserId]);

  const adoptedMasterIds = useMemo(() => {
    const ids = new Set();
    for (const p of existingProducts || []) {
      if (p?.master_product_id) {
        ids.add(p.master_product_id);
      }
    }
    return ids;
  }, [existingProducts]);

  const categoryFilterOptions = useMemo(
    () => [
      { value: '', label: 'Semua Kategori' },
      ...categories.map((c) => ({ value: c.id, label: c.name })),
    ],
    [categories]
  );

  const resolvedPageStep = Math.max(
    1,
    Number(pageStep) || MASTER_PICKER_PAGE_STEP
  );

  const { items: filteredMasters, unadoptedCount } = useMemo(
    () =>
      filterAndOrderMasterProducts(masterProducts, {
        adoptedMasterIds,
        selectedCategory,
        searchQuery,
        onlyUnadopted,
      }),
    [masterProducts, adoptedMasterIds, selectedCategory, searchQuery, onlyUnadopted]
  );

  const visibleMasters = useMemo(
    () => filteredMasters.slice(0, visibleCount),
    [filteredMasters, visibleCount]
  );
  const remainingCount = Math.max(0, filteredMasters.length - visibleMasters.length);

  const handleResetFilters = () => {
    setSearchQuery('');
    setSelectedCategory('');
    setOnlyUnadopted(false);
    setVisibleCount(resolvedPageStep);
  };

  const handleSelectMaster = (masterItem) => {
    setSelectedMaster(masterItem);
    setTrackStock(true);
    setStockQtyInput('0');
    setMinStockInput('0');
    setStockStatus('habis');
    setIsFeatured(false);
    setRetailOnly(true);
    setPurchaseLimitEnabled(false);
    setPurchaseLimitIdentity('ktp');
    setPurchaseLimitMaxQtyInput('1');
    setPurchaseLimitPeriod('daily');
    setFormError('');
  };

  const handleSubmitAdopt = async (event) => {
    event.preventDefault();
    if (!selectedMaster?.id) return;
    setFormError('');

    const parsedStockQty =
      stockQtyInput.trim() === '' ? 0 : parseFormattedInt(stockQtyInput);
    if (trackStock && (parsedStockQty === null || parsedStockQty < 0)) {
      setFormError('Stok awal minimal 0.');
      return;
    }

    const parsedMinStock =
      minStockInput.trim() === '' ? 0 : parseFormattedInt(minStockInput);
    if (trackStock && (parsedMinStock === null || parsedMinStock < 0)) {
      setFormError('Stok minimum minimal 0.');
      return;
    }

    const parsedPurchaseLimitMaxQty = purchaseLimitEnabled
      ? parseFormattedInt(purchaseLimitMaxQtyInput)
      : 1;
    if (
      purchaseLimitEnabled &&
      (parsedPurchaseLimitMaxQty === null || parsedPurchaseLimitMaxQty < 1)
    ) {
      setFormError('Maksimal pembelian minimal 1.');
      return;
    }

    const hasMasterPack = Boolean(
      selectedMaster.pack_unit &&
        String(selectedMaster.pack_unit).trim() &&
        Number(selectedMaster.pack_qty) >= 2
    );
    const effectiveRetailOnly =
      !hasMasterPack || purchaseLimitEnabled ? true : retailOnly;

    setIsSubmitting(true);
    try {
      const adoptPayload = {
        villageId,
        masterProductId: selectedMaster.id,
        stock_qty: parsedStockQty ?? 0,
        min_stock: parsedMinStock ?? 0,
        track_stock: trackStock,
        stock_status: stockStatus,
        is_featured: isFeatured,
        ...(hasMasterPack ? { retail_only: effectiveRetailOnly } : {}),
        ...(purchaseLimitEnabled
          ? {
              purchase_limit_enabled: true,
              purchase_limit_identity: purchaseLimitIdentity,
              purchase_limit_max_qty: parsedPurchaseLimitMaxQty ?? 1,
              purchase_limit_period: purchaseLimitPeriod,
            }
          : {}),
      };
      const created = await adoptMasterProduct(adoptPayload, {
        isDemo,
        actorUserId,
      });
      onAdopted?.(created);
      onClose?.();
    } catch (err) {
      setFormError(err?.message || 'Gagal menambahkan produk dari Master Produk.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
      <Sheet
        open={open}
        onClose={onClose}
        title={selectedMaster ? 'Atur Stok Awal Produk' : 'Pilih Produk Master'}
        dialogOnLg
        mobileFull
        footer={
          selectedMaster ? (
            <div className="flex items-center justify-between gap-2">
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  setSelectedMaster(null);
                  setFormError('');
                }}
                disabled={isSubmitting}
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Ganti Produk
              </Button>
              <Button
                type="submit"
                form="adopt-master-product-form"
                variant="primary"
                disabled={isSubmitting}
              >
                <Check className="h-4 w-4" aria-hidden="true" />
                {isSubmitting ? 'Menyimpan...' : 'Tambahkan ke Koperasi'}
              </Button>
            </div>
          ) : (
            <div className="flex items-center justify-end">
              <Button type="button" variant="secondary" onClick={onClose}>
                Tutup
              </Button>
            </div>
          )
        }
      >
        {selectedMaster ? (() => {
          const hasMasterPack = Boolean(
            selectedMaster.pack_unit &&
              String(selectedMaster.pack_unit).trim() &&
              Number(selectedMaster.pack_qty) >= 2
          );
          const effectiveRetailOnly =
            !hasMasterPack || purchaseLimitEnabled ? true : retailOnly;

          return (
            <form
              id="adopt-master-product-form"
              onSubmit={handleSubmitAdopt}
              noValidate
              className="space-y-4"
            >
              {formError && (
                <div
                  role="alert"
                  className="rounded-lg border border-primary-700 bg-primary-50 px-3 py-2 text-xs font-medium text-primary-700"
                >
                  {formError}
                </div>
              )}

              <div className="rounded-xl border border-border bg-surface-3 p-3.5 space-y-2.5">
                <div className="flex items-start gap-3">
                  <ProductImage
                    src={selectedMaster.image_url}
                    alt={selectedMaster.name}
                    width="56"
                    height="56"
                    loading="eager"
                    className="h-14 w-14 shrink-0 rounded-lg border border-border bg-surface object-contain"
                    fallbackClassName="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg border border-border bg-surface text-text-3"
                    iconClassName="h-5 w-5"
                  />

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <Badge variant="mute">Master</Badge>
                      {selectedMaster.category_name && (
                        <span className="truncate text-xs text-text-2">
                          {selectedMaster.category_name}
                        </span>
                      )}
                    </div>
                    <h3 className="mt-1 text-sm font-bold text-text">
                      {selectedMaster.name}
                    </h3>
                    {selectedMaster.barcode && (
                      <div className="mt-0.5 font-mono text-xs text-text-3 tabular-nums">
                        {selectedMaster.barcode}
                      </div>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 border-t border-border pt-2.5 text-xs">
                  <div>
                    <span className="text-text-3">Harga Jual</span>
                    <div className="flex flex-wrap items-baseline gap-1.5">
                      <Money
                        value={selectedMaster.price}
                        className="text-sm font-bold text-primary-700"
                      />
                      <span className="text-text-2">/ {selectedMaster.unit}</span>
                      {!effectiveRetailOnly && hasMasterPack && (
                        <span className="text-text-3">
                          · <Money value={selectedMaster.price * selectedMaster.pack_qty} />/
                          {selectedMaster.pack_unit} (×<Num value={selectedMaster.pack_qty} />)
                        </span>
                      )}
                    </div>
                    {selectedMaster.original_price > selectedMaster.price && (
                      <Money
                        value={selectedMaster.original_price}
                        className="text-text-3 line-through"
                      />
                    )}
                  </div>
                  <div className="text-right">
                    <span className="text-text-3">Harga Beli / HPP</span>
                    <div>
                      <Money
                        value={selectedMaster.cost_price ?? 0}
                        className="text-sm font-semibold text-text"
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className="space-y-3 rounded-lg border border-border bg-surface px-3.5 py-3">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-sm font-semibold text-text">
                    Pantau Jumlah Stok
                  </span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={trackStock}
                    aria-label="Pantau Jumlah Stok"
                    onClick={() => {
                      setTrackStock((prev) => {
                        const next = !prev;
                        if (!next && stockStatus === 'habis') {
                          setStockStatus('ready');
                        } else if (next && stockStatus !== 'pre-order') {
                          const parsed = parseFormattedInt(stockQtyInput) ?? 0;
                          setStockStatus(parsed > 0 ? 'ready' : 'habis');
                        }
                        return next;
                      });
                    }}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors ${
                      trackStock
                        ? 'border-ok-700 bg-ok-700'
                        : 'border-border bg-surface-3'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 rounded-full bg-surface shadow-sm transition-transform ${
                        trackStock ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>

                {trackStock && (
                  <div className="grid grid-cols-1 gap-3 border-t border-border pt-3 md:grid-cols-2">
                    <Input
                      label="Stok Awal"
                      type="text"
                      inputMode="numeric"
                      value={stockQtyInput}
                      onChange={(e) => {
                        const formatted = formatDigitsInput(e.target.value);
                        setStockQtyInput(formatted);
                        const parsed = parseFormattedInt(formatted) ?? 0;
                        if (stockStatus !== 'pre-order') {
                          setStockStatus(parsed > 0 ? 'ready' : 'habis');
                        }
                      }}
                      placeholder="0"
                      className="tabular-nums text-right"
                    />

                    <Input
                      label="Stok Minimum"
                      type="text"
                      inputMode="numeric"
                      value={minStockInput}
                      onChange={(e) =>
                        setMinStockInput(formatDigitsInput(e.target.value))
                      }
                      placeholder="0"
                      className="tabular-nums text-right"
                    />
                  </div>
                )}

                <Select
                  label="Status Stok"
                  value={stockStatus}
                  onChange={(e) => setStockStatus(e.target.value)}
                  options={PRODUCT_STOCK_OPTIONS}
                />
              </div>

              {hasMasterPack && (
                <PackUnitFields
                  baseUnit={selectedMaster.unit || 'pcs'}
                  basePrice={selectedMaster.price ?? 0}
                  packUnitSelect={selectedMaster.pack_unit}
                  packQty={String(selectedMaster.pack_qty)}
                  packUnitOptions={[
                    { value: selectedMaster.pack_unit, label: selectedMaster.pack_unit },
                  ]}
                  disabled
                  lockedByLimit={purchaseLimitEnabled}
                  showRetailOnlyToggle
                  retailOnly={effectiveRetailOnly}
                  onRetailOnlyChange={(nextVal) => setRetailOnly(Boolean(nextVal))}
                />
              )}

              <div className="space-y-3 rounded-lg border border-border bg-surface px-3.5 py-2.5">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-sm font-medium text-text">
                    Batasi Pembelian per Pembeli
                  </span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={purchaseLimitEnabled}
                    aria-label="Batasi Pembelian per Pembeli"
                    onClick={() => {
                      setPurchaseLimitEnabled((prev) => {
                        const next = !prev;
                        if (next) setRetailOnly(true);
                        return next;
                      });
                    }}
                    className={`inline-flex min-h-11 min-w-16 items-center justify-center rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                      purchaseLimitEnabled
                        ? 'border-primary-700 bg-primary-700 text-white'
                        : 'border-border bg-surface-3 text-text-2'
                    }`}
                  >
                    {purchaseLimitEnabled ? 'Aktif' : 'Nonaktif'}
                  </button>
                </div>
                {purchaseLimitEnabled && selectedMaster.pack_unit && (
                  <p className="text-xs font-medium text-warn-700">
                    Produk subsidi hanya dijual eceran ({selectedMaster.unit}); kemasan{' '}
                    {selectedMaster.pack_unit} dinonaktifkan.
                  </p>
                )}

                {purchaseLimitEnabled && (
                  <div className="grid grid-cols-1 gap-3 border-t border-border pt-3 md:grid-cols-3">
                    <Select
                      label="Basis Identitas"
                      value={purchaseLimitIdentity}
                      onChange={(e) => setPurchaseLimitIdentity(e.target.value)}
                      options={PURCHASE_LIMIT_IDENTITY_OPTIONS}
                    />

                    <Input
                      label="Maksimal Jumlah"
                      type="text"
                      inputMode="numeric"
                      value={purchaseLimitMaxQtyInput}
                      onChange={(e) =>
                        setPurchaseLimitMaxQtyInput(
                          formatDigitsInput(e.target.value)
                        )
                      }
                      placeholder="1"
                      className="tabular-nums text-right"
                    />

                    <Select
                      label="Periode Reset"
                      value={purchaseLimitPeriod}
                      onChange={(e) => setPurchaseLimitPeriod(e.target.value)}
                      options={PURCHASE_LIMIT_PERIOD_OPTIONS}
                    />
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between rounded-lg border border-border bg-surface px-3.5 py-2.5">
                <span className="inline-flex items-center gap-2 text-sm font-medium text-text">
                  <Star className="h-4 w-4 text-primary-700" aria-hidden="true" />
                  Produk Unggulan
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={isFeatured}
                  aria-label="Produk Unggulan"
                  onClick={() => setIsFeatured((prev) => !prev)}
                  className={`inline-flex min-h-11 min-w-16 items-center justify-center rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    isFeatured
                      ? 'border-primary-700 bg-primary-700 text-white'
                      : 'border-border bg-surface-3 text-text-2'
                  }`}
                >
                  {isFeatured ? 'Aktif' : 'Nonaktif'}
                </button>
              </div>
            </form>
          );
        })() : (
          <div className="space-y-3">
            <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
              <div className="flex items-center gap-1.5">
                <Input
                  aria-label="Cari produk master"
                  placeholder="Cari nama / barcode..."
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setVisibleCount(resolvedPageStep);
                  }}
                  containerClassName="flex-1"
                />
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setScannerOpen(true)}
                  className="min-h-11 shrink-0 px-2.5"
                  aria-label="Pindai barcode produk master"
                >
                  <ScanBarcode className="h-4 w-4 text-primary-700" aria-hidden="true" />
                </Button>
              </div>
              <Select
                aria-label="Filter kategori master"
                value={selectedCategory}
                onChange={(e) => {
                  setSelectedCategory(e.target.value);
                  setVisibleCount(resolvedPageStep);
                }}
                options={categoryFilterOptions}
              />
            </div>

            {!loadError && !loading && masterProducts.length > 0 && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-text-2">
                  {remainingCount > 0 ? (
                    <>
                      <Num value={visibleMasters.length} /> dari{' '}
                      <Num value={filteredMasters.length} /> produk
                    </>
                  ) : (
                    <>
                      <Num value={filteredMasters.length} /> produk
                    </>
                  )}
                </span>

                <button
                  type="button"
                  aria-pressed={onlyUnadopted}
                  onClick={() => {
                    setOnlyUnadopted((prev) => !prev);
                    setVisibleCount(resolvedPageStep);
                  }}
                  className={`inline-flex min-h-11 md:min-h-9 shrink-0 items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors outline-none focus-visible:ring-2 focus-visible:ring-primary-600 cursor-pointer ${
                    onlyUnadopted
                      ? 'border-primary-700 bg-primary-700 text-white'
                      : 'border-border bg-surface text-text-2 hover:bg-surface-3 hover:text-text'
                  }`}
                >
                  <span>Belum Dipakai</span>
                  <Num
                    value={unadoptedCount}
                    className={onlyUnadopted ? 'text-white' : 'text-text'}
                  />
                </button>
              </div>
            )}

            {loadError ? (
              <EmptyState message={loadError} />
            ) : loading ? (
              <div className="space-y-2.5" aria-busy="true">
                <Skeleton className="h-20 w-full rounded-xl" />
                <Skeleton className="h-20 w-full rounded-xl" />
                <Skeleton className="h-20 w-full rounded-xl" />
              </div>
            ) : filteredMasters.length === 0 ? (
              <EmptyState
                message="Master Produk tidak ditemukan."
                actionLabel={
                  searchQuery || selectedCategory || onlyUnadopted
                    ? 'Reset Filter'
                    : undefined
                }
                onAction={
                  searchQuery || selectedCategory || onlyUnadopted
                    ? handleResetFilters
                    : undefined
                }
              />
            ) : (
              <>
                <div className="divide-y divide-border rounded-xl border border-border bg-surface">
                  {visibleMasters.map((item) => {
                    const alreadyAdopted = adoptedMasterIds.has(item.id);

                    return (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-3 p-3"
                      >
                        <div className="flex min-w-0 flex-1 items-start gap-2.5">
                          <ProductImage
                            src={item.image_url}
                            alt={item.name}
                            width="48"
                            height="48"
                            loading="lazy"
                            decoding="async"
                            className="h-12 w-12 shrink-0 rounded-lg border border-border bg-surface object-contain"
                            fallbackClassName="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border border-border bg-surface-3 text-text-3"
                            iconClassName="h-5 w-5"
                          />

                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="truncate text-sm font-semibold text-text">
                                {item.name}
                              </span>
                              {alreadyAdopted && (
                                <Badge variant="ok">Sudah Dipakai</Badge>
                              )}
                            </div>
                            <div className="mt-0.5 truncate text-xs text-text-2">
                              {item.category_name || 'Tanpa Kategori'}
                              {item.barcode ? ` · ${item.barcode}` : ''}
                            </div>
                            <div className="mt-1 flex flex-wrap items-baseline gap-2 text-xs">
                              <Money
                                value={item.price}
                                className="font-bold text-primary-700"
                              />
                              <span className="text-text-2">/ {item.unit}</span>
                              {item.pack_unit && Number(item.pack_qty) >= 2 && (
                                <span className="text-text-3">
                                  · <Money value={item.price * item.pack_qty} />/{item.pack_unit} (×
                                  <Num value={item.pack_qty} />)
                                </span>
                              )}
                              <span className="text-text-3">
                                HPP <Money value={item.cost_price ?? 0} />
                              </span>
                            </div>
                          </div>
                        </div>

                        <Button
                          type="button"
                          variant={alreadyAdopted ? 'secondary' : 'primary'}
                          size="sm"
                          disabled={alreadyAdopted}
                          onClick={() => handleSelectMaster(item)}
                          className="min-h-11 shrink-0"
                        >
                          {alreadyAdopted ? 'Sudah Ada' : 'Pilih'}
                        </Button>
                      </div>
                    );
                  })}
                </div>

                {remainingCount > 0 && (
                  <div className="pt-1 text-center">
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => setVisibleCount((c) => c + resolvedPageStep)}
                      className="min-h-11 w-full sm:w-auto"
                    >
                      Tampilkan lebih banyak (<Num value={remainingCount} /> lagi)
                    </Button>
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </Sheet>

      <BarcodeScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onScan={(scannedCode) => {
          setSearchQuery(scannedCode);
          setVisibleCount(resolvedPageStep);
        }}
        mode="raw"
        title="Pindai Barcode Master Produk"
      />
    </>
  );
}

export default MasterProductPickerSheet;
