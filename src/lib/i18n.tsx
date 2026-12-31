import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { formatBDT, toBanglaDigits } from './retailEngine';

export type Lang = 'en' | 'bn';

const LANG_KEY = 'retailflow_lang';

const TRANSLATIONS = {
  // Brand & common
  appName: { en: 'RetailFlow', bn: 'রিটেইলফ্লো' },
  loadingApp: { en: 'Loading RetailFlow BD...', bn: 'রিটেইলফ্লো বিডি চালু হচ্ছে...' },
  signOut: { en: 'Sign out', bn: 'বের হন (লগ আউট)' },
  save: { en: 'Save', bn: 'সংরক্ষণ করুন' },
  cancel: { en: 'Cancel', bn: 'বাতিল করুন' },
  close: { en: 'Close', bn: 'বন্ধ করুন' },
  edit: { en: 'Edit', bn: 'পরিবর্তন করুন' },
  clear: { en: 'Clear', bn: 'মুছে ফেলুন' },
  refresh: { en: 'Refresh data', bn: 'তথ্য হালনাগাদ করুন' },
  toggleTheme: { en: 'Toggle color theme', bn: 'আলো / অন্ধকার মোড' },
  dismiss: { en: 'Dismiss', bn: 'বাদ দিন' },
  search: { en: 'Search', bn: 'খুঁজুন' },
  actions: { en: 'Actions', bn: 'কাজ' },
  status: { en: 'Status', bn: 'অবস্থা' },
  date: { en: 'Date', bn: 'তারিখ' },
  total: { en: 'Total', bn: 'মোট' },
  subtotal: { en: 'Subtotal', bn: 'পণ্যের মূল্য' },
  discount: { en: 'Discount', bn: 'ছাড়' },
  vat: { en: 'VAT', bn: 'ভ্যাট' },
  due: { en: 'Due', bn: 'বাকি' },
  paid: { en: 'Paid', bn: 'জমা' },
  qty: { en: 'Qty', bn: 'পরিমাণ' },
  phone: { en: 'Phone', bn: 'মোবাইল নম্বর' },
  address: { en: 'Address', bn: 'ঠিকানা' },
  note: { en: 'Note', bn: 'মন্তব্য' },
  more: { en: 'More', bn: 'আরও' },
  all: { en: 'All', bn: 'সবগুলো' },
  open: { en: 'Open', bn: 'খোলা' },
  closed: { en: 'Closed', bn: 'বন্ধ' },

  // Navigation
  navDashboard: { en: 'Overview', bn: 'এক নজরে' },
  navPos: { en: 'POS Terminal', bn: 'বিক্রয় কাউন্টার' },
  navShifts: { en: 'Shifts & Returns', bn: 'ক্যাশবক্স ও ফেরত' },
  navInventory: { en: 'Inventory', bn: 'পণ্য ও মজুদ' },
  navOrders: { en: 'Orders & Couriers', bn: 'অর্ডার ও ডেলিভারি' },
  navCustomers: { en: 'Bakir Khata & CRM', bn: 'বাকির খাতা ও ক্রেতা' },
  navSuppliers: { en: 'Suppliers & POs', bn: 'মহাজন ও ক্রয়' },
  navAccounting: { en: 'Accounting', bn: 'হিসাব-নিকাশ' },
  navAi: { en: 'AI Intelligence', bn: 'স্মার্ট পরামর্শ' },
  navSettings: { en: 'Settings', bn: 'সেটিংস' },

  // AuthGate
  authHeroTitle: {
    en: 'Modern retail operations built for Bangladesh.',
    bn: 'বাংলাদেশের দোকানের জন্য আধুনিক বিক্রয় ও হিসাবের ব্যবস্থা।',
  },
  authHeroDesc: {
    en: 'Multi-branch POS, batch/FEFO & IMEI inventory, balanced double-entry accounting, Digital Bakir Khata, bKash/Nagad/Rocket tracking, Pathao/Steadfast/RedX orders, and AI business insights in one workspace.',
    bn: 'একাধিক শাখার বিলিং, মেয়াদ ও সিরিয়ালসহ মজুদ, দুই-দাখিলা হিসাব, ডিজিটাল বাকির খাতা, বিকাশ/নগদ/রকেট হিসাব, পাঠাও/স্টেডফাস্ট/রেডএক্স ডেলিভারি ও স্মার্ট পরামর্শ — সবকিছু এক জায়গায়।',
  },
  featBooksTitle: { en: 'Double-entry books', bn: 'নির্ভুল হিসাব-নিকাশ' },
  featBooksDesc: { en: 'Trial balance, P&L & VAT', bn: 'রেওয়ামিল, লাভ-ক্ষতি ও ভ্যাট' },
  featPayTitle: { en: 'Local payments & COD', bn: 'দেশীয় পেমেন্ট ও বাকি' },
  featPayDesc: { en: 'Split pay, baki & couriers', bn: 'নগদ, মোবাইল ব্যাংকিং ও কুরিয়ার' },
  featInvTitle: { en: 'Multi-industry SKUs', bn: 'সব ধরনের দোকানের জন্য' },
  featInvDesc: { en: 'Grocery, pharmacy, tech, apparel', bn: 'মুদি, ওষুধ, ইলেকট্রনিক্স, কাপড়' },
  featReceiptTitle: { en: 'Thermal & Bangla', bn: 'বাংলা ও থার্মাল রসিদ' },
  featReceiptDesc: { en: '58mm, 80mm & A4 BIN receipts', bn: '৫৮মিমি, ৮০মিমি ও এ৪ ভ্যাট রসিদ' },
  signInTitle: { en: 'Sign in to RetailFlow BD', bn: 'রিটেইলফ্লো বিডিতে প্রবেশ করুন' },
  signInSub: {
    en: 'Use your Google account to access your isolated multi-branch store database.',
    bn: 'আপনার দোকানের নিরাপদ হিসাবে প্রবেশ করতে গুগল অ্যাকাউন্ট দিয়ে লগ ইন করুন।',
  },
  continueGoogle: { en: 'Continue with Google', bn: 'গুগল দিয়ে প্রবেশ করুন' },
  connecting: { en: 'Connecting...', bn: 'যুক্ত হচ্ছে...' },
  authFooter: {
    en: 'Every business workspace is strictly isolated in Cloud Firestore with immutable journal entries and audit logs.',
    bn: 'প্রতিটি দোকানের সকল হিসাব আলাদা ও সম্পূর্ণ নিরাপদভাবে সংরক্ষিত থাকে।',
  },
  createBizTitle: { en: 'Create your business', bn: 'আপনার দোকান নিবন্ধন করুন' },
  signedInAs: { en: 'Signed in as', bn: 'যুক্ত আছেন:' },
  bizNameLabel: { en: 'Business / Store Name *', bn: 'দোকান বা প্রতিষ্ঠানের নাম *' },
  bizNamePlaceholder: { en: 'e.g., Padma Super Shop', bn: 'যেমন: পদ্মা সুপার শপ' },
  primaryBranch: { en: 'Primary Branch', bn: 'মূল শাখা' },
  binTaxId: { en: 'BIN / Tax ID (Optional)', bn: 'বিআইএন / ভ্যাট নম্বর (ঐচ্ছিক)' },
  defaultVat: { en: 'Default VAT %', bn: 'ভ্যাটের হার (%)' },
  defaultInvoiceLang: { en: 'Default Invoice Language', bn: 'রসিদের ভাষা' },
  settingUp: { en: 'Setting up workspace...', bn: 'দোকান প্রস্তুত হচ্ছে...' },
  launchBtn: { en: 'Launch RetailFlow BD', bn: 'দোকান চালু করুন' },

  // Dashboard
  dashTitle: { en: 'Business Overview', bn: 'ব্যবসার সারসংক্ষেপ' },
  dashSubtitle: { en: 'Live financial, stock & checkout metrics', bn: 'বিক্রয়, লাভ, মজুদ ও বাকির তাৎক্ষণিক হিসাব' },
  loadSampleData: { en: 'Load sample BD store data', bn: 'নমুনা দোকানের তথ্য যোগ করুন' },
  openPos: { en: 'Open POS Terminal', bn: 'বিক্রয় শুরু করুন' },
  quickActions: { en: 'Quick Actions', bn: 'দ্রুত কাজ' },
  qaNewSale: { en: 'New Sale', bn: 'নতুন বিক্রি' },
  qaAddProduct: { en: 'Add Product', bn: 'পণ্য তুলুন' },
  qaCollectDue: { en: 'Collect Due', bn: 'বাকি আদায়' },
  qaNewOrder: { en: 'New Order', bn: 'নতুন অর্ডার' },
  kpiNetSales: { en: 'Net Sales', bn: 'মোট বিক্রি' },
  kpiInvoices: { en: 'invoices recorded', bn: 'টি রসিদ হয়েছে' },
  kpiGrossProfit: { en: 'Gross Profit', bn: 'মোট লাভ' },
  kpiMargin: { en: 'Margin', bn: 'লাভের হার' },
  kpiReceivable: { en: 'Bakir Khata (Receivable)', bn: 'মোট বাকি (পাওনা)' },
  kpiCustomersDue: { en: 'customers with due', bn: 'জন ক্রেতার বাকি' },
  kpiStockVal: { en: 'Stock Valuation (Cost)', bn: 'মজুদের ক্রয়মূল্য' },
  kpiLowStock: { en: 'low stock', bn: 'টি পণ্য শেষের পথে' },
  kpiExpiringSoon: { en: 'expiring soon', bn: 'টির মেয়াদ শেষ হচ্ছে' },
  emptyDashTitle: { en: 'Your workspace is ready', bn: 'আপনার দোকান প্রস্তুত' },
  emptyDashDesc: {
    en: 'Add your own SKUs in Inventory, or load a starter Bangladesh retail catalog (Grocery, Pharmacy, Electronics/IMEI, Clothing, Hardware) to test POS, Bakir Khata, and double-entry books immediately.',
    bn: 'পণ্য ও মজুদ পাতায় নিজের পণ্য তুলুন, অথবা চালিয়ে দেখতে বাংলাদেশি দোকানের নমুনা পণ্য (মুদি, ওষুধ, ইলেকট্রনিক্স, কাপড়, হার্ডওয়্যার) যোগ করুন।',
  },
  addFirstProduct: { en: 'Add first product', bn: 'প্রথম পণ্য তুলুন' },
  salesTrendTitle: { en: 'Sales Revenue Trend (BDT)', bn: 'দৈনিক বিক্রির হিসাব (টাকা)' },
  tbVariance: { en: 'TB Variance', bn: 'হিসাবের পার্থক্য' },
  paymentMixTitle: { en: 'Payment Channel Mix', bn: 'কোন মাধ্যমে কত বিক্রি' },
  watchlistTitle: { en: 'Stock & Expiry Watchlist', bn: 'কম মজুদ ও মেয়াদ সতর্কতা' },
  manageInventory: { en: 'Manage inventory', bn: 'মজুদ দেখুন' },
  expired: { en: 'Expired', bn: 'মেয়াদ শেষ' },
  noStockAlerts: { en: 'No low-stock or near-expiry alerts.', bn: 'কম মজুদ বা মেয়াদ শেষের কোনো পণ্য নেই।' },
  recentInvoicesTitle: { en: 'Recent Sales Invoices', bn: 'সর্বশেষ বিক্রয় রসিদ' },
  shiftsAndReturnsLink: { en: 'Shifts & returns', bn: 'ক্যাশবক্স ও ফেরত' },
  noSalesYet: {
    en: 'No sales yet. Open POS Terminal to ring up the first bill.',
    bn: 'এখনো কোনো বিক্রি হয়নি। প্রথম রসিদ করতে বিক্রয় কাউন্টার খুলুন।',
  },
  noChartDataYet: {
    en: 'Complete your first POS checkout to chart daily revenue.',
    bn: 'দৈনিক বিক্রির চিত্র দেখতে প্রথম বিল সম্পন্ন করুন।',
  },
  noPaymentMixYet: {
    en: 'Cash, bKash, Nagad, Rocket & Baki split appears here.',
    bn: 'নগদ, বিকাশ, নগদ অ্যাপ, রকেট ও বাকির হিসাব এখানে দেখা যাবে।',
  },

  // POS
  posTitle: { en: 'POS Terminal', bn: 'বিক্রয় কাউন্টার' },
  posHint: {
    en: 'F2 Search/Scan · F4 Hold · F9 Pay · Weighted barcodes supported',
    bn: 'F2 খুঁজুন · F4 স্থগিত রাখুন · F9 টাকা নিন · ওজনভিত্তিক বারকোড চলে',
  },
  shiftOpenLabel: { en: 'Shift open', bn: 'ক্যাশবক্স খোলা' },
  noShiftOpen: { en: 'No shift open', bn: 'ক্যাশবক্স খোলা নেই' },
  offlineMode: { en: 'Offline mode', bn: 'ইন্টারনেট নেই (অফলাইন)' },
  customerDisplay: { en: 'Customer Display', bn: 'ক্রেতার পর্দা' },
  openTickets: { en: 'Open Tickets', bn: 'স্থগিত বিল' },
  posSearchPlaceholder: {
    en: 'Search name, SKU, scan barcode, weighted PLU, or IMEI...',
    bn: 'পণ্যের নাম, কোড, বারকোড বা সিরিয়াল লিখে খুঁজুন...',
  },
  currentBill: { en: 'Current Bill', bn: 'চলমান বিল' },
  walkIn: { en: 'Walk-in Customer (No credit)', bn: 'সাধারণ ক্রেতা (নগদ বিক্রি)' },
  orderDiscountPct: { en: 'Order Discount %', bn: 'মোট ছাড় (%)' },
  discountsLabel: { en: 'Discounts', bn: 'ছাড়ের পরিমাণ' },
  holdBtn: { en: 'Hold', bn: 'স্থগিত' },
  chargeBtn: { en: 'Charge (F9)', bn: 'টাকা নিন (F9)' },
  emptyCart: {
    en: 'Select products or scan a barcode to start a sale.',
    bn: 'বিক্রি শুরু করতে পণ্য বাছাই করুন বা বারকোড স্ক্যান করুন।',
  },
  noMatchingProducts: {
    en: 'No matching products found. Load sample data from Dashboard or add SKUs in Inventory.',
    bn: 'কোনো পণ্য পাওয়া যায়নি। এক নজরে পাতা থেকে নমুনা তথ্য নিন বা নতুন পণ্য তুলুন।',
  },
  splitPayTitle: { en: 'Split / Credit Payment', bn: 'টাকা গ্রহণ ও বাকি হিসাব' },
  grandTotal: { en: 'Grand Total', bn: 'সর্বমোট বিল' },
  exactAmount: { en: 'Exact', bn: 'পুরো টাকা' },
  addPaymentMethod: { en: '+ Add another payment method (Split Pay)', bn: '+ অন্য মাধ্যমে বাকি টাকা নিন' },
  postedToBaki: { en: 'Posted to Bakir Khata (Due)', bn: 'বাকির খাতায় লেখা হবে' },
  changeDue: { en: 'Change Due', bn: 'ক্রেতাকে ফেরত দিন' },
  processing: { en: 'Processing...', bn: 'হিসাব হচ্ছে...' },
  completeAndPrint: { en: 'Complete Sale & Print', bn: 'বিল সম্পন্ন ও ছাপান' },
  heldTicketsTitle: { en: 'Open / Suspended Tickets', bn: 'স্থগিত রাখা বিলসমূহ' },
  resume: { en: 'Resume', bn: 'আবার খুলুন' },
  noHeldTickets: { en: 'No held tickets.', bn: 'কোনো স্থগিত বিল নেই।' },
  amountPayable: { en: 'Amount Payable', bn: 'মোট দিতে হবে' },
  welcomeDisplay: {
    en: 'Welcome! Items will appear here as scanned.',
    bn: 'স্বাগতম! পণ্যের নাম ও দাম এখানে দেখাবে।',
  },

  // Shifts
  shiftsTitle: { en: 'Cashier Shifts & Returns', bn: 'ক্যাশবক্স ও পণ্য ফেরত' },
  shiftsSubtitle: {
    en: 'Opening float, cash drawer reconciliation, invoice reprints, and balanced refund reversals',
    bn: 'শুরুর নগদ টাকা, দিনশেষের ক্যাশ মেলানো, রসিদ পুনরায় ছাপানো ও টাকা ফেরতের হিসাব',
  },
  noOpenShiftTitle: { en: 'No open cashier shift', bn: 'ক্যাশবক্স এখনো খোলা হয়নি' },
  noOpenShiftDesc: {
    en: 'Start a shift with the opening drawer cash so POS sales reconcile automatically.',
    bn: 'ক্যাশবক্সে কত নগদ টাকা আছে তা লিখে শুরু করুন যাতে দিনশেষে হিসাব সহজে মেলে।',
  },
  openingFloat: { en: 'Opening Float (৳)', bn: 'শুরুর নগদ টাকা (৳)' },
  openShiftBtn: { en: 'Open Shift', bn: 'ক্যাশবক্স খুলুন' },
  openingCash: { en: 'Opening Cash', bn: 'শুরুর নগদ' },
  cashInOut: { en: 'Cash In / Out', bn: 'জমা / খরচ' },
  expectedCash: { en: 'Expected Drawer Cash', bn: 'হিসাবে থাকা নগদ' },
  cashier: { en: 'Cashier', bn: 'বিক্রেতা / ক্যাশিয়ার' },
  cashInBtn: { en: 'Cash In', bn: 'নগদ জমা' },
  cashOutBtn: { en: 'Cash Out', bn: 'নগদ খরচ' },
  closeShiftBtn: { en: 'Close Shift', bn: 'ক্যাশবক্স বন্ধ করুন' },
  salesHistoryTitle: { en: 'Sales History & Returns', bn: 'বিক্রির খাতা ও ফেরত' },
  invoiceCol: { en: 'Invoice', bn: 'রসিদ নং' },
  customerCol: { en: 'Customer', bn: 'ক্রেতা' },
  receiptBtn: { en: 'Receipt', bn: 'রসিদ' },
  refundBtn: { en: 'Refund', bn: 'ফেরত' },
  shiftLogTitle: { en: 'Shift Reconciliation Log', bn: 'আগের ক্যাশবক্সের হিসাব' },
  expectedCol: { en: 'Expected', bn: 'হিসাবমতে' },
  countedCol: { en: 'Counted', bn: 'হাতে গোনা' },
  varianceCol: { en: 'Variance', bn: 'কম/বেশি' },
  processRefund: { en: 'Process Refund', bn: 'পণ্য ও টাকা ফেরত' },
  confirmRefund: { en: 'Confirm Refund', bn: 'ফেরত নিশ্চিত করুন' },
  restockCheckbox: {
    en: 'Return items back to sellable inventory (posts inventory reversal journal)',
    bn: 'ফেরত পণ্যগুলো আবার বিক্রির মজুদে যোগ করুন',
  },

  // Inventory
  invTitle: { en: 'Products & Inventory', bn: 'পণ্য ও মজুদ' },
  addProduct: { en: 'Add Product', bn: 'নতুন পণ্য তুলুন' },
  tabAllSkus: { en: 'All SKUs', bn: 'সব পণ্য' },
  tabFefo: { en: 'Batch & Expiry (FEFO)', bn: 'ব্যাচ ও মেয়াদ' },
  tabSerials: { en: 'IMEI / Serials', bn: 'সিরিয়াল / আইএমইআই' },
  tabMovements: { en: 'Stock Ledger', bn: 'মজুদ ওঠানামার খাতা' },
  productCol: { en: 'Product', bn: 'পণ্যের নাম' },
  modeBatchCol: { en: 'Mode / Batch', bn: 'ধরন / ব্যাচ' },
  expiryCol: { en: 'Expiry', bn: 'মেয়াদ' },
  costCol: { en: 'Cost', bn: 'কেনা দাম' },
  priceCol: { en: 'Price', bn: 'বেচা দাম' },
  onHandCol: { en: 'On Hand', bn: 'হাতে আছে' },
  adjustBtn: { en: 'Adjust', bn: 'কম/বেশি করুন' },
  registerImei: { en: 'Register IMEI', bn: 'সিরিয়াল লিখুন' },
  saveProduct: { en: 'Save Product', bn: 'পণ্য সংরক্ষণ করুন' },
  applyAdjustment: { en: 'Apply Adjustment', bn: 'মজুদ হালনাগাদ করুন' },

  // Orders
  ordersTitle: { en: 'Orders & Couriers', bn: 'অর্ডার ও ডেলিভারি' },
  ordersSubtitle: {
    en: 'Unified Facebook, Instagram, Website & Phone orders · Stock reservation · Pathao, Steadfast & RedX COD tracking',
    bn: 'ফেসবুক, ইনস্টাগ্রাম, ওয়েবসাইট ও ফোনের অর্ডার · মজুদ সংরক্ষণ · পাঠাও, স্টেডফাস্ট ও রেডএক্স ডেলিভারি',
  },
  newChannelOrder: { en: 'New Channel Order', bn: 'নতুন অর্ডার লিখুন' },
  estimateFee: { en: 'Estimate Fee', bn: 'ডেলিভারি খরচ দেখুন' },
  createReserveOrder: { en: 'Create & Reserve Stock', bn: 'অর্ডার ও মজুদ সংরক্ষণ' },

  // Customers
  customersTitle: { en: 'Customers & Bakir Khata', bn: 'ক্রেতা ও ডিজিটাল বাকির খাতা' },
  addCustomer: { en: 'Add Customer', bn: 'নতুন ক্রেতা যোগ করুন' },
  callBtn: { en: 'Call', bn: 'ফোন করুন' },
  collectDueBtn: { en: 'Collect Due', bn: 'বাকি আদায়' },
  recentLedgerTitle: {
    en: 'Recent Ledger Activity (Customer & Supplier Dues)',
    bn: 'সাম্প্রতিক বাকি ও জমার খাতা',
  },
  postReceiptJournal: { en: 'Post Receipt & Journal', bn: 'জমা হিসাবভুক্ত করুন' },

  // Suppliers
  suppliersTitle: { en: 'Suppliers & Purchase Orders', bn: 'মহাজন ও মাল ক্রয়' },
  addSupplier: { en: '+ Add Supplier', bn: '+ নতুন মহাজন' },
  newPo: { en: 'New PO', bn: 'নতুন ক্রয় আদেশ' },
  supplierDirTitle: { en: 'Supplier Directory', bn: 'মহাজনদের তালিকা' },
  payDueBtn: { en: 'Pay Due', bn: 'টাকা পরিশোধ' },
  poTableTitle: { en: 'Purchase Orders & Receiving', bn: 'ক্রয় আদেশ ও মাল গ্রহণ' },
  receiveStockBtn: { en: 'Receive Stock', bn: 'মাল বুঝে নিন' },

  // Accounting
  accTitle: { en: 'Accounting & Reports', bn: 'হিসাব-নিকাশ ও রিপোর্ট' },
  recordExpenseBtn: { en: 'Record Expense / Journal', bn: 'খরচ / হিসাব লিখুন' },
  tabStatements: { en: 'P&L & Balance Sheet', bn: 'লাভ-ক্ষতি ও স্থিতিপত্র' },
  tabTrial: { en: 'Trial Balance', bn: 'রেওয়ামিল' },
  tabJournals: { en: 'Journal Entries', bn: 'দৈনিক জাবেদা খাতা' },
  plTitle: { en: 'Profit & Loss Statement', bn: 'লাভ-ক্ষতির হিসাব' },
  bsTitle: { en: 'Balance Sheet Summary', bn: 'সম্পদ ও দায়ের সারসংক্ষেপ' },
  netProfitLabel: { en: 'Net Profit', bn: 'নিট লাভ' },
  postJournalBtn: { en: 'Post Journal', bn: 'হিসাব সংরক্ষণ করুন' },

  // AI
  aiTitle: { en: 'AI Intelligence Hub', bn: 'স্মার্ট ব্যবসা পরামর্শ' },
  aiSubtitle: {
    en: 'Read-only business analyst grounded in your live store metrics · Always requires human approval before creating POs',
    bn: 'আপনার দোকানের আসল হিসাব দেখে স্মার্ট পরামর্শ · আপনার অনুমতি ছাড়া কখনো হিসাব বদলায় না',
  },
  tabAiChat: { en: 'Business Assistant', bn: 'ব্যবসা সহায়ক' },
  tabAiForecast: { en: 'Demand & Reorder', bn: 'কোন মাল কত আনবেন' },
  tabAiOcr: { en: 'Invoice OCR', bn: 'চালানের ছবি পড়ুন' },
  tabAiAnomalies: { en: 'Anomalies & Summary', bn: 'সতর্কতা ও সারসংক্ষেপ' },
  askBtn: { en: 'Ask', bn: 'জানতে চান' },
  runForecastBtn: { en: 'Run Forecast', bn: 'পূর্বাভাস দেখুন' },
  uploadInvoiceBtn: { en: 'Upload Invoice Image', bn: 'চালানের ছবি দিন' },
  generateReportBtn: { en: 'Generate Report', bn: 'রিপোর্ট তৈরি করুন' },

  // Settings
  settingsTitle: { en: 'Settings, Branches & Team', bn: 'সেটিংস, শাখা ও কর্মী' },
  orgProfileTitle: { en: 'Organization & Tax Profile', bn: 'দোকান ও ভ্যাটের তথ্য' },
  saveProfileBtn: { en: 'Save Profile', bn: 'তথ্য সংরক্ষণ করুন' },
  planBackupTitle: { en: 'SaaS Plan, Backup & API', bn: 'প্যাকেজ, ব্যাকআপ ও সংযোগ' },
  exportBackupBtn: { en: 'Export JSON Backup', bn: 'ব্যাকআপ ফাইল নামান' },
  branchesTitle: { en: 'Branches & Warehouses', bn: 'শাখা ও গোডাউন' },
  addBranchBtn: { en: 'Add Branch', bn: 'নতুন শাখা যোগ করুন' },
  employeesTitle: { en: 'Employees & Role Assignments', bn: 'কর্মী ও দায়িত্ব বণ্টন' },
  auditLogTitle: { en: 'Immutable Audit Trail', bn: 'কাজের ইতিহাস (সুরক্ষিত)' },

  // WhatsApp Digital Receipt
  waPhoneLabel: { en: 'Customer WhatsApp Number', bn: 'ক্রেতার হোয়াটসঅ্যাপ নম্বর' },
  waPhonePlaceholder: { en: '017XXXXXXXX or +8801...', bn: '০১৭XXXXXXXX বা +8801...' },
  waAutoSend: { en: 'Auto-send receipt on WhatsApp', bn: 'বিল হলেই হোয়াটসঅ্যাপে রসিদ পাঠান' },
  waInvalidPhone: { en: 'Enter a valid mobile number (e.g., 01712345678)', bn: 'সঠিক মোবাইল নম্বর লিখুন (যেমন: ০১৭১২৩৪৫৬৭৮)' },
  waSending: { en: 'Sending receipt to WhatsApp...', bn: 'হোয়াটসঅ্যাপে রসিদের ছবি যাচ্ছে...' },
  waSentOk: { en: 'Receipt sent to WhatsApp', bn: 'রসিদ হোয়াটসঅ্যাপে গেছে' },
  waNotConfigured: {
    en: 'Auto-send API not connected yet — open WhatsApp below to send instantly.',
    bn: 'স্বয়ংক্রিয় মেসেজ সেবা এখনো যুক্ত হয়নি — নিচে থেকে রসিদের ছবি শেয়ার বা ডাউনলোড করে পাঠান।',
  },
  waOpenBtn: { en: 'Open WhatsApp', bn: 'হোয়াটসঅ্যাপে পাঠান' },
  waSendApiBtn: { en: 'Send via API', bn: 'সরাসরি পাঠান' },
  waCopyBtn: { en: 'Copy Text', bn: 'লেখা কপি' },
  waCopied: { en: 'Copied!', bn: 'কপি হয়েছে!' },
  waSettingsTitle: { en: 'WhatsApp Auto-Receipt Delivery', bn: 'হোয়াটসঅ্যাপে স্বয়ংক্রিয় রসিদ' },
  waStatusConnected: { en: 'Live Cloud API Connected', bn: 'স্বয়ংক্রিয় সেবা চালু আছে' },
  waStatusManual: { en: 'One-Click Fallback Mode', bn: 'হাতে-কলমে শেয়ার মোড (API যুক্ত নয়)' },

  // PWA Install & Offline
  installApp: { en: 'Install App', bn: 'অ্যাপ নামান' },
  installAppIos: { en: 'Install on iOS', bn: 'আইফোনে নামান' },
  installGuideTitle: { en: 'Install RetailFlow BD', bn: 'মোবাইল অ্যাপ হিসেবে ব্যবহার করুন' },
  offlineBanner: {
    en: 'Offline Mode — Cached data active. POS bills queue safely.',
    bn: 'ইন্টারনেট নেই — সংরক্ষিত তথ্যে কাজ চলছে। করা বিলগুলো নিরাপদে জমা থাকবে।',
  },
  appInstallCardTitle: { en: 'Install Mobile & Desktop App', bn: 'মোবাইল ও কম্পিউটার অ্যাপ' },
  appInstallCardDesc: {
    en: 'Install RetailFlow BD to your phone home screen or desktop for full-screen standalone mode and fast offline caching.',
    bn: 'ফুল-স্ক্রিনে ও দ্রুত অফলাইনে চালানোর জন্য রিটেইলফ্লো বিডি সরাসরি ফোন বা কম্পিউটারে অ্যাপ হিসেবে যোগ করুন।',
  },
} as const;

