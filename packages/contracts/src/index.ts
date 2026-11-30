export type HealthResponseV1 = {
  version: 1;
  status: 'ok' | 'unavailable';
};

export * from './discounts';
export { validQuantity, lineAmount, units } from './quantity';
export type { Unit } from './quantity';
export { cashAmount, cashSubtotal, isCashReceiptV1, validCardReference, validModifiers } from './cash';
export type { CashLineV1, CashReceiptV1, ItemModifier } from './cash';

export { saleTotals, catalogLine, validCessRate, gstStates, gstComponents, validBuyer } from './gst';
export type { ReceiptBrand, InvoiceBuyer } from './gst';
export { receiptText } from './receipt-text';
export { returnTenderLabel } from './returns';
export type CurrencyV1 = 'INR' | 'USD';

export type { InvoiceRegistration, RegistrationDetails } from './e-invoice';
export type CatalogSnapshotV1 = {
  timezone?:string;
  eInvoiceEnabled?:boolean;
  discountPolicy?: import('./discounts').PublishedPolicy | null;
  customers?: Array<{ code: string; name: string; phone?: string }>;
  invoiceSeries?: string;
  cessRates?: Record<string,number>;
  gstRates?: Record<string,number>;
  gstInclusive?:boolean;
  brand?: import('./gst').ReceiptBrand;
  merchantName?: string;
  receiptAddress?: string;
  receiptGstin?: string;
  merchantId: string;
  branchId: string;
  registerId: string;
  currency: CurrencyV1;
  version: string;
  items: Array<{
    hsn?: string | null;
    category?: string | null;
    sku: string;
    product: string;
    barcode: string;
    photo?: string | null;
    modifiers?: import('./cash').ItemModifier[];
    priceMinor: number;
    unit?: import('./quantity').Unit;
    allowDecimal?: boolean;
    mrpMinor?: number | null;
    attributes: Record<string, string>;
    onHand: number;
  }>;
};

export type MoneyV1 = {
  currency: CurrencyV1;
  minorUnits: number;
};

export function isMoneyV1(value: unknown): value is MoneyV1 {
  if (typeof value !== 'object' || value === null) return false;
  const money = value as Partial<MoneyV1>;
  return (money.currency === 'INR' || money.currency === 'USD') && Number.isSafeInteger(money.minorUnits);
}

export type SyncRequestV1<Payload> = {
  version: 1;
  merchantId: string;
  branchId: string;
  registerId: string;
  operationId: string;
  occurredAt: string;
  payload: Payload;
};

export type SyncAcknowledgementV1 = {
  version: 1;
  operationId: string;
} & (
  | { status: 'committed' | 'replayed'; committedAt: string }
  | { status: 'rejected'; code: 'invalid_operation' | 'operation_conflict' | 'register_forbidden' | 'credit_limit' }
  | { status: 'retry'; code: 'temporarily_unavailable' }
);
export type { ReturnReceipt, ReturnRequest, ReturnSelection } from './returns';
