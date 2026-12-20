import { buildOrderMessage, buildWaUrl } from '../../lib/whatsapp';
import { recordOrderLog, createOrder, submitPublicOrder } from '../../lib/publicApi';
import { sanitizeDigitId } from '../../lib/purchaseLimit';
import { getStoreClosedNoticeInfo } from '../../lib/storeHours';
import {
  isDeliveryEnabled,
  resolveVillagePaymentMethod,
} from '../../lib/villageOptions';
import { calculateCartTotals } from '../cart/cartUtils';

function resolveCheckoutBuyerPrefs(buyer, village) {
  const deliveryEnabled = isDeliveryEnabled(village);
  const normalizedBuyer = {
    ...(buyer || {}),
    deliveryMethod: deliveryEnabled
      ? (buyer?.deliveryMethod ?? buyer?.delivery ?? 'Diantar')
      : 'Ambil di Koperasi',
    address: deliveryEnabled ? (buyer?.address ?? '') : '',
    paymentMethod:
      village && Array.isArray(village.payment_methods)
        ? resolveVillagePaymentMethod(
            buyer?.paymentMethod ?? buyer?.payment,
            village
          )
        : (buyer?.paymentMethod ?? buyer?.payment ?? 'Cash'),
  };
  return writeBuyerToStorage(normalizedBuyer);
}
import {
  computeOrderPricing,
  openWhatsAppUrl,
  writeBuyerToStorage,
} from './checkoutUtils';

function mapCheckoutOrderItems(items = []) {
  return items.map((it) => {
    const qty = Math.max(1, Math.round(Number(it.qty) || 1));
    const factor = Math.max(
      1,
      Math.round(Number(it.conversionFactor ?? it.conversion_factor ?? 1) || 1)
    );
    const entry = {
      product_id: it.productId || it.id,
      name: it.name || 'Produk',
      qty,
      price: Math.max(0, Math.round(Number(it.price) || 0)),
      unit: it.unit || 'pcs',
    };
    if (factor > 1) {
      entry.conversion_factor = factor;
      entry.base_qty = qty * factor;
      const baseUnit = String(it.baseUnit ?? it.base_unit ?? '').trim();
      if (baseUnit) {
        entry.base_unit = baseUnit;
      }
    }
    return entry;
  });
}

function mapCheckoutLogItems(items = []) {
  return items.map((it) => {
    const qty = Math.max(1, Math.round(Number(it.qty) || 1));
    const factor = Math.max(
      1,
      Math.round(Number(it.conversionFactor ?? it.conversion_factor ?? 1) || 1)
    );
    const entry = {
      product_id: it.productId || it.id,
      qty,
      price: Math.max(0, Math.round(Number(it.price) || 0)),
    };
    if (factor > 1) {
      entry.unit = String(it.unit || '').trim();
      entry.conversion_factor = factor;
      entry.base_qty = qty * factor;
    }
    return entry;
  });
}

export function submitCheckoutOrder({
  village,
  items = [],
  buyer,
  note = '',
  now,
  onRecordOrderLog,
  onCreateOrder,
  onOpenWa,
} = {}) {
  const closedInfo = getStoreClosedNoticeInfo(village, now);
  if (closedInfo.isClosed) {
    throw new Error('Koperasi sedang tutup. Checkout tidak dapat diproses.');
  }

  const { totalItems, totalPrice } = calculateCartTotals(items);
  const savedPrefs = resolveCheckoutBuyerPrefs(buyer, village);
  const pricing = computeOrderPricing({
    items,
    itemsTotal: totalPrice,
    deliveryMethod: savedPrefs.deliveryMethod,
    village,
  });

  const cleanNik = sanitizeDigitId(buyer?.nik, 16);
  const orderBuyer = {
    ...savedPrefs,
    ...(cleanNik ? { nik: cleanNik } : {}),
    note: String(note ?? '').trim(),
  };

  const message = buildOrderMessage({
    village,
    items,
    buyer: orderBuyer,
    deliveryFee: pricing.deliveryFee,
    now: now ?? new Date(),
  });

  const waUrl = buildWaUrl(village?.whatsapp_number, message);

  // Fire-and-forget order log insert sebelum buka WA (tanpa data pribadi)
  const logRecorder = onRecordOrderLog || recordOrderLog;
  try {
    const recordPromise = logRecorder({
      villageId: village?.id,
      items: mapCheckoutLogItems(items),
      itemsCount: totalItems,
      total: pricing.grandTotal,
      deliveryMethod: orderBuyer.deliveryMethod,
      paymentMethod: orderBuyer.paymentMethod,
    });
    if (recordPromise && typeof recordPromise.catch === 'function') {
      recordPromise.catch(() => {});
    }
  } catch {
    // Fire-and-forget: kegagalan log tidak boleh menghalangi pembukaan WhatsApp
  }

  // Simpan data transaksi pesanan (CRUD orders) secara fire-and-forget
  const orderCreator = onCreateOrder || createOrder;
  try {
    const orderPromise = orderCreator({
      villageId: village?.id,
      customerName: orderBuyer.name,
      customerAddress: orderBuyer.address,
      customerPhone: orderBuyer.phone || '',
      deliveryMethod: orderBuyer.deliveryMethod,
      paymentMethod: orderBuyer.paymentMethod,
      note: note || '',
      items: mapCheckoutOrderItems(items),
      itemsCount: totalItems,
      total: pricing.grandTotal,
    });
    if (orderPromise && typeof orderPromise.catch === 'function') {
      orderPromise.catch(() => {});
    }
  } catch {
    // Fire-and-forget: kegagalan simpan transaksi tidak boleh menghalangi pembukaan WhatsApp
  }

  const opener = onOpenWa || openWhatsAppUrl;
  const openResult = opener(waUrl);

  return {
    url: waUrl,
    message,
    buyer: orderBuyer,
    items,
    totalItems,
    totalPrice: pricing.itemsTotal,
    deliveryFee: pricing.deliveryFee,
    grandTotal: pricing.grandTotal,
    openResult,
  };
}