export type TranslationKey = keyof typeof TRANSLATIONS;

interface I18nContextValue {
  lang: Lang;
  setLang: (lang: Lang) => void;
  toggleLang: () => void;
  t: (key: TranslationKey) => string;
  money: (amount: number, showDecimals?: boolean) => string;
  num: (value: string | number) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(() => {
    try {
      const saved = localStorage.getItem(LANG_KEY);
      return saved === 'bn' ? 'bn' : 'en';
    } catch {
      return 'en';
    }
  });

  useEffect(() => {
    document.documentElement.lang = lang;
    try {
      localStorage.setItem(LANG_KEY, lang);
    } catch {
      // Ignore storage failures
    }
  }, [lang]);

  const setLang = useCallback((next: Lang) => {
    setLangState(next);
  }, []);

  const toggleLang = useCallback(() => {
    setLangState((prev) => (prev === 'en' ? 'bn' : 'en'));
  }, []);

  const t = useCallback(
    (key: TranslationKey): string => TRANSLATIONS[key][lang],
    [lang]
  );

  const money = useCallback(
    (amount: number, showDecimals = false): string => {
      const formatted = formatBDT(amount, showDecimals);
      return lang === 'bn' ? toBanglaDigits(formatted) : formatted;
    },
    [lang]
  );

  const num = useCallback(
    (value: string | number): string => (lang === 'bn' ? toBanglaDigits(value) : String(value)),
    [lang]
  );

  const value = useMemo(
    () => ({ lang, setLang, toggleLang, t, money, num }),
    [lang, setLang, toggleLang, t, money, num]
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useI18n must be used inside LanguageProvider');
  return ctx;
}
