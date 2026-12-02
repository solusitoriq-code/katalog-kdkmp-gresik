import { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  ArrowUpDown,
  LayoutGrid,
  Search,
  ShoppingCart,
  X,
} from 'lucide-react';
import { Num, Select, Sheet } from '../../components/ui';
import { SORT_OPTIONS, normalize } from '../../lib/search';
import { useOptionalCart } from '../cart/CartContext';
import {
  buildCategoryFilterItems,
  isCategoryItemSelected,
} from './productUtils';

const MOBILE_CATEGORY_SHEET_THRESHOLD = 4;
const SIDEBAR_CATEGORY_SEARCH_THRESHOLD = 10;
const SHEET_CATEGORY_SEARCH_THRESHOLD = 8;

export function CategorySidebar({
  categories = [],
  countsByCategory = {},
  totalCount = 0,
  selectedCategory = '',
  onSelectCategory,
}) {
  const [catQuery, setCatQuery] = useState('');
  const catSearchId = useId();

  const items = useMemo(
    () => buildCategoryFilterItems(categories, countsByCategory, totalCount),
    [categories, countsByCategory, totalCount]
  );

  const showCategorySearch = categories.length > SIDEBAR_CATEGORY_SEARCH_THRESHOLD;

  const visibleItems = useMemo(() => {
    const q = normalize(catQuery);
    if (!q || !showCategorySearch) return items;
    return items.filter(
      (item) => !item.key || normalize(item.label).includes(q)
    );
  }, [items, catQuery, showCategorySearch]);

  return (
    <aside
      aria-label="Filter kategori produk"
      className="hidden lg:block lg:w-48 lg:shrink-0 xl:w-56"
    >
      <div className="flex flex-col rounded-xl border border-border bg-surface p-2 lg:sticky lg:top-20 lg:max-h-[calc(100dvh-6rem)]">
        {showCategorySearch && (
          <div className="relative mb-2 shrink-0 border-b border-border pb-2">
            <label htmlFor={catSearchId} className="sr-only">
              Cari kategori
            </label>
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-2.5 top-3 h-3.5 w-3.5 text-text-3"
            />
            <input
              id={catSearchId}
              type="search"
              value={catQuery}
              onChange={(e) => setCatQuery(e.target.value)}
              placeholder="Cari kategori..."
              aria-label="Cari kategori"
              className="min-h-9 w-full rounded-lg border border-border bg-surface py-1.5 pl-8 pr-8 text-xs text-text placeholder:text-text-3 outline-none transition focus:border-primary-700 focus:ring-1 focus:ring-primary-700"
            />
            {catQuery && (
              <button
                type="button"
                onClick={() => setCatQuery('')}
                aria-label="Hapus pencarian kategori"
                className="absolute right-0 top-0 inline-flex h-9 w-8 items-center justify-center rounded-r-lg text-text-3 hover:text-text outline-none cursor-pointer"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        )}

        <div className="flex flex-col items-stretch gap-1 overflow-y-auto">
          {visibleItems.length === 1 && catQuery.trim() ? (
            <p className="px-3 py-2 text-xs text-text-3">
              Kategori tidak ditemukan.
            </p>
          ) : null}

          {visibleItems.map((item) => {
            const isSelected = isCategoryItemSelected(selectedCategory, item);

            return (
              <button
                key={item.key || '__all__'}
                type="button"
                aria-pressed={isSelected}
                onClick={() => onSelectCategory?.(item.key)}
                className={`inline-flex min-h-10 shrink-0 items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-primary-600 cursor-pointer ${
                  isSelected
                    ? 'bg-primary-700 text-white'
                    : 'bg-surface text-text hover:bg-surface-3'
                }`}
              >
                <span className="truncate">{item.label}</span>
                <Num
                  value={item.count}
                  className={`inline-flex shrink-0 items-center rounded-md px-2 py-0.5 text-xs font-semibold ${
                    isSelected
                      ? 'bg-primary-800 text-white'
                      : 'bg-surface-3 text-text-2'
                  }`}
                />
              </button>
            );
          })}
        </div>
      </div>
    </aside>
  );
}

export function CatalogToolbar({
  searchValue = '',
  onSearchChange,
  onSearchClear,
  categories = [],
  countsByCategory = {},
  totalCount = 0,
  selectedCategory = '',
  onSelectCategory,
  sortBy = 'ready',
  onSortChange,
  onOpenCart,
}) {
  const searchInputId = useId();
  const sortSelectId = useId();
  const sheetSearchId = useId();
  const cart = useOptionalCart();
  const totalItems = Number(cart?.totalItems ?? 0);

  const [categorySheetOpen, setCategorySheetOpen] = useState(false);
  const [sheetCategoryQuery, setSheetCategoryQuery] = useState('');
  const chipRefs = useRef(new Map());

  const chipItems = useMemo(
    () => buildCategoryFilterItems(categories, countsByCategory, totalCount),
    [categories, countsByCategory, totalCount]
  );

  const activeChipKey = useMemo(() => {
    const matched = chipItems.find((item) =>
      isCategoryItemSelected(selectedCategory, item)
    );
    return matched ? matched.key || '__all__' : '__all__';
  }, [chipItems, selectedCategory]);

  useEffect(() => {
    const activeNode = chipRefs.current.get(activeChipKey);
    if (activeNode && typeof activeNode.scrollIntoView === 'function') {
      activeNode.scrollIntoView({
        behavior: 'smooth',
        inline: 'center',
        block: 'nearest',
      });
    }
  }, [activeChipKey]);

  const showCategorySheetTrigger =
    categories.length >= MOBILE_CATEGORY_SHEET_THRESHOLD;
  const showSheetCategorySearch =
    categories.length > SHEET_CATEGORY_SEARCH_THRESHOLD;

  const sheetItems = useMemo(() => {
    const q = normalize(sheetCategoryQuery);
    if (!q || !showSheetCategorySearch) return chipItems;
    return chipItems.filter(
      (item) => !item.key || normalize(item.label).includes(q)
    );
  }, [chipItems, sheetCategoryQuery, showSheetCategorySearch]);

  const isSortActive = Boolean(sortBy && sortBy !== 'ready');

  return (
    <>
      <div className="sticky top-0 z-30 -mx-4 border-b border-border bg-surface px-4 py-2.5 md:top-16 md:-mx-6 md:px-6 lg:static lg:z-auto lg:mx-0 lg:border-none lg:bg-transparent lg:p-0">
        <div className="flex items-center gap-2 md:gap-3">
          <div className="relative min-w-0 flex-1">
            <label htmlFor={searchInputId} className="sr-only">
              Cari produk
            </label>
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-text-3"
            />
            <input
              id={searchInputId}
              type="search"
              enterKeyHint="search"
              autoComplete="off"
              value={searchValue}
              onChange={(e) => onSearchChange?.(e.target.value)}
              placeholder="Cari produk..."
              aria-label="Cari produk"
              className="min-h-11 w-full rounded-lg border border-border bg-surface py-2 pl-10 pr-11 text-base text-text placeholder:text-text-3 outline-none transition focus:border-primary-700 focus:ring-1 focus:ring-primary-700 md:py-2.5 md:text-sm"
            />
            {searchValue && (
              <button
                type="button"
                onClick={() => {
                  if (onSearchClear) {
                    onSearchClear();
                  } else {
                    onSearchChange?.('');
                  }
                }}
                aria-label="Hapus pencarian produk"
                className="absolute right-0 top-0 inline-flex h-11 w-11 items-center justify-center rounded-r-lg text-text-3 hover:text-text focus-visible:ring-2 focus-visible:ring-primary-600 outline-none cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="relative h-11 w-11 shrink-0 md:h-auto md:w-52">
            <label htmlFor={sortSelectId} className="sr-only">
              Urutkan produk
            </label>
            <div
              aria-hidden="true"
              className={`pointer-events-none flex h-11 w-11 items-center justify-center rounded-lg border transition-colors md:hidden ${
                isSortActive
                  ? 'border-primary-700 bg-primary-50 text-primary-700'
                  : 'border-border bg-surface text-text'
              }`}
            >
              <ArrowUpDown className="h-4 w-4" />
            </div>
            <Select
              id={sortSelectId}
              aria-label="Urutkan produk"
              value={sortBy}
              onChange={(e) => onSortChange?.(e.target.value)}
              options={SORT_OPTIONS}
              containerClassName="h-full w-full"
              className="absolute inset-0 h-full w-full cursor-pointer opacity-0 md:static md:h-auto md:px-3.5 md:text-sm md:opacity-100"
            />
          </div>

          {onOpenCart && (
            <button
              type="button"
              onClick={onOpenCart}
              aria-label="Buka keranjang"
              className="hidden min-h-11 shrink-0 items-center gap-2 rounded-lg border border-border bg-surface px-3.5 py-2 text-sm font-semibold text-text transition-colors hover:bg-surface-3 focus-visible:ring-2 focus-visible:ring-primary-600 outline-none cursor-pointer lg:inline-flex"
            >
              <ShoppingCart
                className="h-4 w-4 shrink-0 text-primary-700"
                aria-hidden="true"
              />
              <span>Keranjang</span>
              <Num
                value={totalItems}
                className={`inline-flex min-w-5 items-center justify-center rounded-md px-1.5 py-0.5 text-xs font-bold ${
                  totalItems > 0
                    ? 'bg-primary-700 text-white'
                    : 'bg-surface-3 text-text-2'
                }`}
              />
            </button>
          )}
        </div>

        {chipItems.length > 1 && (
          <div className="mt-2 flex items-center gap-1.5 lg:hidden">
            {showCategorySheetTrigger && (
              <button
                type="button"
                onClick={() => {
                  setSheetCategoryQuery('');
                  setCategorySheetOpen(true);
                }}
                aria-label="Pilih kategori produk"
                aria-expanded={categorySheetOpen}
                className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-2 text-xs font-semibold text-text transition-colors hover:bg-surface-3 focus-visible:ring-2 focus-visible:ring-primary-600 outline-none cursor-pointer"
              >
                <LayoutGrid
                  className="h-4 w-4 shrink-0 text-primary-700"
                  aria-hidden="true"
                />
                <span>Kategori</span>
              </button>
            )}

            <div
              role="group"
              aria-label="Kategori produk"
              className="no-scrollbar flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto pb-0.5"
            >
              {chipItems.map((chip) => {
                const refKey = chip.key || '__all__';
                const isSelected = isCategoryItemSelected(selectedCategory, chip);

                return (
                  <button
                    key={refKey}
                    ref={(node) => {
                      if (node) {
                        chipRefs.current.set(refKey, node);
                      } else {
                        chipRefs.current.delete(refKey);
                      }
                    }}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => onSelectCategory?.(chip.key)}
                    className={`inline-flex min-h-11 shrink-0 items-center justify-center rounded-lg px-3.5 py-2 text-xs font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-primary-600 cursor-pointer ${
                      isSelected
                        ? 'bg-primary-700 text-white'
                        : 'border border-border bg-surface text-text hover:bg-surface-3'
                    }`}
                  >
                    {chip.chipLabel}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      <Sheet
        open={categorySheetOpen}
        onClose={() => setCategorySheetOpen(false)}
        title="Pilih Kategori"
      >
        <div className="space-y-3">
          {showSheetCategorySearch && (
            <div className="relative">
              <label htmlFor={sheetSearchId} className="sr-only">
                Cari kategori
              </label>
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-text-3"
              />
              <input
                id={sheetSearchId}
                type="search"
                enterKeyHint="search"
                autoComplete="off"
                value={sheetCategoryQuery}
                onChange={(e) => setSheetCategoryQuery(e.target.value)}
                placeholder="Cari kategori..."
                aria-label="Cari kategori"
                className="min-h-11 w-full rounded-lg border border-border bg-surface py-2 pl-10 pr-11 text-base text-text placeholder:text-text-3 outline-none transition focus:border-primary-700 focus:ring-1 focus:ring-primary-700 md:text-sm"
              />
              {sheetCategoryQuery && (
                <button
                  type="button"
                  onClick={() => setSheetCategoryQuery('')}
                  aria-label="Hapus pencarian kategori"
                  className="absolute right-0 top-0 inline-flex h-11 w-11 items-center justify-center rounded-r-lg text-text-3 hover:text-text outline-none cursor-pointer"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </div>
          )}

          {sheetItems.length === 1 && sheetCategoryQuery.trim() ? (
            <p className="py-4 text-center text-sm text-text-3">
              Kategori tidak ditemukan.
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {sheetItems.map((item) => {
                const isSelected = isCategoryItemSelected(selectedCategory, item);

                return (
                  <button
                    key={item.key || '__all__'}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => {
                      onSelectCategory?.(item.key);
                      setCategorySheetOpen(false);
                    }}
                    className={`inline-flex min-h-11 items-center justify-between gap-2 rounded-lg border px-3.5 py-2.5 text-left text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-primary-600 cursor-pointer ${
                      isSelected
                        ? 'border-primary-700 bg-primary-700 text-white'
                        : 'border-border bg-surface text-text hover:bg-surface-3'
                    }`}
                  >
                    <span className="truncate">{item.label}</span>
                    <Num
                      value={item.count}
                      className={`inline-flex shrink-0 items-center rounded-md px-2 py-0.5 text-xs font-semibold ${
                        isSelected
                          ? 'bg-primary-800 text-white'
                          : 'bg-surface-3 text-text-2'
                      }`}
                    />
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </Sheet>
    </>
  );
}

export default CatalogToolbar;

