import { PaymentMethod, JournalLine } from '../lib/retailEngine';

export type MemberRole = 'owner' | 'manager' | 'cashier' | 'accountant' | 'inventory_clerk';
export type IndustryMode = 'standard' | 'grocery' | 'pharmacy' | 'electronics' | 'clothing' | 'hardware';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  activeTenantId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Tenant {
  id: string;
  name: string;
  ownerUid: string;
  binNumber: string;
  phone: string;
  address: string;
  currency: 'BDT' | 'USD';
  language: 'en' | 'bn';
  vatDefaultRate: number;
  planId: 'starter' | 'growth' | 'enterprise';
  status: 'active' | 'trial' | 'suspended';
  maxBranches: number;
  maxUsers: number;
  seeded: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Member {
  id: string;
  uid: string;
  email: string;
  displayName: string;
  role: MemberRole;
  branchId: string;
  active: boolean;
  salesTarget: number;
  commissionRate: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Branch {
  id: string;
  name: string;
  code: string;
  address: string;
  phone: string;
  receiptHeader: string;
  receiptFooter: string;
  active: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Product {
  id: string;
  name: string;
  nameBn: string;
  sku: string;
  barcode: string;
  category: string;
  industryMode: IndustryMode;
  unit: string;
  altUnit: string;
  conversionFactor: number;
  costPrice: number;
  sellingPrice: number;
  mrp: number;
  vatRate: number;
  vatInclusive: boolean;
  stockQty: number;
  reservedQty: number;
  reorderPoint: number;
  batchNumber: string;
  expiryDate: string;
  manufacturer: string;
  variantLabel: string;
  trackSerial: boolean;
  warrantyMonths: number;
  supplierId: string;
  branchId: string;
  active: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SerialItem {
  id: string;
  productId: string;
  productName: string;
  serialNumber: string;
  warrantyMonths: number;
  status: 'in_stock' | 'sold' | 'returned' | 'warranty';
  saleId: string;
  branchId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface StockMovement {
  id: string;
  productId: string;
  productName: string;
  branchId: string;
  type: 'sale' | 'return' | 'receive' | 'transfer_in' | 'transfer_out' | 'adjust' | 'count';
  qtyChange: number;
  unitCost: number;
  referenceId: string;
  note: string;
  createdBy: string;
  createdAt?: unknown;
}

export interface Shift {
  id: string;
  branchId: string;
  cashierUid: string;
  cashierName: string;
  openingCash: number;
  cashIn: number;
  cashOut: number;
  expectedCash: number;
  countedCash: number;
  variance: number;
  status: 'open' | 'closed';
  note: string;
  openedAt?: unknown;
  closedAt: string;
  updatedAt?: unknown;
}

export interface SaleLineItem {
  productId: string;
  name: string;
  nameBn: string;
  sku: string;
  unit: string;
  qty: number;
  unitPrice: number;
  costPrice: number;
  vatRate: number;
  vatInclusive: boolean;
  itemDiscountPct: number;
  lineVat: number;
  lineDiscount: number;
  lineTotal: number;
  serialNumber: string;
}

export interface Sale {
  id: string;
  invoiceNo: string;
  idempotencyKey: string;
  branchId: string;
  shiftId: string;
  cashierUid: string;
  cashierName: string;
  customerId: string;
  customerName: string;
  items: SaleLineItem[];
  subtotal: number;
  discountTotal: number;
  vatTotal: number;
  grandTotal: number;
  cogsTotal: number;
  payments: Array<{ method: PaymentMethod; amount: number; reference: string }>;
  paidTotal: number;
  dueTotal: number;
  status: 'completed' | 'partially_refunded' | 'refunded';
  discountApprovedBy: string;
  note: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Ticket {
  id: string;
  label: string;
  branchId: string;
  customerId: string;
  customerName: string;
  items: Array<{
    productId: string;
    name: string;
    nameBn: string;
    sku: string;
    unit: string;
    qty: number;
    unitPrice: number;
    costPrice: number;
    vatRate: number;
    vatInclusive: boolean;
    itemDiscountPct: number;
    serialNumber: string;
  }>;
  discountPercent: number;
  note: string;
  createdBy: string;
  createdAt?: unknown;
}

export interface SaleReturn {
  id: string;
  originalSaleId: string;
  invoiceNo: string;
  branchId: string;
  reason: string;
  items: Array<{ productId: string; name: string; qty: number; refundTotal: number; costPrice: number }>;
  refundAmount: number;
  refundMethod: PaymentMethod | 'store_credit';
  restock: boolean;
  approvedBy: string;
  createdBy: string;
  createdAt?: unknown;
}

export interface Customer {
  id: string;
  name: string;
  phone: string;
  email: string;
  segment: 'regular' | 'vip' | 'wholesale' | 'online';
  tier: 'bronze' | 'silver' | 'gold' | 'platinum';
  loyaltyPoints: number;
  lifetimeValue: number;
  creditLimit: number;
  balanceDue: number;
  marketingConsent: boolean;
  note: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Supplier {
  id: string;
  name: string;
  company: string;
  phone: string;
  email: string;
  address: string;
  leadTimeDays: number;
  balancePayable: number;
  note: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface LedgerEntry {
  id: string;
  partyType: 'customer' | 'supplier';
  partyId: string;
  partyName: string;
  direction: 'debit' | 'credit';
  amount: number;
  method: string;
  reference: string;
  note: string;
  createdBy: string;
  createdAt?: unknown;
}

export interface PurchaseOrderItem {
  productId: string;
  name: string;
  orderedQty: number;
  receivedQty: number;
  unitCost: number;
  vatRate: number;
}

export interface PurchaseOrder {
  id: string;
  poNumber: string;
  supplierId: string;
  supplierName: string;
  branchId: string;
  items: PurchaseOrderItem[];
  subtotal: number;
  landedCost: number;
  taxTotal: number;
  grandTotal: number;
  status: 'draft' | 'ordered' | 'partial' | 'received' | 'cancelled';
  expectedDate: string;
  note: string;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Order {
  id: string;
  orderNo: string;
  channel: 'facebook' | 'instagram' | 'website' | 'phone' | 'messenger' | 'store';
  fulfillmentType: 'courier' | 'local_delivery' | 'click_collect' | 'ship_from_store';
  customerId: string;
  customerName: string;
  customerPhone: string;
  address: string;
  branchId: string;
  items: Array<{ productId: string; name: string; qty: number; unitPrice: number }>;
  subtotal: number;
  deliveryCharge: number;
  codAmount: number;
  grandTotal: number;
  status: 'pending' | 'confirmed' | 'packed' | 'dispatched' | 'delivered' | 'failed' | 'returned' | 'cancelled';
  courierProvider: 'none' | 'pathao' | 'steadfast' | 'redx' | 'inhouse';
  trackingCode: string;
  paymentStatus: 'unpaid' | 'partial' | 'paid' | 'cod_pending' | 'settled';
  note: string;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Account {
  id: string;
  code: string;
  name: string;
  type: 'asset' | 'liability' | 'equity' | 'revenue' | 'expense';
  balance: number;
  isSystem: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface JournalEntry {
  id: string;
  entryNo: string;
  referenceType: 'sale' | 'return' | 'purchase' | 'expense' | 'payment' | 'receipt' | 'adjustment' | 'opening' | 'reversal';
  referenceId: string;
  memo: string;
  lines: JournalLine[];
  totalDebit: number;
  totalCredit: number;
  postedBy: string;
  postedAt?: unknown;
}

export interface AuditLog {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
  actorUid: string;
  actorName: string;
  createdAt?: unknown;
}

export type AppRoute =
  | 'dashboard'
  | 'pos'
  | 'shifts'
  | 'inventory'
  | 'orders'
  | 'customers'
  | 'suppliers'
  | 'accounting'
  | 'ai'
  | 'settings';
