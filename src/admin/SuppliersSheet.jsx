import { useEffect, useState } from 'react';
import { Plus, Pencil, Trash2, Phone, Check, X } from 'lucide-react';
import { Sheet } from '../components/ui/Sheet';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Badge } from '../components/ui/Badge';
import { EmptyState } from '../components/ui/EmptyState';
import { Num } from '../components/ui/Num';
import {
  getAdminSuppliers,
  createAdminSupplier,
  updateAdminSupplier,
  deleteAdminSupplier,
} from '../lib/api';
import { formatDigitsInput, parseFormattedInt } from '../lib/format';
import { isValidPhone, buildWaUrl } from '../lib/whatsapp';

const SUPPLIER_FILTERS = [
  { id: 'all', label: 'Semua' },
  { id: 'agrinas', label: 'PO Agrinas' },
  { id: 'other', label: 'Supplier Lain' },
];

function SlideSwitch({
  id,
  checked,
  onChange,
  disabled = false,
  'aria-label': ariaLabel,
}) {
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={Boolean(checked)}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-700 focus-visible:ring-offset-2 ${
        checked ? 'border-primary-700 bg-primary-700' : 'border-border bg-surface-3'
      } ${disabled ? 'cursor-not-allowed opacity-50' : ''}`}
    >
      <span
        aria-hidden="true"
        className={`pointer-events-none inline-block h-4 w-4 rounded-full bg-surface shadow-sm transition-transform ${
          checked ? 'translate-x-6' : 'translate-x-1'
        }`}
      />
    </button>
  );
}

function buildInitialForm(supplier = null) {
  return {
    name: supplier?.name || '',
    phone: supplier?.phone || '',
    address: supplier?.address || '',
    paymentTermDigits: supplier ? String(Number(supplier.payment_term_days ?? 0)) : '0',
    note: supplier?.note || '',
    is_po_agrinas: Boolean(supplier?.is_po_agrinas ?? supplier?.isPOAgrinas),
    is_active: supplier ? supplier.is_active !== false : true,
  };
}

function SuppliersSheetBody({
  onClose,
  villageId,
  initialSuppliers,
  readOnly,
  defaultStartCreating,
  onChanged,
}) {
  const [suppliers, setSuppliers] = useState(() =>
    Array.isArray(initialSuppliers) ? initialSuppliers : []
  );
  const [loading, setLoading] = useState(
    () => Boolean(villageId && !Array.isArray(initialSuppliers))
  );
  const [error, setError] = useState('');
  const [formOpen, setFormOpen] = useState(() => Boolean(defaultStartCreating && !readOnly));
  const [editingSupplier, setEditingSupplier] = useState(null);
  const [form, setForm] = useState(() => buildInitialForm(null));
  const [fieldErrors, setFieldErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [originFilter, setOriginFilter] = useState('all');
  const [togglingAgrinasId, setTogglingAgrinasId] = useState(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);

  useEffect(() => {
    if (!villageId || Array.isArray(initialSuppliers)) return undefined;
    let active = true;
    Promise.resolve()
      .then(() => {
        if (!active) return null;
        setLoading(true);
        setError('');
        return getAdminSuppliers({ villageId });
      })
      .then((rows) => {
        if (!active || rows === null) return;
        setSuppliers(Array.isArray(rows) ? rows : []);
      })
      .catch((err) => {
        if (!active) return;
        setError(err?.message || 'Gagal memuat daftar supplier.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [villageId, initialSuppliers]);

  const handleOpenCreate = () => {
    setEditingSupplier(null);
    setForm(buildInitialForm(null));
    setFieldErrors({});
    setError('');
    setFormOpen(true);
  };

  const handleOpenEdit = (sup) => {
    setEditingSupplier(sup);
    setForm(buildInitialForm(sup));
    setFieldErrors({});
    setError('');
    setFormOpen(true);
  };

  const handleCancelForm = () => {
    setFormOpen(false);
    setEditingSupplier(null);
    setFieldErrors({});
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (readOnly) return;

    const errs = {};
    const cleanName = form.name.trim();
    const cleanPhone = form.phone.trim();
    const termDays = parseFormattedInt(form.paymentTermDigits);

    if (!cleanName) {
      errs.name = 'Nama supplier wajib diisi.';
    }
    if (cleanPhone && !isValidPhone(cleanPhone)) {
      errs.phone = 'Format nomor tidak valid (contoh: 08123456789).';
    }
    if (termDays < 0) {
      errs.paymentTermDigits = 'Tempo tidak boleh negatif.';
    }

    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      return;
    }

    setSaving(true);
    setError('');
    try {
      let saved;
      const payload = {
        name: cleanName,
        phone: cleanPhone || null,
        address: form.address.trim() || null,
        payment_term_days: termDays,
        note: form.note.trim() || null,
        is_po_agrinas: Boolean(form.is_po_agrinas),
        is_active: form.is_active,
      };

      if (editingSupplier) {
        saved = await updateAdminSupplier(editingSupplier.id, payload, { villageId });
        const nextList = suppliers
          .map((s) => (s.id === saved.id ? saved : s))
          .sort((a, b) => a.name.localeCompare(b.name, 'id'));
        setSuppliers(nextList);
        onChanged?.({ supplier: saved, suppliers: nextList, action: 'update' });
      } else {
        saved = await createAdminSupplier(villageId, payload);
        const nextList = [saved, ...suppliers].sort((a, b) => a.name.localeCompare(b.name, 'id'));
        setSuppliers(nextList);
        onChanged?.({ supplier: saved, suppliers: nextList, action: 'create' });
      }

      setFormOpen(false);
      setEditingSupplier(null);
      if (defaultStartCreating && onClose) {
        onClose();
      }
    } catch (err) {
      setError(err?.message || 'Gagal menyimpan supplier.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async (supId) => {
    if (readOnly) return;
    setDeletingId(supId);
    setError('');
    try {
      await deleteAdminSupplier(supId, { villageId });
      const nextList = suppliers.filter((s) => s.id !== supId);
      setSuppliers(nextList);
      setConfirmDeleteId(null);
      onChanged?.({ supplier: null, suppliers: nextList, action: 'delete' });
    } catch (err) {
      setError(err?.message || 'Gagal menghapus supplier.');
    } finally {
      setDeletingId(null);
    }
  };

  const handleTogglePoAgrinas = async (sup, nextValue) => {
    if (readOnly || togglingAgrinasId === sup.id) return;
    setTogglingAgrinasId(sup.id);
    setError('');
    try {
      const saved = await updateAdminSupplier(
        sup.id,
        { is_po_agrinas: nextValue },
        { villageId }
      );
      const nextList = suppliers
        .map((s) => (s.id === saved.id ? saved : s))
        .sort((a, b) => a.name.localeCompare(b.name, 'id'));
      setSuppliers(nextList);
      onChanged?.({ supplier: saved, suppliers: nextList, action: 'update' });
    } catch (err) {
      setError(err?.message || 'Gagal memperbarui status PO Agrinas.');
    } finally {
      setTogglingAgrinasId(null);
    }
  };

  const filteredSuppliers = suppliers.filter((sup) => {
    const isAgrinas = Boolean(sup.is_po_agrinas);
    if (originFilter === 'agrinas') return isAgrinas;
    if (originFilter === 'other') return !isAgrinas;
    return true;
  });

  return (
    <div className="space-y-4">
      {!formOpen && suppliers.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter asal supplier">
            {SUPPLIER_FILTERS.map((f) => {
              const active = originFilter === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setOriginFilter(f.id)}
                  className={`min-h-11 rounded-lg border px-3 text-xs font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'border-primary-700 bg-primary-700 text-white'
                      : 'border-border bg-surface text-text-2 hover:bg-surface-3 hover:text-text'
                  }`}
                >
                  {f.label}
                </button>
              );
            })}
          </div>
          {!readOnly && (
            <Button type="button" variant="primary" size="sm" onClick={handleOpenCreate}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Tambah Supplier
            </Button>
          )}
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-primary-600 bg-primary-50 px-3 py-2 text-xs font-medium text-primary-800">
          {error}
        </div>
      )}

      {formOpen && !readOnly && (
        <form
          onSubmit={handleSubmit}
          className="space-y-3 rounded-xl border border-border bg-surface p-3.5"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-bold text-text">
              {editingSupplier ? 'Ubah Supplier' : 'Supplier Baru'}
            </span>
            <button
              type="button"
              onClick={handleCancelForm}
              className="min-h-11 min-w-11 inline-flex items-center justify-center rounded-lg text-text-3 hover:bg-surface-3 hover:text-text cursor-pointer"
              aria-label="Batal"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <Input
            label="Nama Supplier *"
            value={form.name}
            onChange={(e) => {
              setForm((prev) => ({ ...prev, name: e.target.value }));
              setFieldErrors((prev) => ({ ...prev, name: '' }));
            }}
            error={fieldErrors.name}
            placeholder="Contoh: UD Berkah Pangan"
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="No. WhatsApp"
              type="tel"
              inputMode="tel"
              value={form.phone}
              onChange={(e) => {
                setForm((prev) => ({ ...prev, phone: e.target.value }));
                setFieldErrors((prev) => ({ ...prev, phone: '' }));
              }}
              error={fieldErrors.phone}
              placeholder="081234567890"
            />
            <Input
              label="Tempo (hari)"
              inputMode="numeric"
              className="text-right tabular-nums"
              value={formatDigitsInput(form.paymentTermDigits)}
              onChange={(e) => {
                setForm((prev) => ({
                  ...prev,
                  paymentTermDigits: e.target.value.replace(/\D/g, ''),
                }));
                setFieldErrors((prev) => ({ ...prev, paymentTermDigits: '' }));
              }}
              error={fieldErrors.paymentTermDigits}
              placeholder="0"
            />
          </div>

          <Input
            label="Alamat"
            value={form.address}
            onChange={(e) => setForm((prev) => ({ ...prev, address: e.target.value }))}
            placeholder="Alamat supplier"
          />

          <Input
            label="Catatan"
            value={form.note}
            onChange={(e) => setForm((prev) => ({ ...prev, note: e.target.value }))}
            placeholder="Catatan tambahan"
          />

          <label
            htmlFor="supplier-po-agrinas-switch"
            className="flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text"
          >
            <span className="font-medium">PO Agrinas</span>
            <SlideSwitch
              id="supplier-po-agrinas-switch"
              checked={form.is_po_agrinas}
              onChange={(nextVal) => setForm((prev) => ({ ...prev, is_po_agrinas: nextVal }))}
              aria-label="PO Agrinas"
            />
          </label>

          {editingSupplier && (
            <label
              htmlFor="supplier-active-switch"
              className="flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text"
            >
              <span className="font-medium">Supplier aktif</span>
              <SlideSwitch
                id="supplier-active-switch"
                checked={form.is_active}
                onChange={(nextVal) => setForm((prev) => ({ ...prev, is_active: nextVal }))}
                aria-label="Supplier aktif"
              />
            </label>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="secondary" size="sm" onClick={handleCancelForm}>
              Batal
            </Button>
            <Button type="submit" variant="primary" size="sm" disabled={saving}>
              <Check className="h-4 w-4" aria-hidden="true" />
              {saving ? 'Menyimpan...' : 'Simpan'}
            </Button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="py-8 text-center text-sm text-text-3">Memuat daftar supplier...</div>
      ) : suppliers.length === 0 ? (
        <EmptyState
          message="Belum ada supplier terdaftar."
          actionLabel={!readOnly ? 'Tambah Supplier' : undefined}
          onAction={!readOnly ? handleOpenCreate : undefined}
        />
      ) : filteredSuppliers.length === 0 ? (
        <EmptyState message="Tidak ada supplier di kategori ini." />
      ) : (
        <div className="space-y-2.5">
          {filteredSuppliers.map((sup) => (
            <div
              key={sup.id}
              className="rounded-xl border border-border bg-surface p-3 space-y-2"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-sm font-semibold text-text truncate">{sup.name}</span>
                    <Badge variant={sup.is_po_agrinas ? 'primary' : 'mute'}>
                      {sup.is_po_agrinas ? 'PO Agrinas' : 'Supplier Lain'}
                    </Badge>
                    <Badge variant={sup.is_active !== false ? 'ok' : 'mute'}>
                      {sup.is_active !== false ? 'Aktif' : 'Nonaktif'}
                    </Badge>
                    <Badge variant="mute">
                      {Number(sup.payment_term_days || 0) > 0 ? (
                        <Num value={sup.payment_term_days} prefix="Tempo " suffix=" hr" />
                      ) : (
                        'Tunai'
                      )}
                    </Badge>
                  </div>
                  {sup.phone && (
                    <div className="flex items-center gap-1.5 text-xs text-text-2 tabular-nums">
                      <Phone className="h-3.5 w-3.5 text-text-3" aria-hidden="true" />
                      <a
                        href={buildWaUrl(sup.phone)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="hover:text-primary-700 hover:underline"
                      >
                        {sup.phone}
                      </a>
                    </div>
                  )}
                  {sup.address && <p className="text-xs text-text-3">{sup.address}</p>}
                </div>

                {!readOnly && (
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleOpenEdit(sup)}
                      className="min-h-11 min-w-11 inline-flex items-center justify-center rounded-lg text-text-2 hover:bg-surface-3 hover:text-text cursor-pointer"
                      aria-label={`Ubah ${sup.name}`}
                    >
                      <Pencil className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setConfirmDeleteId(confirmDeleteId === sup.id ? null : sup.id)
                      }
                      className="min-h-11 min-w-11 inline-flex items-center justify-center rounded-lg text-text-2 hover:bg-primary-50 hover:text-primary-700 cursor-pointer"
                      aria-label={`Hapus ${sup.name}`}
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                )}
              </div>

              {!readOnly && (
                <div className="border-t border-border pt-1">
                  <label
                    htmlFor={`supplier-agrinas-switch-${sup.id}`}
                    className="flex min-h-11 cursor-pointer items-center justify-between gap-3 text-xs font-medium text-text-2"
                  >
                    <span>PO Agrinas</span>
                    <SlideSwitch
                      id={`supplier-agrinas-switch-${sup.id}`}
                      checked={Boolean(sup.is_po_agrinas)}
                      disabled={togglingAgrinasId === sup.id}
                      onChange={(nextVal) => handleTogglePoAgrinas(sup, nextVal)}
                      aria-label={`PO Agrinas ${sup.name}`}
                    />
                  </label>
                </div>
              )}

              {confirmDeleteId === sup.id && !readOnly && (
                <div className="flex items-center justify-between gap-2 rounded-lg bg-primary-50 px-3 py-2 text-xs">
                  <span className="font-medium text-primary-800">Hapus supplier ini?</span>
                  <div className="flex items-center gap-1.5">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => setConfirmDeleteId(null)}
                    >
                      Batal
                    </Button>
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      disabled={deletingId === sup.id}
                      onClick={() => handleConfirmDelete(sup.id)}
                    >
                      {deletingId === sup.id ? 'Menghapus...' : 'Ya, Hapus'}
                    </Button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function SuppliersSheet({
  open = false,
  onClose,
  villageId,
  initialSuppliers = null,
  readOnly = false,
  defaultStartCreating = false,
  onChanged,
}) {
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Data Supplier"
      mobileFull
      footer={
        <div className="flex justify-end">
          <Button type="button" variant="secondary" onClick={onClose}>
            Tutup
          </Button>
        </div>
      }
    >
      {open && (
        <SuppliersSheetBody
          key={`${villageId || 'none'}:${defaultStartCreating ? 'new' : 'list'}`}
          onClose={onClose}
          villageId={villageId}
          initialSuppliers={initialSuppliers}
          readOnly={readOnly}
          defaultStartCreating={defaultStartCreating}
          onChanged={onChanged}
        />
      )}
    </Sheet>
  );
}

export default SuppliersSheet;
