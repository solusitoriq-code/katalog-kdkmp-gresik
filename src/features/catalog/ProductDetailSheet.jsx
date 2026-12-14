import { Plus } from 'lucide-react';
import { Badge, Button, Money, Num, Sheet } from '../../components/ui';
import { ProductImage } from '../../components/ProductImage';
import { useOptionalCart } from '../cart/CartContext';
import { QtyStepper } from '../cart/QtyStepper';
import { getProductDisplayState } from './productUtils';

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

  const rawQty =
    propQty !== undefined
      ? Number(propQty)
      : cart && product
        ? cart.getItemQty(product.id)
        : 0;
  const state = getProductDisplayState(product, rawQty);

  const isOpen = Boolean(open && state);

  const handleAdd = () => {
    if (!state || state.soldOut) return;
    if (onAdd) {
      onAdd(product);
      return;
    }
    cart?.addItem(product, 1);
  };

  const handleIncrement = () => {
    if (!state || state.soldOut || state.atOrderLimit) return;
    if (onIncrement) {
      onIncrement(product);
      return;
    }
    if (onAdd && !cart) {
      onAdd(product);
      return;
    }
    cart?.incrementItem(product);
  };

  const handleDecrement = () => {
    if (!product) return;
    if (onDecrement) {
      onDecrement(product);
      return;
    }
    cart?.decrementItem(product.id);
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
                variant={state.soldOut ? 'secondary' : 'primary'}
                size="md"
                disabled={state.soldOut}
                onClick={handleAdd}
                className="min-h-11 w-full"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>{state.soldOut ? 'Stok Habis' : 'Tambah ke Keranjang'}</span>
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
