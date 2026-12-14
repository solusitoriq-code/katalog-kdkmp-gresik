import { Plus } from 'lucide-react';
import { Badge, Button, Money, Num } from '../../components/ui';
import { ProductImage } from '../../components/ProductImage';
import { useOptionalCart } from '../cart/CartContext';
import { QtyStepper } from '../cart/QtyStepper';
import { getProductDisplayState } from './productUtils';

export function ProductCard({
  product,
  qty: propQty,
  onAdd,
  onIncrement,
  onDecrement,
  onSelectProduct,
  actionSlot,
  className = '',
}) {
  const cart = useOptionalCart();

  const rawQty =
    propQty !== undefined
      ? Number(propQty)
      : cart && product
        ? cart.getItemQty(product.id)
        : 0;
  const state = getProductDisplayState(product, rawQty);

  if (!state) return null;

  const {
    name,
    categoryName,
    price,
    originalPrice,
    unit,
    status,
    maxStockLimit,
    purchaseLimitLabel,
    soldOut,
    discountPercent,
    hasDiscount,
    qty,
    hasTrackedStock,
    atStockLimit,
    atPurchaseLimit,
    atOrderLimit,
  } = state;

  const handleAdd = () => {
    if (soldOut) return;
    if (onAdd) {
      onAdd(product);
      return;
    }
    cart?.addItem(product, 1);
  };

  const handleIncrement = () => {
    if (soldOut || atOrderLimit) return;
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
    if (onDecrement) {
      onDecrement(product);
      return;
    }
    cart?.decrementItem(product.id);
  };

  const showStockHint =
    !soldOut &&
    ((qty > 0 && atStockLimit) || (hasTrackedStock && maxStockLimit <= 5));

  const imageContent = (
    <ProductImage
      src={product.image_url || product.image}
      alt={name}
      width="400"
      height="300"
      loading="lazy"
      decoding="async"
      className="h-full w-full object-contain"
      fallbackClassName="flex h-full w-full items-center justify-center text-text-3"
      iconClassName="h-10 w-10 stroke-[1.25]"
    />
  );

  return (
    <article
      className={`flex h-full flex-col overflow-hidden rounded-xl border border-border bg-surface transition-colors ${
        soldOut ? 'opacity-60' : ''
      } ${className}`.trim()}
    >
      <div className="relative flex aspect-[4/3] w-full shrink-0 items-center justify-center overflow-hidden border-b border-border/60 bg-white p-2">
        {onSelectProduct ? (
          <button
            type="button"
            onClick={() => onSelectProduct(product)}
            aria-label={`Lihat detail ${name}`}
            className="flex h-full w-full items-center justify-center rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-primary-600 cursor-pointer"
          >
            {imageContent}
          </button>
        ) : (
          imageContent
        )}

        <Badge
          variant={status.variant}
          className="pointer-events-none absolute top-2 right-2"
        >
          {status.label}
        </Badge>
      </div>

      <div className="flex flex-1 flex-col p-2.5 md:p-3">
        <div className="h-4 truncate text-[11px] leading-4 font-medium uppercase tracking-wide text-text-3">
          {categoryName || '\u00A0'}
        </div>

        <h3
          className="mt-1 line-clamp-2 min-h-[2.5rem] text-sm leading-5 font-semibold text-text"
          title={name}
        >
          {onSelectProduct ? (
            <button
              type="button"
              onClick={() => onSelectProduct(product)}
              className="line-clamp-2 w-full text-left transition-colors hover:text-primary-700 focus-visible:underline outline-none cursor-pointer"
            >
              {name}
            </button>
          ) : (
            name
          )}
        </h3>

        <div className="mt-2">
          <div className="flex min-w-0 items-baseline gap-1 whitespace-nowrap">
            <Money
              value={price}
              className="shrink-0 text-sm font-bold text-primary-700 md:text-base"
            />
            {unit && (
              <span className="min-w-0 truncate text-xs text-text-3">
                / {unit}
              </span>
            )}
          </div>

          <div className="mt-0.5 flex h-5 items-center gap-1.5">
            {hasDiscount && (
              <>
                <Money
                  value={originalPrice}
                  className="text-xs text-text-3 line-through"
                />
                <Badge variant="primary" className="px-1.5 py-0 text-[11px]">
                  -<Num value={discountPercent} suffix="%" />
                </Badge>
              </>
            )}
          </div>
        </div>

        <div className="mt-auto pt-2.5">
          {!soldOut && purchaseLimitLabel ? (
            <p className="mb-1.5 text-[11px] font-medium text-warn-700">
              {purchaseLimitLabel}
            </p>
          ) : showStockHint ? (
            <p className="mb-1.5 text-[11px] font-medium text-warn-700">
              {atStockLimit ? (
                'Maks. stok tersedia'
              ) : (
                <>
                  Sisa <Num value={maxStockLimit} />
                </>
              )}
            </p>
          ) : null}

          {actionSlot ? (
            actionSlot
          ) : !soldOut && qty > 0 ? (
            <QtyStepper
              fullWidth
              qty={qty}
              name={name}
              incrementDisabled={atOrderLimit || atPurchaseLimit}
              onDecrement={handleDecrement}
              onIncrement={handleIncrement}
            />
          ) : (
            <Button
              variant={soldOut ? 'secondary' : 'primary'}
              size="sm"
              disabled={soldOut}
              onClick={handleAdd}
              className="h-11 min-h-11 w-full md:min-h-11"
              aria-label={`Tambah ${name}`}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Tambah</span>
            </Button>
          )}
        </div>
      </div>
    </article>
  );
}

export default ProductCard;