export async function submitCheckoutOrderWithLimits({
  village,
  items = [],
  buyer,
  nik = '',
  kkNumber = '',
  note = '',
  now,
  onRecordOrderLog,
  onSubmitPublicOrder,
  onOpenWa,
  targetWindow = null,
} = {}) {
  const closedInfo = getStoreClosedNoticeInfo(village, now);
  if (closedInfo.isClosed) {
    if (targetWindow && !targetWindow.closed) {
      try {
        targetWindow.close?.();
      } catch {
        // Ignore close errors
      }
    }
    throw new Error('Koperasi sedang tutup. Checkout tidak dapat diproses.');
  }

  const { totalItems, totalPrice } = calculateCartTotals(items);
  const savedPrefs = resolveCheckoutBuyerPrefs(buyer, village);
  const pricing = computeOrderPricing({
    items,
    itemsTotal: totalPrice,
    deliveryMethod: savedPrefs.deliveryMethod,
    village,
  });

  const cleanNik = sanitizeDigitId(nik || buyer?.nik, 16);
  const cleanKk = sanitizeDigitId(kkNumber || buyer?.kkNumber, 16);

  const publicSubmitter = onSubmitPublicOrder || submitPublicOrder;
  let createdOrder;
  try {
    createdOrder = await publicSubmitter({
      villageId: village?.id,
      customerName: savedPrefs.name,
      customerAddress: savedPrefs.address,
      customerPhone: buyer?.phone || '',
      customerNik: cleanNik,
      customerKk: cleanKk,
      deliveryMethod: savedPrefs.deliveryMethod,
      paymentMethod: savedPrefs.paymentMethod,
      note: note || '',
      items: mapCheckoutOrderItems(items),
      itemsCount: totalItems,
      total: pricing.grandTotal,
      now,
    });
  } catch (err) {
    if (targetWindow && !targetWindow.closed) {
      try {
        targetWindow.close?.();
      } catch {
        // Ignore close errors
      }
    }
    throw err;
  }

  const orderBuyer = {
    ...savedPrefs,
    ...(cleanNik ? { nik: cleanNik } : {}),
    note: String(note ?? '').trim(),
  };

  const message = buildOrderMessage({
    village,
    items,
    buyer: orderBuyer,
    deliveryFee: pricing.deliveryFee,
    now: now ?? new Date(),
  });

  const waUrl = buildWaUrl(village?.whatsapp_number, message);

  // Fire-and-forget order log insert
  const logRecorder = onRecordOrderLog || recordOrderLog;
  try {
    const recordPromise = logRecorder({
      villageId: village?.id,
      items: mapCheckoutLogItems(items),
      itemsCount: totalItems,
      total: pricing.grandTotal,
      deliveryMethod: orderBuyer.deliveryMethod,
      paymentMethod: orderBuyer.paymentMethod,
    });
    if (recordPromise && typeof recordPromise.catch === 'function') {
      recordPromise.catch(() => {});
    }
  } catch {
    // ignore
  }

  const openResult = onOpenWa
    ? onOpenWa(waUrl)
    : openWhatsAppUrl(waUrl, undefined, { targetWindow });

  return {
    url: waUrl,
    message,
    buyer: orderBuyer,
    items,
    totalItems,
    totalPrice: pricing.itemsTotal,
    deliveryFee: pricing.deliveryFee,
    grandTotal: pricing.grandTotal,
    order: createdOrder,
    openResult,
  };
}
