import { Sheet } from '../../components/ui';
import { getStoreClosedNoticeInfo } from '../../lib/storeHours';
import { useOptionalCart } from './CartContext';
import { CartContent, CartSummaryFooter } from './CartContent';
import { calculateCartTotals } from './cartUtils';

export function CartSheet({
  open,
  onClose,
  village,
  now,
  items: propItems,
  onCheckout,
  ...rest
}) {
  const cart = useOptionalCart();
  const items = propItems ?? cart?.items ?? [];
  const { totalItems, totalPrice } = calculateCartTotals(items);
  const closedInfo = getStoreClosedNoticeInfo(village, now);

  const handleCheckout = () => {
    if (items.length === 0 || closedInfo.isClosed) return;
    onCheckout?.({
      village,
      items,
      totalItems,
      totalPrice,
    });
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Keranjang"
      footer={
        items.length > 0 ? (
          <CartSummaryFooter
            totalPrice={totalPrice}
            disabled={items.length === 0 || closedInfo.isClosed}
            closedMessage={closedInfo.message}
            onCheckout={handleCheckout}
          />
        ) : null
      }
    >
      <CartContent
        village={village}
        now={now}
        items={items}
        onCheckout={onCheckout}
        showFooter={false}
        {...rest}
      />
    </Sheet>
  );
}

export default CartSheet;
