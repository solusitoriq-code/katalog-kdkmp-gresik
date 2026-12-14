import { useState, useEffect, useCallback, useId } from 'react';
import { Link } from 'react-router';
import {
  Search,
  Plus,
  Pencil,
  Trash2,
  ReceiptText,
} from 'lucide-react';
import {
  Button,
  Badge,
  Input,
  Select,
  Sheet,
  Skeleton,
  EmptyState,
  Num,
  DateText,
  Pagination,
} from '../components/ui';
import {
  getAdminCustomers,
  createAdminCustomer,
  updateAdminCustomer,
  deleteAdminCustomer,
} from '../lib/api';
import { isValidKk, isValidNik, sanitizeDigitId } from '../lib/purchaseLimit';
import { useAuth } from './AuthContext';

const PAGE_SIZE = 20;

const KK_FILTER_TABS = [
  { value: 'all', label: 'Semua' },
  { value: 'with_kk', label: 'KK Tersimpan' },
  { value: 'without_kk', label: 'Belum Ada KK' },
];

export function CustomerFormSheet({
  open,
  onClose,
  initialCustomer = null,
  villageId,
  isDemo = false,
  actorUserId,
  onSaved,
}) {
  const isEdit = Boolean(initialCustomer?.id);
  const formId = useId();
  const addressId = useId();

  const [nik, setNik] = useState(() => sanitizeDigitId(initialCustomer?.nik, 16));
  const [kkNumber, setKkNumber] = useState(() =>
    sanitizeDigitId(initialCustomer?.kk_number, 16)
  );
  const [fullName, setFullName] = useState(() => initialCustomer?.full_name ?? '');
  const [phone, setPhone] = useState(() => initialCustomer?.phone ?? '');
  const [address, setAddress] = useState(() => initialCustomer?.address ?? '');
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');

    const cleanNik = sanitizeDigitId(nik, 16);
    const cleanKk = sanitizeDigitId(kkNumber, 16);
    const cleanName = fullName.trim();
    const nextErrors = {};

    if (!isValidNik(cleanNik)) {
      nextErrors.nik = 'NIK wajib 16 digit angka.';
    }
    if (cleanKk && !isValidKk(cleanKk)) {
      nextErrors.kk_number = 'No. KK harus 16 digit angka.';
    }
    if (!cleanName) {
      nextErrors.full_name = 'Nama pelanggan wajib diisi.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    setIsSubmitting(true);

    try {
      const saved = isEdit
        ? await updateAdminCustomer(
            initialCustomer.id,
            {
              nik: cleanNik,
              kk_number: cleanKk || null,
              full_name: cleanName,
              phone: phone.trim() || null,
              address: address.trim() || null,
            },
            { villageId, isDemo, actorUserId }
          )
        : await createAdminCustomer(
            {
              villageId,
              nik: cleanNik,
              kk_number: cleanKk || null,
              full_name: cleanName,
              phone: phone.trim() || null,
              address: address.trim() || null,
            },
            { villageId, isDemo, actorUserId }
          );

      onSaved?.(saved);
      onClose?.();
    } catch (err) {
      setFormError(err?.message || 'Gagal menyimpan data pelanggan.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={isEdit ? 'Ubah Data Pelanggan' : 'Tambah Pelanggan'}
      dialogOnLg
      mobileFull
      footer={
        <div className="flex items-center justify-end gap-2">
          <Button
            type="button"
            variant="secondary"
            onClick={onClose}
            disabled={isSubmitting}
          >
            Batal
          </Button>
          <Button
            type="submit"
            form={formId}
            variant="primary"
            disabled={isSubmitting}
          >
            {isSubmitting ? 'Menyimpan...' : isEdit ? 'Simpan Perubahan' : 'Simpan Pelanggan'}
          </Button>
        </div>
      }
    >
      <form id={formId} onSubmit={handleSubmit} noValidate className="space-y-4">
        {formError && (
          <div
            role="alert"
            className="rounded-lg border border-primary-700/30 bg-primary-50 px-3 py-2.5 text-xs font-medium text-primary-700"
          >
            {formError}
          </div>
        )}

        <Input
          label="NIK KTP (16 digit) *"
          type="text"
          inputMode="numeric"
          maxLength={16}
          value={nik}
          onChange={(e) => {
            setNik(sanitizeDigitId(e.target.value, 16));
            if (errors.nik) setErrors((prev) => ({ ...prev, nik: '' }));
          }}
          placeholder="16 digit angka NIK"
          error={errors.nik}
          className="font-mono tabular-nums"
          required
        />

        <Input
          label="Nomor KK (16 digit)"
          type="text"
          inputMode="numeric"
          maxLength={16}
          value={kkNumber}
          onChange={(e) => {
            setKkNumber(sanitizeDigitId(e.target.value, 16));
            if (errors.kk_number) setErrors((prev) => ({ ...prev, kk_number: '' }));
          }}
          placeholder="Opsional, 16 digit angka No. KK"
          error={errors.kk_number}
          className="font-mono tabular-nums"
        />

        <Input
          label="Nama Lengkap *"
          type="text"
          value={fullName}
          onChange={(e) => {
            setFullName(e.target.value);
            if (errors.full_name) setErrors((prev) => ({ ...prev, full_name: '' }));
          }}
          placeholder="Contoh: Ibu Siti Aminah"
          error={errors.full_name}
          required
        />

        <Input
          label="No. WhatsApp"
          type="tel"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          placeholder="Contoh: 08123456789"
          className="tabular-nums"
        />

        <div>
          <label
            htmlFor={addressId}
            className="mb-1.5 block text-sm font-medium text-text"
          >
            Alamat
          </label>
          <textarea
            id={addressId}
            rows={2}
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="RT / RW / Dusun"
            className="w-full rounded-lg border border-border bg-surface px-3.5 py-2.5 text-sm text-text placeholder:text-text-3 outline-none transition focus:border-primary-700 focus:ring-1 focus:ring-primary-700"
          />
        </div>
      </form>
    </Sheet>
  );
}

export function AdminCustomersPage({
  initialCustomers = null,
  initialPage = 1,
  initialKkFilter = 'all',
  initialSearch = '',
}) {
  let auth = null;
  try {
    // eslint-disable-next-line react-hooks/rules-of-hooks
    auth = useAuth();
  } catch {
    // fallback when rendered outside AuthProvider
  }

  const role = auth?.role || 'village_admin';
  const isSuperAdmin = role === 'super_admin';
  const activeVillageId =
    auth?.activeVillageId || auth?.admin?.village_id || auth?.activeVillage?.id;
  const villageId = isSuperAdmin ? null : activeVillageId;
  const session = auth?.session;
  const isDemo = Boolean(session?.is_demo);

  const [customers, setCustomers] = useState(() => initialCustomers ?? []);
  const [loading, setLoading] = useState(() => initialCustomers === null);
  const [kkFilter, setKkFilter] = useState(initialKkFilter);
  const [searchQuery, setSearchQuery] = useState(initialSearch);
  const [selectedVillageId, setSelectedVillageId] = useState('');
  const [page, setPage] = useState(initialPage);
  const [totalCustomers, setTotalCustomers] = useState(
    () => initialCustomers?.length ?? 0
  );
  const [reloadSeq, setReloadSeq] = useState(0);

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [toastMessage, setToastMessage] = useState('');

  const showToast = useCallback((msg) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage('');
    }, 3000);
  }, []);

  useEffect(() => {
    if (initialCustomers !== null && reloadSeq === 0) return undefined;
    let active = true;

    Promise.resolve()
      .then(() => {
        if (!active) return null;
        setLoading(true);
        const targetVillage = isSuperAdmin
          ? selectedVillageId || null
          : villageId;
        return getAdminCustomers(
          {
            villageId: targetVillage,
            search: searchQuery,
            kkStatus: kkFilter,
            page,
            pageSize: PAGE_SIZE,
            isSuperAdmin,
          },
          { isDemo, actorUserId: auth?.user?.id }
        );
      })
      .then((res) => {
        if (!active || !res) return;
        setCustomers(res.customers || []);
        setTotalCustomers(res.total || 0);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        showToast(err?.message || 'Gagal memuat daftar pelanggan.');
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [
    initialCustomers,
    reloadSeq,
    isSuperAdmin,
    selectedVillageId,
    villageId,
    searchQuery,
    kkFilter,
    page,
    isDemo,
    auth?.user?.id,
    showToast,
  ]);

  const totalPages = Math.max(1, Math.ceil(totalCustomers / PAGE_SIZE));

  const handleSavedCustomer = (saved) => {
    if (!saved) {
      setReloadSeq((n) => n + 1);
      return;
    }
    if (editingCustomer) {
      setCustomers((prev) => prev.map((c) => (c.id === saved.id ? saved : c)));
      showToast('Data pelanggan diperbarui.');
    } else {
      setCustomers((prev) => [saved, ...prev]);
      setTotalCustomers((prev) => prev + 1);
      showToast('Pelanggan ditambahkan.');
    }
  };

  const handleConfirmDelete = async (customerId) => {
    if (isSuperAdmin) return;
    setIsDeleting(true);
    try {
      await deleteAdminCustomer(customerId, {
        isDemo,
        villageId,
        actorUserId: auth?.user?.id,
      });
      setCustomers((prev) => prev.filter((c) => c.id !== customerId));
      setTotalCustomers((prev) => Math.max(0, prev - 1));
      setConfirmDeleteId(null);
      showToast('Data pelanggan dihapus.');
    } catch (err) {
      showToast(err?.message || 'Gagal menghapus data pelanggan.');
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="space-y-5" aria-label="Halaman Daftar Pelanggan">
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-4 right-4 z-50 rounded-lg bg-text px-4 py-2 text-xs font-semibold text-white shadow-lg md:text-sm"
        >
          {toastMessage}
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <h1 className="text-xl font-bold text-text md:text-2xl">
            Pelanggan (KTP & KK)
          </h1>
          <span className="text-xs text-text-3 tabular-nums">
            Total: <Num value={totalCustomers} /> warga
          </span>
        </div>
        {!isSuperAdmin && (
          <Button
            type="button"
            variant="primary"
            size="sm"
            onClick={() => {
              setEditingCustomer(null);
              setIsFormOpen(true);
            }}
            className="min-h-11 sm:min-h-9 flex items-center justify-center gap-1.5 shrink-0"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Tambah Pelanggan</span>
          </Button>
        )}
      </div>

      {/* Filter Status KK Tabs */}
      <div
        className="flex overflow-x-auto pb-1 gap-1 border-b border-border"
        aria-label="Filter status KK pelanggan"
      >
        {KK_FILTER_TABS.map((tab) => {
          const isActive = kkFilter === tab.value;
          return (
            <button
              key={tab.value}
              type="button"
              onClick={() => {
                setKkFilter(tab.value);
                setPage(1);
              }}
              className={`min-h-11 md:min-h-9 shrink-0 rounded-t-lg px-3.5 text-xs font-semibold transition-colors md:text-sm cursor-pointer ${
                isActive
                  ? 'border-b-2 border-primary-700 text-primary-700 bg-primary-50/50'
                  : 'text-text-2 hover:text-text hover:bg-surface-3/50'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Search & KDKMP Filter Toolbar */}
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
        <div className="relative min-w-0 flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-3"
            aria-hidden="true"
          />
          <Input
            type="search"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setPage(1);
            }}
            placeholder="Cari nama, NIK, atau No. KK..."
            className="pl-9 min-h-11 text-xs md:text-sm"
            aria-label="Cari pelanggan"
          />
        </div>
        {isSuperAdmin && (
          <div className="w-full sm:w-56 shrink-0">
            <Select
              value={selectedVillageId}
              onChange={(e) => {
                setSelectedVillageId(e.target.value);
                setPage(1);
              }}
              className="min-h-11 text-xs md:text-sm"
              aria-label="Filter koperasi"
            >
              <option value="">Semua Koperasi</option>
              {(auth?.villages || []).map((v) => (
                <option key={v.id} value={v.id}>
                  {v.business_name || v.name}
                </option>
              ))}
            </Select>
          </div>
        )}
      </div>

      {/* List / Table */}
      {loading ? (
        <div className="space-y-3">
          <Skeleton className="h-16 w-full rounded-xl" />
          <Skeleton className="h-16 w-full rounded-xl" />
          <Skeleton className="h-16 w-full rounded-xl" />
        </div>
      ) : customers.length === 0 ? (
        <EmptyState
          message={
            searchQuery || kkFilter !== 'all' || selectedVillageId
              ? 'Tidak ada data pelanggan yang cocok dengan filter.'
              : 'Belum ada data pelanggan.'
          }
          action={
            !isSuperAdmin && !searchQuery && kkFilter === 'all' ? (
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={() => {
                  setEditingCustomer(null);
                  setIsFormOpen(true);
                }}
              >
                Tambah Pelanggan
              </Button>
            ) : null
          }
        />
      ) : (
        <>
          {/* Mobile & Tablet (< lg): Cards */}
          <div className="space-y-3 lg:hidden">
            {customers.map((c) => {
              const hasKk = Boolean(c.kk_number);
              const isConfirming = confirmDeleteId === c.id;
              return (
                <div
                  key={c.id}
                  className="rounded-xl border border-border bg-surface p-4 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h2 className="truncate text-sm font-semibold text-text">
                        {c.full_name}
                      </h2>
                      {isSuperAdmin && c.village_name && (
                        <p className="truncate text-xs font-medium text-primary-700">
                          {c.village_name}
                        </p>
                      )}
                    </div>
                    <Badge variant={hasKk ? 'ok' : 'warn'}>
                      {hasKk ? 'KK Tersimpan' : 'Belum Ada KK'}
                    </Badge>
                  </div>

                  <div className="space-y-1 rounded-lg bg-surface-3/40 p-2.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-text-3">NIK</span>
                      <span className="font-mono font-semibold text-text tabular-nums">
                        {c.nik}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-text-3">No. KK</span>
                      <span className="font-mono font-semibold text-text tabular-nums">
                        {c.kk_number || '—'}
                      </span>
                    </div>
                    {c.phone && (
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-text-3">No. WA</span>
                        <span className="text-text tabular-nums">{c.phone}</span>
                      </div>
                    )}
                    {c.address && (
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-text-3 shrink-0">Alamat</span>
                        <span className="text-right text-text">{c.address}</span>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <Link
                      to={`/admin/transaksi?search=${encodeURIComponent(c.nik)}`}
                      className="min-h-11 flex-1"
                    >
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        className="min-h-11 w-full flex items-center justify-center gap-1.5"
                      >
                        <ReceiptText className="h-4 w-4" aria-hidden="true" />
                        <span>Transaksi</span>
                      </Button>
                    </Link>

                    {!isSuperAdmin && (
                      <>
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => {
                            setEditingCustomer(c);
                            setIsFormOpen(true);
                          }}
                          className="min-h-11 flex items-center justify-center gap-1.5"
                          aria-label={`Edit ${c.full_name}`}
                        >
                          <Pencil className="h-4 w-4" aria-hidden="true" />
                          <span>Edit</span>
                        </Button>

                        {isConfirming ? (
                          <div className="flex items-center gap-1.5">
                            <Button
                              type="button"
                              variant="primary"
                              size="sm"
                              disabled={isDeleting}
                              onClick={() => handleConfirmDelete(c.id)}
                              className="min-h-11"
                            >
                              Ya, Hapus
                            </Button>
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              disabled={isDeleting}
                              onClick={() => setConfirmDeleteId(null)}
                              className="min-h-11"
                            >
                              Batal
                            </Button>
                          </div>
                        ) : (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => setConfirmDeleteId(c.id)}
                            className="min-h-11"
                            aria-label={`Hapus ${c.full_name}`}
                          >
                            <Trash2
                              className="h-4 w-4 text-primary-700"
                              aria-hidden="true"
                            />
                          </Button>
                        )}
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop (>= lg): Table */}
          <div className="hidden lg:block overflow-x-auto rounded-xl border border-border bg-surface">
            <table className="w-full border-collapse text-left text-xs md:text-sm">
              <thead>
                <tr className="border-b border-border bg-surface-3/60 text-text-3">
                  <th className="py-3 px-3 text-center font-semibold w-12">No</th>
                  <th className="py-3 px-3 font-semibold">Nama</th>
                  {isSuperAdmin && <th className="py-3 px-3 font-semibold">KDKMP</th>}
                  <th className="py-3 px-3 font-semibold">NIK</th>
                  <th className="py-3 px-3 font-semibold">No. KK</th>
                  <th className="py-3 px-3 text-center font-semibold">Status KK</th>
                  <th className="py-3 px-3 font-semibold">Diperbarui</th>
                  <th className="py-3 px-3 text-right font-semibold">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {customers.map((c, idx) => {
                  const rowNum = (page - 1) * PAGE_SIZE + idx + 1;
                  const hasKk = Boolean(c.kk_number);
                  const isConfirming = confirmDeleteId === c.id;
                  return (
                    <tr
                      key={c.id}
                      className="hover:bg-surface-3/30 transition-colors"
                    >
                      <td className="py-3 px-3 text-center font-medium text-text-3 tabular-nums">
                        <Num value={rowNum} />
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-semibold text-text">{c.full_name}</div>
                        {(c.phone || c.address) && (
                          <div className="text-[11px] text-text-3 tabular-nums">
                            {[c.phone, c.address].filter(Boolean).join(' · ')}
                          </div>
                        )}
                      </td>
                      {isSuperAdmin && (
                        <td className="py-3 px-3 text-xs font-semibold text-primary-700">
                          {c.village_name || '—'}
                        </td>
                      )}
                      <td className="py-3 px-3 font-mono text-xs font-semibold text-text tabular-nums">
                        {c.nik}
                      </td>
                      <td className="py-3 px-3 font-mono text-xs text-text tabular-nums">
                        {c.kk_number || '—'}
                      </td>
                      <td className="py-3 px-3 text-center whitespace-nowrap">
                        <Badge variant={hasKk ? 'ok' : 'warn'}>
                          {hasKk ? 'KK Tersimpan' : 'Belum Ada KK'}
                        </Badge>
                      </td>
                      <td className="py-3 px-3 text-xs text-text-3 tabular-nums whitespace-nowrap">
                        <DateText value={c.updated_at || c.created_at} mode="longDate" />
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex items-center justify-end gap-1.5">
                          <Link
                            to={`/admin/transaksi?search=${encodeURIComponent(c.nik)}`}
                          >
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              className="min-h-8 text-xs inline-flex items-center gap-1"
                              title="Lihat transaksi warga"
                            >
                              <ReceiptText className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Transaksi</span>
                            </Button>
                          </Link>
                          {!isSuperAdmin && (
                            <>
                              <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                onClick={() => {
                                  setEditingCustomer(c);
                                  setIsFormOpen(true);
                                }}
                                className="min-h-8 text-xs inline-flex items-center gap-1"
                                aria-label={`Edit ${c.full_name}`}
                              >
                                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Edit</span>
                              </Button>
                              {isConfirming ? (
                                <>
                                  <Button
                                    type="button"
                                    variant="primary"
                                    size="sm"
                                    disabled={isDeleting}
                                    onClick={() => handleConfirmDelete(c.id)}
                                    className="min-h-8 text-xs"
                                  >
                                    Ya, Hapus
                                  </Button>
                                  <Button
                                    type="button"
                                    variant="secondary"
                                    size="sm"
                                    disabled={isDeleting}
                                    onClick={() => setConfirmDeleteId(null)}
                                    className="min-h-8 text-xs"
                                  >
                                    Batal
                                  </Button>
                                </>
                              ) : (
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => setConfirmDeleteId(c.id)}
                                  className="min-h-8 text-xs"
                                  aria-label={`Hapus ${c.full_name}`}
                                >
                                  <Trash2
                                    className="h-3.5 w-3.5 text-primary-700"
                                    aria-hidden="true"
                                  />
                                </Button>
                              )}
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {totalPages > 1 && (
            <div className="pt-2">
              <Pagination
                currentPage={page}
                totalPages={totalPages}
                totalItems={totalCustomers}
                pageSize={PAGE_SIZE}
                onPageChange={(p) => setPage(p)}
              />
            </div>
          )}
        </>
      )}

      {!isSuperAdmin && (
        <CustomerFormSheet
          key={isFormOpen ? editingCustomer?.id || 'new' : 'closed'}
          open={isFormOpen}
          onClose={() => {
            setIsFormOpen(false);
            setEditingCustomer(null);
          }}
          initialCustomer={editingCustomer}
          villageId={villageId}
          isDemo={isDemo}
          actorUserId={auth?.user?.id}
          onSaved={handleSavedCustomer}
        />
      )}
    </div>
  );
}

export default AdminCustomersPage;
