import { useState } from 'react';
import { Plus } from 'lucide-react';
import { Badge, Button, Money, Num, Sheet } from '../../components/ui';
import { ProductImage } from '../../components/ProductImage';
import { resolveProductSaleUnit } from '../../lib/inventory';
import { useOptionalCart } from '../cart/CartContext';
import { QtyStepper } from '../cart/QtyStepper';
import { getProductDisplayState } from './productUtils';
import { ProductUnitToggle } from './ProductUnitToggle';

export function ProductDetailSheet({
  product,
  open,
  onClose,
  qty: propQty,
  onAdd,
  onIncrement,
  onDecrement,
}) {
  const cart = useOptionalCart();
  const [unitSelection, setUnitSelection] = useState({ productId: null, unit: '' });
  const selectedUnit =
    product && unitSelection.productId === product.id ? unitSelection.unit : '';

  const effectiveLookupUnit = product
    ? resolveProductSaleUnit(product, selectedUnit, { allowWhenLimited: false }).unit
    : '';
  const usedOtherBaseQty =
    cart && product && cart.getUsedBaseQty
      ? cart.getUsedBaseQty(product.id, effectiveLookupUnit)
      : 0;

  const rawQty =
    propQty !== undefined
      ? Number(propQty)
      : cart && product
        ? cart.getItemQty(product.id, effectiveLookupUnit)
        : 0;
  const state = getProductDisplayState(product, rawQty, {
    selectedUnit,
    usedOtherBaseQty,
  });

  const isOpen = Boolean(open && state);

  const buildOrderPayload = () =>
    state?.isPack
      ? {
          ...product,
          unit: state.unit,
          price: state.price,
          selectedUnit: state.unit,
          conversionFactor: state.conversionFactor,
          baseUnit: state.baseUnit,
        }
      : product;

  const handleAdd = () => {
    if (!state || state.soldOut || state.packUnavailableDueToStock) return;
    if (onAdd) {
      onAdd(buildOrderPayload());
      return;
    }
    cart?.addItem(product, 1, state.unit);
  };

  const handleIncrement = () => {
    if (!state || state.soldOut || state.atOrderLimit) return;
    if (onIncrement) {
      onIncrement(buildOrderPayload());
      return;
    }
    if (onAdd && !cart) {
      onAdd(buildOrderPayload());
      return;
    }
    cart?.incrementItem(product.id, state.unit);
  };

  const handleDecrement = () => {
    if (!product || !state) return;
    if (onDecrement) {
      onDecrement(buildOrderPayload());
      return;
    }
    cart?.decrementItem(product.id, state.unit);
  };

  return (
    <Sheet
      open={isOpen}
      onClose={onClose}
      title="Detail Produk"
      dialogOnLg
      footer={
        state ? (
          <div className="space-y-2">
            {!state.soldOut && state.qty > 0 && state.atOrderLimit && (
              <p className="text-center text-xs font-medium text-warn-700">
                {state.atPurchaseLimit && !state.atStockLimit
                  ? state.purchaseLimitLabel
                  : (
                    <>
                      Maks. stok tersedia (<Num value={state.maxStockLimit} />)
                    </>
                    )}
              </p>
            )}
            {!state.soldOut && state.qty > 0 ? (
              <QtyStepper
                fullWidth
                qty={state.qty}
                name={state.name}
                incrementDisabled={state.atOrderLimit}
                onDecrement={handleDecrement}
                onIncrement={handleIncrement}
              />
            ) : (
              <Button
                variant={state.soldOut || state.packUnavailableDueToStock ? 'secondary' : 'primary'}
                size="md"
                disabled={state.soldOut || state.packUnavailableDueToStock}
                onClick={handleAdd}
                className="min-h-11 w-full"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>
                  {state.soldOut
                    ? 'Stok Habis'
                    : state.packUnavailableDueToStock
                      ? `Stok kurang 1 ${state.unit}`
                      : 'Tambah ke Keranjang'}
                </span>
              </Button>
            )}
          </div>
        ) : null
      }
    >
      {state && (
        <div className="space-y-4">
          <div className="relative flex aspect-[4/3] w-full items-center justify-center overflow-hidden rounded-xl border border-border bg-white p-3">
            <ProductImage
              src={product.image_url || product.image}
              alt={state.name}
              width="600"
              height="450"
              maxWidth={800}
              loading="eager"
              className="h-full w-full object-contain"
              fallbackClassName="flex h-full w-full items-center justify-center text-text-3"
              iconClassName="h-14 w-14 stroke-[1.25]"
            />

            <Badge
              variant={state.status.variant}
              className="absolute top-2.5 right-2.5"
            >
              {state.status.label}
            </Badge>
          </div>

          <div className="space-y-2">
            {state.categoryName && (
              <div className="text-xs font-medium uppercase tracking-wide text-text-3">
                {state.categoryName}
              </div>
            )}

            <h3 className="text-lg font-bold leading-snug text-text">
              {state.name}
            </h3>

            <div className="flex flex-wrap items-baseline gap-2">
              <div className="flex items-baseline gap-1">
                <Money
                  value={state.price}
                  className="text-xl font-bold text-primary-700"
                />
                {state.unit && (
                  <span className="text-sm text-text-3">/ {state.unit}</span>
                )}
              </div>

              {state.hasDiscount && (
                <div className="flex items-center gap-1.5">
                  <Money
                    value={state.originalPrice}
                    className="text-sm text-text-3 line-through"
                  />
                  <Badge variant="primary" className="px-1.5 py-0 text-xs">
                    -<Num value={state.discountPercent} suffix="%" />
                  </Badge>
                </div>
              )}
            </div>

            {state.packOption && (
              <ProductUnitToggle
                baseUnit={state.baseUnit}
                packOption={state.packOption}
                selectedUnit={state.unit}
                onChange={(nextUnit) =>
                  setUnitSelection({ productId: product.id, unit: nextUnit })
                }
                size="md"
              />
            )}

            {state.hasTrackedStock && !state.soldOut && (
              <p className="text-xs text-text-2">
                Stok tersedia:{' '}
                <Num
                  value={state.maxStockLimit}
                  suffix={state.unit ? ` ${state.unit}` : ''}
                  className="font-semibold text-text"
                />
              </p>
            )}
            {state.purchaseLimitLabel && (
              <p className="text-xs font-medium text-warn-700">
                Batas pembelian: {state.purchaseLimitLabel}
              </p>
            )}
          </div>

          {state.description && (
            <div className="border-t border-border pt-3">
              <p className="whitespace-pre-line text-sm leading-relaxed text-text-2">
                {state.description}
              </p>
            </div>
          )}
        </div>
      )}
    </Sheet>
  );
}

export default ProductDetailSheet;
