import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { formatBDT, toBanglaDigits } from './retailEngine';

export type Lang = 'en' | 'bn';

const LANG_KEY = 'retailflow_lang';

const TRANSLATIONS = {
  // Brand & common
  appName: { en: 'RetailFlow', bn: 'রিটেইলফ্লো' },
  loadingApp: { en: 'Loading RetailFlow BD...', bn: 'রিটেইলফ্লো বিডি লোড হচ্ছে...' },
  signOut: { en: 'Sign out', bn: 'লগ আউট' },
  save: { en: 'Save', bn: 'সংরক্ষণ করুন' },
  cancel: { en: 'Cancel', bn: 'বাতিল' },
  close: { en: 'Close', bn: 'বন্ধ করুন' },
  edit: { en: 'Edit', bn: 'সম্পাদনা' },
  clear: { en: 'Clear', bn: 'মুছুন' },
  refresh: { en: 'Refresh data', bn: 'তথ্য রিফ্রেশ করুন' },
  toggleTheme: { en: 'Toggle color theme', bn: 'থিম পরিবর্তন করুন' },
  dismiss: { en: 'Dismiss', bn: 'বাতিল' },
  search: { en: 'Search', bn: 'খুঁজুন' },
  actions: { en: 'Actions', bn: 'পদক্ষেপ' },
  status: { en: 'Status', bn: 'অবস্থা' },
  date: { en: 'Date', bn: 'তারিখ' },
  total: { en: 'Total', bn: 'মোট' },
  subtotal: { en: 'Subtotal', bn: 'উপ-মোট' },
  discount: { en: 'Discount', bn: 'ছাড়' },
  vat: { en: 'VAT', bn: 'ভ্যাট' },
  due: { en: 'Due', bn: 'বাকি' },
  paid: { en: 'Paid', bn: 'পরিশোধিত' },
  qty: { en: 'Qty', bn: 'পরিমাণ' },
  phone: { en: 'Phone', bn: 'মোবাইল' },
  address: { en: 'Address', bn: 'ঠিকানা' },
  note: { en: 'Note', bn: 'নোট' },
  more: { en: 'More', bn: 'আরও' },
  all: { en: 'All', bn: 'সব' },
  open: { en: 'Open', bn: 'খোলা' },
  closed: { en: 'Closed', bn: 'বন্ধ' },

  // Navigation
  navDashboard: { en: 'Overview', bn: 'ওভারভিউ' },
  navPos: { en: 'POS Terminal', bn: 'পিওএস বিক্রয়' },
  navShifts: { en: 'Shifts & Returns', bn: 'শিফট ও রিটার্ন' },
  navInventory: { en: 'Inventory', bn: 'পণ্য ও স্টক' },
  navOrders: { en: 'Orders & Couriers', bn: 'অর্ডার ও কুরিয়ার' },
  navCustomers: { en: 'Bakir Khata & CRM', bn: 'বাকির খাতা ও ক্রেতা' },
  navSuppliers: { en: 'Suppliers & POs', bn: 'সরবরাহকারী ও ক্রয়' },
  navAccounting: { en: 'Accounting', bn: 'হিসাবরক্ষণ' },
  navAi: { en: 'AI Intelligence', bn: 'এআই বিশ্লেষণ' },
  navSettings: { en: 'Settings', bn: 'সেটিংস' },

  // AuthGate
  authHeroTitle: {
    en: 'Modern retail operations built for Bangladesh.',
    bn: 'বাংলাদেশের ব্যবসার জন্য আধুনিক রিটেইল ও পিওএস সমাধান।',
  },
  authHeroDesc: {
    en: 'Multi-branch POS, batch/FEFO & IMEI inventory, balanced double-entry accounting, Digital Bakir Khata, bKash/Nagad/Rocket tracking, Pathao/Steadfast/RedX orders, and AI business insights in one workspace.',
    bn: 'একাধিক শাখার পিওএস, ব্যাচ/মেয়াদ ও আইএমইআই স্টক, ডাবল-এন্ট্রি হিসাব, ডিজিটাল বাকির খাতা, বিকাশ/নগদ/রকেট হিসাব, পাঠাও/স্টেডফাস্ট/রেডএক্স অর্ডার এবং এআই বিশ্লেষণ — সবকিছু এক জায়গায়।',
  },
  featBooksTitle: { en: 'Double-entry books', bn: 'ডাবল-এন্ট্রি হিসাব' },
  featBooksDesc: { en: 'Trial balance, P&L & VAT', bn: 'ট্রায়াল ব্যালেন্স, লাভ-ক্ষতি ও ভ্যাট' },
  featPayTitle: { en: 'Local payments & COD', bn: 'দেশীয় পেমেন্ট ও সিওডি' },
  featPayDesc: { en: 'Split pay, baki & couriers', bn: 'স্প্লিট পে, বাকি ও কুরিয়ার' },
  featInvTitle: { en: 'Multi-industry SKUs', bn: 'সব ধরনের ব্যবসার জন্য' },
  featInvDesc: { en: 'Grocery, pharmacy, tech, apparel', bn: 'মুদি, ফার্মেসি, ইলেকট্রনিক্স, পোশাক' },
  featReceiptTitle: { en: 'Thermal & Bangla', bn: 'থার্মাল ও বাংলা রসিদ' },
  featReceiptDesc: { en: '58mm, 80mm & A4 BIN receipts', bn: '৫৮মিমি, ৮০মিমি ও এ৪ বিআইএন রসিদ' },
  signInTitle: { en: 'Sign in to RetailFlow BD', bn: 'রিটেইলফ্লো বিডিতে লগ ইন করুন' },
  signInSub: {
    en: 'Use your Google account to access your isolated multi-branch store database.',
    bn: 'আপনার দোকানের নিরাপদ ক্লাউড ডাটাবেসে প্রবেশ করতে গুগল অ্যাকাউন্ট দিয়ে লগ ইন করুন।',
  },
  continueGoogle: { en: 'Continue with Google', bn: 'গুগল দিয়ে এগিয়ে যান' },
  connecting: { en: 'Connecting...', bn: 'সংযোগ হচ্ছে...' },
  authFooter: {
    en: 'Every business workspace is strictly isolated in Cloud Firestore with immutable journal entries and audit logs.',
    bn: 'প্রতিটি প্রতিষ্ঠানের তথ্য ক্লাউড ফায়ারস্টোরে সম্পূর্ণ আলাদা ও নিরাপদভাবে সংরক্ষিত থাকে।',
  },
  createBizTitle: { en: 'Create your business', bn: 'আপনার ব্যবসা চালু করুন' },
  signedInAs: { en: 'Signed in as', bn: 'লগ ইন করা অ্যাকাউন্ট:' },
  bizNameLabel: { en: 'Business / Store Name *', bn: 'ব্যবসা বা দোকানের নাম *' },
  bizNamePlaceholder: { en: 'e.g., Padma Super Shop', bn: 'যেমন: পদ্মা সুপার শপ' },
  primaryBranch: { en: 'Primary Branch', bn: 'প্রধান শাখা' },
  binTaxId: { en: 'BIN / Tax ID (Optional)', bn: 'বিআইএন / ট্যাক্স আইডি (ঐচ্ছিক)' },
  defaultVat: { en: 'Default VAT %', bn: 'ডিফল্ট ভ্যাট %' },
  defaultInvoiceLang: { en: 'Default Invoice Language', bn: 'ডিফল্ট রসিদের ভাষা' },
  settingUp: { en: 'Setting up workspace...', bn: 'ওয়ার্কস্পেস তৈরি হচ্ছে...' },
  launchBtn: { en: 'Launch RetailFlow BD', bn: 'রিটেইলফ্লো বিডি শুরু করুন' },

  // Dashboard
  dashTitle: { en: 'Business Overview', bn: 'ব্যবসার সারসংক্ষেপ' },
  dashSubtitle: { en: 'Live financial, stock & checkout metrics', bn: 'বিক্রয়, লাভ, স্টক ও বাকির লাইভ হিসাব' },
  loadSampleData: { en: 'Load sample BD store data', bn: 'নমুনা দোকানের তথ্য লোড করুন' },
  openPos: { en: 'Open POS Terminal', bn: 'পিওএস চালু করুন' },
  quickActions: { en: 'Quick Actions', bn: 'দ্রুত কাজ' },
  qaNewSale: { en: 'New Sale', bn: 'নতুন বিক্রয়' },
  qaAddProduct: { en: 'Add Product', bn: 'পণ্য যোগ করুন' },
  qaCollectDue: { en: 'Collect Due', bn: 'বাকি আদায়' },
  qaNewOrder: { en: 'New Order', bn: 'নতুন অর্ডার' },
  kpiNetSales: { en: 'Net Sales', bn: 'মোট বিক্রয়' },
  kpiInvoices: { en: 'invoices recorded', bn: 'টি ইনভয়েস' },
  kpiGrossProfit: { en: 'Gross Profit', bn: 'মোট লাভ' },
  kpiMargin: { en: 'Margin', bn: 'মার্জিন' },
  kpiReceivable: { en: 'Bakir Khata (Receivable)', bn: 'মোট বাকি (পাওনা)' },
  kpiCustomersDue: { en: 'customers with due', bn: 'জন ক্রেতার বাকি আছে' },
  kpiStockVal: { en: 'Stock Valuation (Cost)', bn: 'স্টকের ক্রয়মূল্য' },
  kpiLowStock: { en: 'low stock', bn: 'টি কম স্টক' },
  kpiExpiringSoon: { en: 'expiring soon', bn: 'টি মেয়াদ শেষের পথে' },
  emptyDashTitle: { en: 'Your workspace is ready', bn: 'আপনার দোকান প্রস্তুত' },
  emptyDashDesc: {
    en: 'Add your own SKUs in Inventory, or load a starter Bangladesh retail catalog (Grocery, Pharmacy, Electronics/IMEI, Clothing, Hardware) to test POS, Bakir Khata, and double-entry books immediately.',
    bn: 'ইনভেন্টরিতে নিজের পণ্য যোগ করুন, অথবা দ্রুত পরীক্ষা করতে বাংলাদেশি দোকানের নমুনা পণ্য (মুদি, ফার্মেসি, ইলেকট্রনিক্স, পোশাক, হার্ডওয়্যার) লোড করুন।',
  },
  addFirstProduct: { en: 'Add first product', bn: 'প্রথম পণ্য যোগ করুন' },
  salesTrendTitle: { en: 'Sales Revenue Trend (BDT)', bn: 'বিক্রয়ের ধারা (টাকা)' },
  tbVariance: { en: 'TB Variance', bn: 'ট্রায়াল ব্যালেন্স পার্থক্য' },
  paymentMixTitle: { en: 'Payment Channel Mix', bn: 'পেমেন্ট মাধ্যম বিভাজন' },
  watchlistTitle: { en: 'Stock & Expiry Watchlist', bn: 'কম স্টক ও মেয়াদ সতর্কতা' },
  manageInventory: { en: 'Manage inventory', bn: 'স্টক দেখুন' },
  expired: { en: 'Expired', bn: 'মেয়াদোত্তীর্ণ' },
  noStockAlerts: { en: 'No low-stock or near-expiry alerts.', bn: 'কম স্টক বা মেয়াদোত্তীর্ণ কোনো পণ্য নেই।' },
  recentInvoicesTitle: { en: 'Recent Sales Invoices', bn: 'সাম্প্রতিক বিক্রয় রসিদ' },
  shiftsAndReturnsLink: { en: 'Shifts & returns', bn: 'শিফট ও রিটার্ন' },
  noSalesYet: {
    en: 'No sales yet. Open POS Terminal to ring up the first bill.',
    bn: 'এখনো কোনো বিক্রয় হয়নি। প্রথম বিল করতে পিওএস চালু করুন।',
  },
  noChartDataYet: {
    en: 'Complete your first POS checkout to chart daily revenue.',
    bn: 'দৈনিক বিক্রয়ের গ্রাফ দেখতে প্রথম বিল সম্পন্ন করুন।',
  },
  noPaymentMixYet: {
    en: 'Cash, bKash, Nagad, Rocket & Baki split appears here.',
    bn: 'ক্যাশ, বিকাশ, নগদ, রকেট ও বাকির হিসাব এখানে দেখা যাবে।',
  },

  // POS
  posTitle: { en: 'POS Terminal', bn: 'পিওএস বিক্রয় কাউন্টার' },
  posHint: {
    en: 'F2 Search/Scan · F4 Hold · F9 Pay · Weighted barcodes supported',
    bn: 'F2 খুঁজুন/স্ক্যান · F4 হোল্ড · F9 পেমেন্ট · ওজনভিত্তিক বারকোড সমর্থিত',
  },
  shiftOpenLabel: { en: 'Shift open', bn: 'শিফট চালু' },
  noShiftOpen: { en: 'No shift open', bn: 'কোনো শিফট চালু নেই' },
  offlineMode: { en: 'Offline mode', bn: 'অফলাইন মোড' },
  customerDisplay: { en: 'Customer Display', bn: 'ক্রেতা স্ক্রিন' },
  openTickets: { en: 'Open Tickets', bn: 'হোল্ড করা বিল' },
  posSearchPlaceholder: {
    en: 'Search name, SKU, scan barcode, weighted PLU, or IMEI...',
    bn: 'পণ্যের নাম, কোড, বারকোড বা আইএমইআই লিখে খুঁজুন...',
  },
  currentBill: { en: 'Current Bill', bn: 'বর্তমান বিল' },
  walkIn: { en: 'Walk-in Customer (No credit)', bn: 'সাধারণ ক্রেতা (নগদ)' },
  orderDiscountPct: { en: 'Order Discount %', bn: 'বিল ছাড় %' },
  discountsLabel: { en: 'Discounts', bn: 'মোট ছাড়' },
  holdBtn: { en: 'Hold', bn: 'হোল্ড' },
  chargeBtn: { en: 'Charge (F9)', bn: 'পেমেন্ট নিন (F9)' },
  emptyCart: {
    en: 'Select products or scan a barcode to start a sale.',
    bn: 'বিল শুরু করতে পণ্য নির্বাচন করুন বা বারকোড স্ক্যান করুন।',
  },
  noMatchingProducts: {
    en: 'No matching products found. Load sample data from Dashboard or add SKUs in Inventory.',
    bn: 'কোনো পণ্য পাওয়া যায়নি। ওভারভিউ থেকে নমুনা তথ্য লোড করুন অথবা ইনভেন্টরিতে পণ্য যোগ করুন।',
  },
  splitPayTitle: { en: 'Split / Credit Payment', bn: 'পেমেন্ট ও বাকি হিসাব' },
  grandTotal: { en: 'Grand Total', bn: 'সর্বমোট বিল' },
  exactAmount: { en: 'Exact', bn: 'সঠিক টাকা' },
  addPaymentMethod: { en: '+ Add another payment method (Split Pay)', bn: '+ অন্য পেমেন্ট মাধ্যম যোগ করুন' },
  postedToBaki: { en: 'Posted to Bakir Khata (Due)', bn: 'বাকির খাতায় যোগ হবে' },
  changeDue: { en: 'Change Due', bn: 'ফেরত দিতে হবে' },
  processing: { en: 'Processing...', bn: 'সম্পন্ন হচ্ছে...' },
  completeAndPrint: { en: 'Complete Sale & Print', bn: 'বিল সম্পন্ন ও প্রিন্ট' },
  heldTicketsTitle: { en: 'Open / Suspended Tickets', bn: 'হোল্ড করা বিলসমূহ' },
  resume: { en: 'Resume', bn: 'চালু করুন' },
  noHeldTickets: { en: 'No held tickets.', bn: 'কোনো হোল্ড করা বিল নেই।' },
  amountPayable: { en: 'Amount Payable', bn: 'প্রদেয় মোট' },
  welcomeDisplay: {
    en: 'Welcome! Items will appear here as scanned.',
    bn: 'স্বাগতম! পণ্য স্ক্যান করলে এখানে দেখা যাবে।',
  },

  // Shifts
  shiftsTitle: { en: 'Cashier Shifts & Returns', bn: 'ক্যাশিয়ার শিফট ও রিটার্ন' },
  shiftsSubtitle: {
    en: 'Opening float, cash drawer reconciliation, invoice reprints, and balanced refund reversals',
    bn: 'শুরুর ক্যাশ, ড্রয়ার হিসাব মেলানো, রসিদ পুনঃমুদ্রণ এবং রিফান্ড ব্যবস্থাপনা',
  },
  noOpenShiftTitle: { en: 'No open cashier shift', bn: 'কোনো শিফট চালু নেই' },
  noOpenShiftDesc: {
    en: 'Start a shift with the opening drawer cash so POS sales reconcile automatically.',
    bn: 'ড্রয়ারের শুরুর ক্যাশ দিয়ে শিফট চালু করুন যাতে বিক্রয়ের হিসাব সহজে মেলানো যায়।',
  },
  openingFloat: { en: 'Opening Float (৳)', bn: 'শুরুর ক্যাশ (৳)' },
  openShiftBtn: { en: 'Open Shift', bn: 'শিফট শুরু করুন' },
  openingCash: { en: 'Opening Cash', bn: 'শুরুর ক্যাশ' },
  cashInOut: { en: 'Cash In / Out', bn: 'ক্যাশ জমা / খরচ' },
  expectedCash: { en: 'Expected Drawer Cash', bn: 'হিসাবমতে ড্রয়ারে ক্যাশ' },
  cashier: { en: 'Cashier', bn: 'ক্যাশিয়ার' },
  cashInBtn: { en: 'Cash In', bn: 'ক্যাশ জমা' },
  cashOutBtn: { en: 'Cash Out', bn: 'ক্যাশ খরচ' },
  closeShiftBtn: { en: 'Close Shift', bn: 'শিফট বন্ধ করুন' },
  salesHistoryTitle: { en: 'Sales History & Returns', bn: 'বিক্রয়ের তালিকা ও রিটার্ন' },
  invoiceCol: { en: 'Invoice', bn: 'ইনভয়েস' },
  customerCol: { en: 'Customer', bn: 'ক্রেতা' },
  receiptBtn: { en: 'Receipt', bn: 'রসিদ' },
  refundBtn: { en: 'Refund', bn: 'রিফান্ড' },
  shiftLogTitle: { en: 'Shift Reconciliation Log', bn: 'পূর্ববর্তী শিফটের হিসাব' },
  expectedCol: { en: 'Expected', bn: 'প্রত্যাশিত' },
  countedCol: { en: 'Counted', bn: 'গণনাকৃত' },
  varianceCol: { en: 'Variance', bn: 'পার্থক্য' },
  processRefund: { en: 'Process Refund', bn: 'রিফান্ড সম্পন্ন করুন' },
  confirmRefund: { en: 'Confirm Refund', bn: 'রিফান্ড নিশ্চিত করুন' },
  restockCheckbox: {
    en: 'Return items back to sellable inventory (posts inventory reversal journal)',
    bn: 'পণ্য আবার বিক্রয়যোগ্য স্টকে ফেরত যোগ করুন',
  },

  // Inventory
  invTitle: { en: 'Products & Inventory', bn: 'পণ্য ও ইনভেন্টরি' },
  addProduct: { en: 'Add Product', bn: 'নতুন পণ্য যোগ করুন' },
  tabAllSkus: { en: 'All SKUs', bn: 'সকল পণ্য' },
  tabFefo: { en: 'Batch & Expiry (FEFO)', bn: 'ব্যাচ ও মেয়াদ (FEFO)' },
  tabSerials: { en: 'IMEI / Serials', bn: 'আইএমইআই / সিরিয়াল' },
  tabMovements: { en: 'Stock Ledger', bn: 'স্টক খাতা' },
  productCol: { en: 'Product', bn: 'পণ্য' },
  modeBatchCol: { en: 'Mode / Batch', bn: 'ধরন / ব্যাচ' },
  expiryCol: { en: 'Expiry', bn: 'মেয়াদ' },
  costCol: { en: 'Cost', bn: 'ক্রয়মূল্য' },
  priceCol: { en: 'Price', bn: 'বিক্রয়মূল্য' },
  onHandCol: { en: 'On Hand', bn: 'বর্তমান স্টক' },
  adjustBtn: { en: 'Adjust', bn: 'সংশোধন' },
  registerImei: { en: 'Register IMEI', bn: 'আইএমইআই যোগ করুন' },
  saveProduct: { en: 'Save Product', bn: 'পণ্য সংরক্ষণ করুন' },
  applyAdjustment: { en: 'Apply Adjustment', bn: 'সংশোধন কার্যকর করুন' },

  // Orders
  ordersTitle: { en: 'Orders & Couriers', bn: 'অর্ডার ও কুরিয়ার' },
  ordersSubtitle: {
    en: 'Unified Facebook, Instagram, Website & Phone orders · Stock reservation · Pathao, Steadfast & RedX COD tracking',
    bn: 'ফেসবুক, ইনস্টাগ্রাম, ওয়েবসাইট ও ফোনের অর্ডার · স্টক রিজার্ভ · পাঠাও, স্টেডফাস্ট ও রেডএক্স সিওডি ট্র্যাকিং',
  },
  newChannelOrder: { en: 'New Channel Order', bn: 'নতুন অর্ডার নিন' },
  estimateFee: { en: 'Estimate Fee', bn: 'চার্জ দেখুন' },
  createReserveOrder: { en: 'Create & Reserve Stock', bn: 'অর্ডার ও স্টক রিজার্ভ' },

  // Customers
  customersTitle: { en: 'Customers & Bakir Khata', bn: 'ক্রেতা ও ডিজিটাল বাকির খাতা' },
  addCustomer: { en: 'Add Customer', bn: 'নতুন ক্রেতা যোগ করুন' },
  callBtn: { en: 'Call', bn: 'কল করুন' },
  collectDueBtn: { en: 'Collect Due', bn: 'বাকি আদায়' },
  recentLedgerTitle: {
    en: 'Recent Ledger Activity (Customer & Supplier Dues)',
    bn: 'সাম্প্রতিক বাকি ও পরিশোধের হিসাব',
  },
  postReceiptJournal: { en: 'Post Receipt & Journal', bn: 'জমা ও হিসাব লিপিবদ্ধ করুন' },

  // Suppliers
  suppliersTitle: { en: 'Suppliers & Purchase Orders', bn: 'সরবরাহকারী ও ক্রয় আদেশ' },
  addSupplier: { en: '+ Add Supplier', bn: '+ সরবরাহকারী যোগ করুন' },
  newPo: { en: 'New PO', bn: 'নতুন ক্রয় আদেশ' },
  supplierDirTitle: { en: 'Supplier Directory', bn: 'সরবরাহকারীর তালিকা' },
  payDueBtn: { en: 'Pay Due', bn: 'পাওনা পরিশোধ' },
  poTableTitle: { en: 'Purchase Orders & Receiving', bn: 'ক্রয় আদেশ ও মালামাল গ্রহণ' },
  receiveStockBtn: { en: 'Receive Stock', bn: 'স্টক গ্রহণ করুন' },

  // Accounting
  accTitle: { en: 'Accounting & Reports', bn: 'হিসাবরক্ষণ ও রিপোর্ট' },
  recordExpenseBtn: { en: 'Record Expense / Journal', bn: 'খরচ / জার্নাল লিখুন' },
  tabStatements: { en: 'P&L & Balance Sheet', bn: 'লাভ-ক্ষতি ও ব্যালেন্স শিট' },
  tabTrial: { en: 'Trial Balance', bn: 'ট্রায়াল ব্যালেন্স' },
  tabJournals: { en: 'Journal Entries', bn: 'জার্নাল খাতা' },
  plTitle: { en: 'Profit & Loss Statement', bn: 'লাভ-ক্ষতি বিবরণী' },
  bsTitle: { en: 'Balance Sheet Summary', bn: 'ব্যালেন্স শিট সারসংক্ষেপ' },
  netProfitLabel: { en: 'Net Profit', bn: 'নিট লাভ' },
  postJournalBtn: { en: 'Post Journal', bn: 'জার্নাল সংরক্ষণ করুন' },

  // AI
  aiTitle: { en: 'AI Intelligence Hub', bn: 'এআই ব্যবসা বিশ্লেষণ' },
  aiSubtitle: {
    en: 'Read-only business analyst grounded in your live store metrics · Always requires human approval before creating POs',
    bn: 'আপনার লাইভ হিসাবের ভিত্তিতে স্মার্ট পরামর্শ · আপনার অনুমতি ছাড়া কখনো হিসাব পরিবর্তন করে না',
  },
  tabAiChat: { en: 'Business Assistant', bn: 'এআই সহায়ক' },
  tabAiForecast: { en: 'Demand & Reorder', bn: 'চাহিদা ও রি-অর্ডার' },
  tabAiOcr: { en: 'Invoice OCR', bn: 'চালান স্ক্যান (OCR)' },
  tabAiAnomalies: { en: 'Anomalies & Summary', bn: 'সতর্কতা ও সারসংক্ষেপ' },
  askBtn: { en: 'Ask', bn: 'জিজ্ঞেস করুন' },
  runForecastBtn: { en: 'Run Forecast', bn: 'বিশ্লেষণ চালান' },
  uploadInvoiceBtn: { en: 'Upload Invoice Image', bn: 'চালানের ছবি আপলোড' },
  generateReportBtn: { en: 'Generate Report', bn: 'রিপোর্ট তৈরি করুন' },

  // Settings
  settingsTitle: { en: 'Settings, Branches & Team', bn: 'সেটিংস, শাখা ও কর্মী' },
  orgProfileTitle: { en: 'Organization & Tax Profile', bn: 'প্রতিষ্ঠান ও ভ্যাট তথ্য' },
  saveProfileBtn: { en: 'Save Profile', bn: 'তথ্য সংরক্ষণ করুন' },
  planBackupTitle: { en: 'SaaS Plan, Backup & API', bn: 'প্ল্যান, ব্যাকআপ ও এপিআই' },
  exportBackupBtn: { en: 'Export JSON Backup', bn: 'JSON ব্যাকআপ ডাউনলোড' },
  branchesTitle: { en: 'Branches & Warehouses', bn: 'শাখা ও গোডাউন' },
  addBranchBtn: { en: 'Add Branch', bn: 'শাখা যোগ করুন' },
  employeesTitle: { en: 'Employees & Role Assignments', bn: 'কর্মী ও দায়িত্ব' },
  auditLogTitle: { en: 'Immutable Audit Trail', bn: 'অডিট লগ (ইতিহাস)' },

  // WhatsApp Digital Receipt
  waPhoneLabel: { en: 'Customer WhatsApp Number', bn: 'ক্রেতার হোয়াটসঅ্যাপ নম্বর' },
  waPhonePlaceholder: { en: '017XXXXXXXX or +8801...', bn: '০১৭XXXXXXXX বা +8801...' },
  waAutoSend: { en: 'Auto-send receipt on WhatsApp', bn: 'রসিদ স্বয়ংক্রিয়ভাবে হোয়াটসঅ্যাপে পাঠান' },
  waInvalidPhone: { en: 'Enter a valid mobile number (e.g., 01712345678)', bn: 'সঠিক মোবাইল নম্বর দিন (যেমন: ০১৭১২৩৪৫৬৭৮)' },
  waSending: { en: 'Sending receipt to WhatsApp...', bn: 'হোয়াটসঅ্যাপে রসিদ পাঠানো হচ্ছে...' },
  waSentOk: { en: 'Receipt sent to WhatsApp', bn: 'রসিদ হোয়াটসঅ্যাপে পাঠানো হয়েছে' },
  waNotConfigured: {
    en: 'Auto-send API not connected yet — open WhatsApp below to send instantly.',
    bn: 'স্বয়ংক্রিয় API এখনো সংযুক্ত নয় — নিচের বাটনে ক্লিক করে সাথে সাথে হোয়াটসঅ্যাপে পাঠান।',
  },
  waOpenBtn: { en: 'Open WhatsApp', bn: 'হোয়াটসঅ্যাপে পাঠান' },
  waSendApiBtn: { en: 'Send via API', bn: 'সরাসরি পাঠান' },
  waCopyBtn: { en: 'Copy Text', bn: 'কপি করুন' },
  waCopied: { en: 'Copied!', bn: 'কপি হয়েছে!' },
  waSettingsTitle: { en: 'WhatsApp Auto-Receipt Delivery', bn: 'হোয়াটসঅ্যাপ স্বয়ংক্রিয় রসিদ' },
  waStatusConnected: { en: 'Live Cloud API Connected', bn: 'লাইভ ক্লাউড API সংযুক্ত' },
  waStatusManual: { en: 'One-Click Fallback Mode', bn: 'ওয়ান-ক্লিক মোড (API সংযুক্ত নয়)' },

  // PWA Install & Offline
  installApp: { en: 'Install App', bn: 'অ্যাপ ইনস্টল' },
  installAppIos: { en: 'Install on iOS', bn: 'আইফোনে ইনস্টল' },
  installGuideTitle: { en: 'Install RetailFlow BD', bn: 'অ্যাপ হিসেবে ইনস্টল করুন' },
  offlineBanner: {
    en: 'Offline Mode — Cached data active. POS bills queue safely.',
    bn: 'অফলাইন মোড — ক্যাশড ডাটা চালু আছে। বিল নিরাপদে জমা থাকবে।',
  },
  appInstallCardTitle: { en: 'Install Mobile & Desktop App', bn: 'মোবাইল ও কম্পিউটার অ্যাপ' },
  appInstallCardDesc: {
    en: 'Install RetailFlow BD to your phone home screen or desktop for full-screen standalone mode and fast offline caching.',
    bn: 'ফুল-স্ক্রিন ও দ্রুত অফলাইন ব্যবহারের জন্য RetailFlow BD সরাসরি ফোন বা কম্পিউটারে অ্যাপ হিসেবে ইনস্টল করুন।',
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
