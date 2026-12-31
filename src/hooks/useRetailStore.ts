import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  deleteDoc,
  writeBatch,
  Timestamp,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
  testConnection,
  generateId,
} from '../lib/firebase';
import {
  DEFAULT_CHART_OF_ACCOUNTS,
  PaymentMethod,
  JournalLine,
  aggregateQtyByProduct,
  assertBalancedJournal,
  buildDuePaymentJournalLines,
  buildPurchaseReceiveJournalLines,
  buildReturnJournalLines,
  buildSaleJournalLines,
  computeWeightedAverageCost,
  isExpiredDate,
  roundMoney,
} from '../lib/retailEngine';
import { SAMPLE_CUSTOMERS, SAMPLE_PRODUCTS, SAMPLE_SUPPLIERS } from '../lib/sampleData';
import {
  Account,
  AuditLog,
  Branch,
  Customer,
  JournalEntry,
  LedgerEntry,
  Member,
  Order,
  Product,
  PurchaseOrder,
  PurchaseOrderItem,
  Sale,
  SaleReturn,
  SerialItem,
  Shift,
  StockMovement,
  Supplier,
  Tenant,
  Ticket,
  UserProfile,
} from '../types/retail';

export interface OfflineQueuedSale {
  idempotencyKey: string;
  createdAtIso: string;
  payload: CompleteSaleParams;
}

export interface CompleteSaleParams {
  idempotencyKey?: string;
  branchId: string;
  shiftId: string;
  customerId: string;
  customerName: string;
  items: Sale['items'];
  subtotal: number;
  discountTotal: number;
  vatTotal: number;
  grandTotal: number;
  cogsTotal: number;
  payments: Array<{ method: PaymentMethod; amount: number; reference: string }>;
  paidTotal: number;
  dueTotal: number;
  discountApprovedBy?: string;
  note?: string;
}

const OFFLINE_QUEUE_KEY = 'retailflow_bd_offline_queue_v1';

function readOfflineQueue(): OfflineQueuedSale[] {
  try {
    const raw = localStorage.getItem(OFFLINE_QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveOfflineQueue(items: OfflineQueuedSale[]) {
  try {
    localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors
  }
}

export function useRetailStore() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [tenant, setTenant] = useState<Tenant | null>(null);
  const [member, setMember] = useState<Member | null>(null);
  const [loadingData, setLoadingData] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [offlineQueue, setOfflineQueue] = useState<OfflineQueuedSale[]>(() => readOfflineQueue());

  const [branches, setBranches] = useState<Branch[]>([]);
  const [activeBranchId, setActiveBranchId] = useState<string>('');
  const [members, setMembers] = useState<Member[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [serials, setSerials] = useState<SerialItem[]>([]);
  const [stockMovements, setStockMovements] = useState<StockMovement[]>([]);
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [returns, setReturns] = useState<SaleReturn[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [ledgerEntries, setLedgerEntries] = useState<LedgerEntry[]>([]);
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrder[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [journals, setJournals] = useState<JournalEntry[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);

  useEffect(() => {
    void testConnection();
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (!firebaseUser) {
        setUserProfile(null);
        setTenant(null);
        setMember(null);
        setMembers([]);
        setBranches([]);
        setActiveBranchId('');
        setProducts([]);
        setSerials([]);
        setStockMovements([]);
        setShifts([]);
        setSales([]);
        setTickets([]);
        setReturns([]);
        setCustomers([]);
        setSuppliers([]);
        setLedgerEntries([]);
        setPurchaseOrders([]);
        setOrders([]);
        setAccounts([]);
        setJournals([]);
        setAuditLogs([]);
        setErrorBanner(null);
      }
    });
    return unsub;
  }, []);

  const loadTenantData = useCallback(async (tenantId: string, uid: string) => {
    setLoadingData(true);
    setErrorBanner(null);
    const base = `tenants/${tenantId}`;
    try {
      const [
        tenantSnap,
        memberSnap,
        branchSnap,
        membersSnap,
        prodSnap,
        serialSnap,
        moveSnap,
        shiftSnap,
        saleSnap,
        ticketSnap,
        retSnap,
        custSnap,
        suppSnap,
        ledSnap,
        poSnap,
        orderSnap,
        accSnap,
        journSnap,
      ] = await Promise.all([
        getDoc(doc(db, 'tenants', tenantId)),
        getDoc(doc(db, base, 'members', uid)),
        getDocs(query(collection(db, base, 'branches'), limit(50))),
        getDocs(query(collection(db, base, 'members'), limit(50))),
        getDocs(query(collection(db, base, 'products'), limit(200))),
        getDocs(query(collection(db, base, 'serials'), limit(200))),
        getDocs(query(collection(db, base, 'stockMovements'), orderBy('createdAt', 'desc'), limit(100))),
        getDocs(query(collection(db, base, 'shifts'), orderBy('openedAt', 'desc'), limit(40))),
        getDocs(query(collection(db, base, 'sales'), orderBy('createdAt', 'desc'), limit(150))),
        getDocs(query(collection(db, base, 'tickets'), limit(50))),
        getDocs(query(collection(db, base, 'returns'), orderBy('createdAt', 'desc'), limit(80))),
        getDocs(query(collection(db, base, 'customers'), limit(150))),
        getDocs(query(collection(db, base, 'suppliers'), limit(100))),
        getDocs(query(collection(db, base, 'ledgerEntries'), orderBy('createdAt', 'desc'), limit(120))),
        getDocs(query(collection(db, base, 'purchaseOrders'), orderBy('createdAt', 'desc'), limit(80))),
        getDocs(query(collection(db, base, 'orders'), orderBy('createdAt', 'desc'), limit(100))),
        getDocs(query(collection(db, base, 'accounts'), limit(60))),
        getDocs(query(collection(db, base, 'journalEntries'), orderBy('postedAt', 'desc'), limit(150))),
      ]);

      if (tenantSnap.exists()) {
        setTenant({ id: tenantSnap.id, ...(tenantSnap.data() as Omit<Tenant, 'id'>) });
      }
      if (memberSnap.exists()) {
        const m = { id: memberSnap.id, ...(memberSnap.data() as Omit<Member, 'id'>) };
        setMember(m);
        if (m.role === 'owner' || m.role === 'manager') {
          try {
            const logSnap = await getDocs(query(collection(db, base, 'auditLogs'), orderBy('createdAt', 'desc'), limit(80)));
            setAuditLogs(logSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AuditLog, 'id'>) })));
          } catch {
            // Non-blocking audit log read
          }
        } else {
          setAuditLogs([]);
        }
      }

      const loadedBranches = branchSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Branch, 'id'>) }));
      setBranches(loadedBranches);
      setActiveBranchId((prev) => prev && loadedBranches.some((b) => b.id === prev) ? prev : loadedBranches[0]?.id || '');

      setMembers(membersSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Member, 'id'>) })));
      setProducts(prodSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Product, 'id'>) })));
      setSerials(serialSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SerialItem, 'id'>) })));
      setStockMovements(moveSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StockMovement, 'id'>) })));
      setShifts(shiftSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Shift, 'id'>) })));
      setSales(saleSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Sale, 'id'>) })));
      setTickets(ticketSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Ticket, 'id'>) })));
      setReturns(retSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SaleReturn, 'id'>) })));
      setCustomers(custSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Customer, 'id'>) })));
      setSuppliers(suppSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Supplier, 'id'>) })));
      setLedgerEntries(ledSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<LedgerEntry, 'id'>) })));
      setPurchaseOrders(poSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PurchaseOrder, 'id'>) })));
      setOrders(orderSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Order, 'id'>) })));
      setAccounts(accSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Account, 'id'>) })));
      setJournals(journSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<JournalEntry, 'id'>) })));
    } catch (error) {
      setErrorBanner(error instanceof Error ? error.message : 'Failed to load store data.');
      handleFirestoreError(error, OperationType.LIST, base);
    } finally {
      setLoadingData(false);
    }
  }, []);

  const activeTenantIdRef = useRef<string | null>(null);
  const autoSyncAttemptedRef = useRef<string>('');

  // Keep user profile synced in real time (supports switching workspaces across devices)
  useEffect(() => {
    if (!authReady || !user) return;
    const unsubProfile = onSnapshot(
      doc(db, 'users', user.uid),
      (profileSnap) => {
        if (profileSnap.exists()) {
          const prof = profileSnap.data() as UserProfile;
          setUserProfile(prof);
        } else {
          setUserProfile(null);
        }
      },
      (error) => {
        console.warn('Profile sync warning:', error.message);
      }
    );
    return () => unsubProfile();
  }, [authReady, user]);

  // Real-time Firestore listeners so Web App and Android APK stay interconnected & synced automatically
  useEffect(() => {
    const tenantId = userProfile?.activeTenantId;
    if (!authReady || !user || !tenantId) {
      activeTenantIdRef.current = null;
      return;
    }

    const base = `tenants/${tenantId}`;
    activeTenantIdRef.current = tenantId;
    setLoadingData(true);
    setErrorBanner(null);

    const pendingKeys = new Set([
      'tenant',
      'member',
      'branches',
      'products',
      'sales',
      'customers',
      'orders',
      'shifts',
    ]);
    const markReady = (key: string) => {
      if (pendingKeys.delete(key) && pendingKeys.size === 0) {
        setLoadingData(false);
      }
    };
    const handleSyncError = (key: string) => (error: Error) => {
      markReady(key);
      console.warn(`Live sync warning (${key}):`, error.message);
      if (navigator.onLine && error.message.toLowerCase().includes('permission')) {
        setErrorBanner(error.message);
      }
    };

    const unsubs: Array<() => void> = [];
    let auditLoadedForRole = false;

    unsubs.push(
      onSnapshot(
        doc(db, 'tenants', tenantId),
        (snap) => {
          if (snap.exists()) {
            setTenant({ id: snap.id, ...(snap.data() as Omit<Tenant, 'id'>) });
          }
          markReady('tenant');
        },
        handleSyncError('tenant')
      )
    );

    unsubs.push(
      onSnapshot(
        doc(db, base, 'members', user.uid),
        (snap) => {
          if (snap.exists()) {
            const m = { id: snap.id, ...(snap.data() as Omit<Member, 'id'>) };
            setMember(m);
            if ((m.role === 'owner' || m.role === 'manager') && !auditLoadedForRole) {
              auditLoadedForRole = true;
              void getDocs(query(collection(db, base, 'auditLogs'), orderBy('createdAt', 'desc'), limit(80)))
                .then((logSnap) => {
                  if (activeTenantIdRef.current === tenantId) {
                    setAuditLogs(logSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AuditLog, 'id'>) })));
                  }
                })
                .catch(() => {
                  // Non-blocking audit log read
                });
            } else if (m.role !== 'owner' && m.role !== 'manager') {
              setAuditLogs([]);
            }
          }
          markReady('member');
        },
        handleSyncError('member')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, base, 'branches'), limit(50)),
        (snap) => {
          const loadedBranches = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Branch, 'id'>) }));
          setBranches(loadedBranches);
          setActiveBranchId((prev) => (prev && loadedBranches.some((b) => b.id === prev) ? prev : loadedBranches[0]?.id || ''));
          markReady('branches');
        },
        handleSyncError('branches')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, base, 'members'), limit(50)),
        (snap) => setMembers(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Member, 'id'>) }))),
        handleSyncError('members')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, base, 'products'), limit(200)),
        (snap) => {
          setProducts(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Product, 'id'>) })));
          markReady('products');
        },
        handleSyncError('products')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, base, 'serials'), limit(200)),
        (snap) => setSerials(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SerialItem, 'id'>) }))),
        handleSyncError('serials')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, base, 'stockMovements'), orderBy('createdAt', 'desc'), limit(100)),
        (snap) => setStockMovements(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StockMovement, 'id'>) }))),
        handleSyncError('stockMovements')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, base, 'shifts'), orderBy('openedAt', 'desc'), limit(40)),
        (snap) => {
          setShifts(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Shift, 'id'>) })));
          markReady('shifts');
        },
        handleSyncError('shifts')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, base, 'sales'), orderBy('createdAt', 'desc'), limit(150)),
        (snap) => {
          setSales(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Sale, 'id'>) })));
          markReady('sales');
        },
        handleSyncError('sales')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, base, 'tickets'), limit(50)),
        (snap) => setTickets(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Ticket, 'id'>) }))),
        handleSyncError('tickets')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, base, 'returns'), orderBy('createdAt', 'desc'), limit(80)),
        (snap) => setReturns(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SaleReturn, 'id'>) }))),
        handleSyncError('returns')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, base, 'customers'), limit(150)),
        (snap) => {
          setCustomers(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Customer, 'id'>) })));
          markReady('customers');
        },
        handleSyncError('customers')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, base, 'suppliers'), limit(100)),
        (snap) => setSuppliers(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Supplier, 'id'>) }))),
        handleSyncError('suppliers')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, base, 'ledgerEntries'), orderBy('createdAt', 'desc'), limit(120)),
        (snap) => setLedgerEntries(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<LedgerEntry, 'id'>) }))),
        handleSyncError('ledgerEntries')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, base, 'purchaseOrders'), orderBy('createdAt', 'desc'), limit(80)),
        (snap) => setPurchaseOrders(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PurchaseOrder, 'id'>) }))),
        handleSyncError('purchaseOrders')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, base, 'orders'), orderBy('createdAt', 'desc'), limit(100)),
        (snap) => {
          setOrders(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Order, 'id'>) })));
          markReady('orders');
        },
        handleSyncError('orders')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, base, 'accounts'), limit(60)),
        (snap) => setAccounts(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Account, 'id'>) }))),
        handleSyncError('accounts')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, base, 'journalEntries'), orderBy('postedAt', 'desc'), limit(150)),
        (snap) => setJournals(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<JournalEntry, 'id'>) }))),
        handleSyncError('journalEntries')
      )
    );

    const safetyTimer = window.setTimeout(() => setLoadingData(false), 6000);

    return () => {
      window.clearTimeout(safetyTimer);
      unsubs.forEach((unsub) => unsub());
    };
  }, [authReady, user, userProfile?.activeTenantId]);

  const signInWithGoogle = useCallback(async () => {
    setErrorBanner(null);
    await signInWithPopup(auth, googleProvider);
  }, []);

  const logout = useCallback(async () => {
    await signOut(auth);
  }, []);

  const createWorkspace = useCallback(async (input: {
    businessName: string;
    branchName: string;
    binNumber: string;
    phone: string;
    address: string;
    vatDefaultRate: number;
    language: 'en' | 'bn';
  }) => {
    if (!user) throw new Error('Please sign in first.');
    const tenantId = generateId('ten');
    const branchId = generateId('br');
    const now = serverTimestamp();

    const batch = writeBatch(db);
    batch.set(doc(db, 'tenants', tenantId), {
      name: input.businessName.trim().slice(0, 120),
      ownerUid: user.uid,
      binNumber: input.binNumber.trim().slice(0, 64),
      phone: input.phone.trim().slice(0, 40),
      address: input.address.trim().slice(0, 240),
      currency: 'BDT',
      language: input.language,
      vatDefaultRate: Math.max(0, Math.min(100, Number(input.vatDefaultRate) || 0)),
      planId: 'growth',
      status: 'active',
      maxBranches: 10,
      maxUsers: 25,
      seeded: false,
      createdAt: now,
      updatedAt: now,
    });

    batch.set(doc(db, 'tenants', tenantId, 'members', user.uid), {
      uid: user.uid,
      email: user.email || '',
      displayName: (user.displayName || user.email || 'Owner').slice(0, 120),
      role: 'owner',
      branchId,
      active: true,
      salesTarget: 0,
      commissionRate: 0,
      createdAt: now,
      updatedAt: now,
    });

    batch.set(doc(db, 'tenants', tenantId, 'branches', branchId), {
      name: input.branchName.trim().slice(0, 120) || 'Main Branch',
      code: 'MAIN-01',
      address: input.address.trim().slice(0, 240),
      phone: input.phone.trim().slice(0, 40),
      receiptHeader: input.businessName.trim().slice(0, 240),
      receiptFooter: 'Thank you for shopping with us! ধন্যবাদ, আবার আসবেন।',
      active: true,
      createdAt: now,
      updatedAt: now,
    });

    for (const acc of DEFAULT_CHART_OF_ACCOUNTS) {
      batch.set(doc(db, 'tenants', tenantId, 'accounts', `acc_${acc.code}`), {
        code: acc.code,
        name: acc.name,
        type: acc.type,
        balance: 0,
        isSystem: true,
        createdAt: now,
        updatedAt: now,
      });
    }

    const userRef = doc(db, 'users', user.uid);
    const existingUserSnap = await getDoc(userRef);
    const displayName = (user.displayName || user.email || 'Owner').slice(0, 120);
    if (existingUserSnap.exists()) {
      batch.update(userRef, {
        displayName,
        activeTenantId: tenantId,
        updatedAt: now,
      });
    } else {
      batch.set(userRef, {
        uid: user.uid,
        email: user.email || '',
        displayName,
        activeTenantId: tenantId,
        createdAt: now,
        updatedAt: now,
      });
    }

    try {
      await batch.commit();
      setUserProfile({
        uid: user.uid,
        email: user.email || '',
        displayName: user.displayName || user.email || 'Owner',
        activeTenantId: tenantId,
      });
      await loadTenantData(tenantId, user.uid);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `tenants/${tenantId}`);
    }
  }, [user, loadTenantData]);

  const refresh = useCallback(async () => {
    if (tenant?.id && user?.uid) {
      await loadTenantData(tenant.id, user.uid);
    }
  }, [tenant?.id, user?.uid, loadTenantData]);

  const activeShift = useMemo(
    () => shifts.find((s) => s.status === 'open' && (!activeBranchId || s.branchId === activeBranchId)) || null,
    [shifts, activeBranchId]
  );

  // Explicit user-triggered sample data loader (guarded by tenant.seeded flag)
  const loadSampleData = useCallback(async () => {
    if (!tenant?.id || !user || !activeBranchId) return;
    if (tenant.seeded) throw new Error('Sample data was already loaded for this workspace.');
    const base = `tenants/${tenant.id}`;
    const now = serverTimestamp();
    const batch = writeBatch(db);

    for (const p of SAMPLE_PRODUCTS) {
      batch.set(doc(db, base, 'products', p.id), {
        ...p,
        reservedQty: 0,
        supplierId: 'supp_meghna',
        branchId: activeBranchId,
        active: true,
        createdAt: now,
        updatedAt: now,
      });
    }

    const imeiSeeds = ['358240051111110', '358240051111128', '358240051111136', '358240051111144'];
    imeiSeeds.forEach((imei, i) => {
      batch.set(doc(db, base, 'serials', `ser_rn14_${i + 1}`), {
        productId: 'prod_redmi_note',
        productName: 'Redmi Note 14 (8/256GB)',
        serialNumber: imei,
        warrantyMonths: 12,
        status: 'in_stock',
        saleId: '',
        branchId: activeBranchId,
        createdAt: now,
        updatedAt: now,
      });
    });

    for (const c of SAMPLE_CUSTOMERS) {
      batch.set(doc(db, base, 'customers', c.id), {
        ...c,
        createdAt: now,
        updatedAt: now,
      });
    }

    for (const s of SAMPLE_SUPPLIERS) {
      batch.set(doc(db, base, 'suppliers', s.id), {
        ...s,
        createdAt: now,
        updatedAt: now,
      });
    }

    // Balanced opening balance journal dynamically computed from seeded inventory, AR & AP
    const openingInventory = roundMoney(SAMPLE_PRODUCTS.reduce((sum, p) => sum + p.stockQty * p.costPrice, 0));
    const openingAr = roundMoney(SAMPLE_CUSTOMERS.reduce((sum, c) => sum + c.balanceDue, 0));
    const openingAp = roundMoney(SAMPLE_SUPPLIERS.reduce((sum, s) => sum + s.balancePayable, 0));
    const openingEquity = roundMoney(openingInventory + openingAr - openingAp);
    const openingLines: JournalLine[] = [
      { accountCode: '1200', accountName: 'Merchandise Inventory', debit: openingInventory, credit: 0 },
      { accountCode: '1100', accountName: 'Accounts Receivable (Bakir Khata)', debit: openingAr, credit: 0 },
      { accountCode: '2010', accountName: 'Accounts Payable (Suppliers)', debit: 0, credit: openingAp },
      { accountCode: '3010', accountName: "Owner's Equity", debit: 0, credit: openingEquity },
    ];
    const balanced = assertBalancedJournal(openingLines);
    batch.set(doc(db, base, 'journalEntries', 'jrn_opening_seed'), {
      entryNo: 'JRN-OPEN-001',
      referenceType: 'opening',
      referenceId: tenant.id,
      memo: 'Opening inventory, Bakir Khata receivables & supplier payables',
      lines: balanced.lines,
      totalDebit: balanced.totalDebit,
      totalCredit: balanced.totalCredit,
      postedBy: user.uid,
      postedAt: now,
    });

    batch.set(doc(db, base, 'orders', 'ord_fb_seed_1'), {
      orderNo: 'ORD-FB-1001',
      channel: 'facebook',
      fulfillmentType: 'courier',
      customerId: 'cust_nusrat',
      customerName: 'Nusrat Jahan',
      customerPhone: '01819887766',
      address: 'House 14, Road 7, Dhanmondi, Dhaka',
      branchId: activeBranchId,
      items: [{ productId: 'prod_panjabi_l', name: 'Cotton Panjabi — Navy L', qty: 1, unitPrice: 1850 }],
      subtotal: 1850,
      deliveryCharge: 60,
      codAmount: 1910,
      grandTotal: 1910,
      status: 'confirmed',
      courierProvider: 'pathao',
      trackingCode: '',
      paymentStatus: 'cod_pending',
      note: 'Confirm color before dispatch.',
      createdBy: user.uid,
      createdAt: now,
      updatedAt: now,
    });

    batch.update(doc(db, 'tenants', tenant.id), {
      seeded: true,
      updatedAt: now,
    });

    try {
      await batch.commit();
      await refresh();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, base);
    }
  }, [tenant, user, activeBranchId, refresh]);

  const writeAudit = useCallback(async (action: string, entityType: string, entityId: string, summary: string) => {
    if (!tenant?.id || !user) return;
    try {
      await setDoc(doc(db, 'tenants', tenant.id, 'auditLogs', generateId('log')), {
        action,
        entityType,
        entityId,
        summary: summary.slice(0, 280),
        actorUid: user.uid,
        actorName: (user.displayName || user.email || 'User').slice(0, 120),
        createdAt: serverTimestamp(),
      });
    } catch {
      // Never block primary transaction on non-critical audit log error
    }
  }, [tenant?.id, user]);

  // --- Atomic, Idempotent Checkout ---
  const completeSale = useCallback(async (params: CompleteSaleParams): Promise<Sale> => {
    if (!tenant?.id || !user) throw new Error('Not authenticated.');
    if (!params.items || params.items.length === 0) throw new Error('Cart is empty.');
    for (const item of params.items) {
      if (!Number.isFinite(item.qty) || item.qty <= 0) {
        throw new Error(`Invalid quantity for "${item.name}".`);
      }
    }
    if (!Number.isFinite(params.grandTotal) || params.grandTotal < 0) {
      throw new Error('Sale total cannot be negative or invalid.');
    }
    const saleId = params.idempotencyKey || generateId('sale');
    const invoiceNo = `INV-${new Date().getFullYear().toString().slice(2)}${String(new Date().getMonth() + 1).padStart(2, '0')}-${saleId.slice(-5).toUpperCase()}`;

    if (!isOnline) {
      const offlineNote = [params.note?.trim(), 'Queued offline — pending cloud sync'].filter(Boolean).join(' | ');
      const queued: OfflineQueuedSale = {
        idempotencyKey: saleId,
        createdAtIso: new Date().toISOString(),
        payload: { ...params, idempotencyKey: saleId },
      };
      const next = [...offlineQueue, queued];
      setOfflineQueue(next);
      saveOfflineQueue(next);
      return {
        id: saleId,
        invoiceNo: `OFF-${invoiceNo}`,
        idempotencyKey: saleId,
        branchId: params.branchId,
        shiftId: params.shiftId,
        cashierUid: user.uid,
        cashierName: user.displayName || user.email || 'Cashier',
        customerId: params.customerId,
        customerName: params.customerName,
        items: params.items,
        subtotal: params.subtotal,
        discountTotal: params.discountTotal,
        vatTotal: params.vatTotal,
        grandTotal: params.grandTotal,
        cogsTotal: params.cogsTotal,
        payments: params.payments,
        paidTotal: params.paidTotal,
        dueTotal: params.dueTotal,
        status: 'completed',
        discountApprovedBy: params.discountApprovedBy || '',
        note: offlineNote.slice(0, 240),
        createdAt: new Date().toISOString(),
      };
    }

    const base = `tenants/${tenant.id}`;
    const saleRef = doc(db, base, 'sales', saleId);
    const aggregatedItems = aggregateQtyByProduct(params.items);
    const serialTargets = params.items
      .filter((it) => Boolean(it.serialNumber))
      .map((it) => {
        const match = serials.find(
          (s) => s.productId === it.productId && s.serialNumber === it.serialNumber
        );
        return { item: it, serialId: match?.id || '' };
      });

    let persistedInvoiceNo = invoiceNo;
    let replayed = false;

    try {
      await runTransaction(db, async (tx) => {
        const existingSale = await tx.get(saleRef);
        if (existingSale.exists()) {
          // Idempotent replay — skip duplicate stock deduction / journal posting and return original invoice number
          const existingData = existingSale.data() as Sale;
          persistedInvoiceNo = existingData.invoiceNo || invoiceNo;
          replayed = true;
          return;
        }

        // Perform ALL reads before ANY writes
        const prodSnaps = await Promise.all(
          aggregatedItems.map((entry) => tx.get(doc(db, base, 'products', entry.productId)))
        );
        const custRef = params.customerId ? doc(db, base, 'customers', params.customerId) : null;
        const custSnap = custRef ? await tx.get(custRef) : null;
        const shiftRef = params.shiftId ? doc(db, base, 'shifts', params.shiftId) : null;
        const shiftSnap = shiftRef ? await tx.get(shiftRef) : null;
        const uniqueSerialIds = Array.from(new Set(serialTargets.map((t) => t.serialId).filter(Boolean)));
        const serialSnaps = await Promise.all(
          uniqueSerialIds.map((sid) => tx.get(doc(db, base, 'serials', sid)))
        );
        const serialSnapMap = new Map(serialSnaps.map((snap, idx) => [uniqueSerialIds[idx], snap]));

        // Validate live customer credit limit before mutating
        if (params.dueTotal > 0) {
          if (!custRef || !custSnap?.exists()) {
            throw new Error('Select a valid customer account for credit (Baki) sales.');
          }
          const c = custSnap.data() as Customer;
          const nextDue = roundMoney((c.balanceDue || 0) + params.dueTotal);
          if (c.creditLimit > 0 && nextDue > c.creditLimit + 0.01) {
            throw new Error(`Credit limit exceeded for "${c.name}". Limit: ৳${c.creditLimit.toFixed(2)}, projected due: ৳${nextDue.toFixed(2)}.`);
          }
        }

        // Validate IMEI/serial availability inside transaction
        const seenSerials = new Set<string>();
        for (const target of serialTargets) {
          if (!target.serialId) {
            throw new Error(`Serial/IMEI "${target.item.serialNumber}" was not found for "${target.item.name}".`);
          }
          if (seenSerials.has(target.serialId)) {
            throw new Error(`Duplicate serial/IMEI "${target.item.serialNumber}" in cart.`);
          }
          seenSerials.add(target.serialId);
          const sSnap = serialSnapMap.get(target.serialId);
          if (!sSnap?.exists() || (sSnap.data() as SerialItem).status !== 'in_stock') {
            throw new Error(`Serial/IMEI "${target.item.serialNumber}" is no longer available in stock.`);
          }
        }

        const now = serverTimestamp();

        // Validate stock & expiry once per unique productId, then apply a single atomic update
        aggregatedItems.forEach((entry, idx) => {
          const snap = prodSnaps[idx];
          if (!snap.exists()) {
            throw new Error(`Product "${entry.firstItem.name}" not found.`);
          }
          const data = snap.data() as Product;
          if (data.expiryDate && isExpiredDate(data.expiryDate)) {
            throw new Error(`Expired batch blocked: "${data.name}" expired on ${data.expiryDate}.`);
          }
          const available = roundMoney(data.stockQty - (data.reservedQty || 0));
          if (available < entry.totalQty) {
            throw new Error(`Insufficient stock for "${data.name}" (available: ${available}, requested: ${entry.totalQty}).`);
          }
          tx.update(snap.ref, {
            stockQty: roundMoney(data.stockQty - entry.totalQty),
            updatedAt: now,
          });
        });

        // Write stock movement audit trail per cart line
        for (const item of params.items) {
          tx.set(doc(db, base, 'stockMovements', generateId('mov')), {
            productId: item.productId,
            productName: item.name,
            branchId: params.branchId,
            type: 'sale',
            qtyChange: -item.qty,
            unitCost: item.costPrice,
            referenceId: saleId,
            note: `POS ${invoiceNo}${item.serialNumber ? ` (IMEI: ${item.serialNumber})` : ''}`.slice(0, 240),
            createdBy: user.uid,
            createdAt: now,
          });
        }

        // Mark IMEI/serial sold atomically
        for (const sid of uniqueSerialIds) {
          tx.update(doc(db, base, 'serials', sid), {
            status: 'sold',
            saleId,
            updatedAt: now,
          });
        }

        // Write Sale document
        tx.set(saleRef, {
          invoiceNo,
          idempotencyKey: saleId,
          branchId: params.branchId,
          shiftId: params.shiftId || '',
          cashierUid: user.uid,
          cashierName: (user.displayName || user.email || 'Cashier').slice(0, 120),
          customerId: params.customerId || '',
          customerName: (params.customerName || 'Walk-in Customer').slice(0, 120),
          items: params.items,
          subtotal: roundMoney(params.subtotal),
          discountTotal: roundMoney(params.discountTotal),
          vatTotal: roundMoney(params.vatTotal),
          grandTotal: roundMoney(params.grandTotal),
          cogsTotal: roundMoney(params.cogsTotal),
          payments: params.payments,
          paidTotal: roundMoney(params.paidTotal),
          dueTotal: roundMoney(params.dueTotal),
          status: 'completed',
          discountApprovedBy: params.discountApprovedBy || '',
          note: (params.note || '').slice(0, 240),
          createdAt: now,
          updatedAt: now,
        });

        // Update customer LTV, loyalty points & Bakir Khata balance
        if (custRef && custSnap?.exists()) {
          const c = custSnap.data() as Customer;
          const earnedPoints = Math.floor(params.paidTotal / 100);
          tx.update(custRef, {
            lifetimeValue: roundMoney((c.lifetimeValue || 0) + params.grandTotal),
            loyaltyPoints: roundMoney((c.loyaltyPoints || 0) + earnedPoints),
            balanceDue: roundMoney((c.balanceDue || 0) + params.dueTotal),
            updatedAt: now,
          });
          if (params.dueTotal > 0) {
            tx.set(doc(db, base, 'ledgerEntries', generateId('led')), {
              partyType: 'customer',
              partyId: params.customerId,
              partyName: params.customerName,
              direction: 'debit',
              amount: roundMoney(params.dueTotal),
              method: 'credit_sale',
              reference: invoiceNo,
              note: `Credit due from ${invoiceNo}`,
              createdBy: user.uid,
              createdAt: now,
            });
          }
        }

        // Update open shift expected cash
        const cashCollected = roundMoney(
          params.payments.filter((p) => p.method === 'cash').reduce((s, p) => s + p.amount, 0)
        );
        if (shiftRef && shiftSnap?.exists() && shiftSnap.data().status === 'open' && cashCollected > 0) {
          const sh = shiftSnap.data() as Shift;
          tx.update(shiftRef, {
            expectedCash: roundMoney((sh.expectedCash || 0) + cashCollected),
            updatedAt: now,
          });
        }

        // Post balanced double-entry journal
        const jrn = buildSaleJournalLines({
          payments: params.payments,
          grandTotal: params.grandTotal,
          dueTotal: params.dueTotal,
          vatTotal: params.vatTotal,
          cogsTotal: params.cogsTotal,
        });
        tx.set(doc(db, base, 'journalEntries', generateId('jrn')), {
          entryNo: `JRN-${invoiceNo}`,
          referenceType: 'sale',
          referenceId: saleId,
          memo: `POS Sale ${invoiceNo} (${params.customerName || 'Walk-in'})`.slice(0, 240),
          lines: jrn.lines,
          totalDebit: jrn.totalDebit,
          totalCredit: jrn.totalCredit,
          postedBy: user.uid,
          postedAt: now,
        });
      });

      if (!replayed) {
        await writeAudit('sale_completed', 'sale', saleId, `Completed ${persistedInvoiceNo} for ৳${params.grandTotal.toFixed(2)}`);
      }
      await refresh();

      return {
        id: saleId,
        invoiceNo: persistedInvoiceNo,
        idempotencyKey: saleId,
        branchId: params.branchId,
        shiftId: params.shiftId,
        cashierUid: user.uid,
        cashierName: user.displayName || user.email || 'Cashier',
        customerId: params.customerId,
        customerName: params.customerName || 'Walk-in Customer',
        items: params.items,
        subtotal: params.subtotal,
        discountTotal: params.discountTotal,
        vatTotal: params.vatTotal,
        grandTotal: params.grandTotal,
        cogsTotal: params.cogsTotal,
        payments: params.payments,
        paidTotal: params.paidTotal,
        dueTotal: params.dueTotal,
        status: 'completed',
        discountApprovedBy: params.discountApprovedBy || '',
        note: params.note || '',
        createdAt: new Date().toISOString(),
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `${base}/sales/${saleId}`);
    }
  }, [tenant?.id, user, isOnline, offlineQueue, serials, writeAudit, refresh]);

  const syncOfflineQueue = useCallback(async () => {
    if (!isOnline || offlineQueue.length === 0) return { synced: 0, failed: 0 };
    let synced = 0;
    const remaining: OfflineQueuedSale[] = [];
    for (const item of offlineQueue) {
      try {
        await completeSale({ ...item.payload, idempotencyKey: item.idempotencyKey });
        synced += 1;
      } catch {
        remaining.push(item);
      }
    }
    setOfflineQueue(remaining);
    saveOfflineQueue(remaining);
    return { synced, failed: remaining.length };
  }, [isOnline, offlineQueue, completeSale]);

  // Automatically flush queued offline sales when internet connectivity returns or app regains focus
  useEffect(() => {
    if (!isOnline || !tenant?.id || !user?.uid || offlineQueue.length === 0) {
      if (!isOnline) autoSyncAttemptedRef.current = '';
      return;
    }
    const queueKey = `${tenant.id}:${offlineQueue.map((q) => q.idempotencyKey).join(',')}`;
    if (autoSyncAttemptedRef.current === queueKey) return;
    autoSyncAttemptedRef.current = queueKey;
    void syncOfflineQueue();
  }, [isOnline, tenant?.id, user?.uid, offlineQueue, syncOfflineQueue]);

  useEffect(() => {
    const onFocusOrVisible = () => {
      if (document.visibilityState === 'visible' && navigator.onLine && tenant?.id && user?.uid) {
        if (offlineQueue.length > 0) {
          autoSyncAttemptedRef.current = '';
          void syncOfflineQueue();
        }
      }
    };
    window.addEventListener('focus', onFocusOrVisible);
    document.addEventListener('visibilitychange', onFocusOrVisible);
    return () => {
      window.removeEventListener('focus', onFocusOrVisible);
      document.removeEventListener('visibilitychange', onFocusOrVisible);
    };
  }, [tenant?.id, user?.uid, offlineQueue.length, syncOfflineQueue]);

  const holdTicket = useCallback(async (input: {
    label: string;
    customerId: string;
    customerName: string;
    items: Ticket['items'];
    discountPercent: number;
    note?: string;
  }) => {
    if (!tenant?.id || !user) return;
    const id = generateId('tkt');
    try {
      await setDoc(doc(db, 'tenants', tenant.id, 'tickets', id), {
        label: input.label.slice(0, 100),
        branchId: activeBranchId,
        customerId: input.customerId || '',
        customerName: input.customerName || '',
        items: input.items,
        discountPercent: input.discountPercent,
        note: (input.note || '').slice(0, 240),
        createdBy: user.uid,
        createdAt: serverTimestamp(),
      });
      await refresh();
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `tenants/${tenant.id}/tickets/${id}`);
    }
  }, [tenant?.id, user, activeBranchId, refresh]);

  const deleteTicket = useCallback(async (ticketId: string) => {
    if (!tenant?.id) return;
    try {
      await deleteDoc(doc(db, 'tenants', tenant.id, 'tickets', ticketId));
      await refresh();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `tenants/${tenant.id}/tickets/${ticketId}`);
    }
  }, [tenant?.id, refresh]);

  // --- Shift Management ---
  const openShift = useCallback(async (openingCash: number, note = '') => {
    if (!tenant?.id || !user) return;
    const id = generateId('shf');
    const now = serverTimestamp();
    try {
      await setDoc(doc(db, 'tenants', tenant.id, 'shifts', id), {
        branchId: activeBranchId,
        cashierUid: user.uid,
        cashierName: (user.displayName || user.email || 'Cashier').slice(0, 120),
        openingCash: roundMoney(Math.max(0, openingCash)),
        cashIn: 0,
        cashOut: 0,
        expectedCash: roundMoney(Math.max(0, openingCash)),
        countedCash: 0,
        variance: 0,
        status: 'open',
        note: note.slice(0, 240),
        openedAt: now,
        closedAt: '',
        updatedAt: now,
      });
      await writeAudit('shift_opened', 'shift', id, `Opened shift with ৳${openingCash.toFixed(2)}`);
      await refresh();
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `tenants/${tenant.id}/shifts/${id}`);
    }
  }, [tenant?.id, user, activeBranchId, writeAudit, refresh]);

  const adjustShiftCash = useCallback(async (shift: Shift, kind: 'in' | 'out', amount: number, note: string) => {
    if (!tenant?.id) return;
    const safeAmt = roundMoney(Math.max(0, amount));
    if (safeAmt <= 0) throw new Error('Adjustment amount must be greater than zero.');
    const shiftRef = doc(db, 'tenants', tenant.id, 'shifts', shift.id);
    try {
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(shiftRef);
        if (!snap.exists()) throw new Error('Shift record not found.');
        const current = snap.data() as Shift;
        if (current.status !== 'open') throw new Error('Cannot adjust cash on a closed shift.');
        const cashIn = kind === 'in' ? roundMoney((current.cashIn || 0) + safeAmt) : (current.cashIn || 0);
        const cashOut = kind === 'out' ? roundMoney((current.cashOut || 0) + safeAmt) : (current.cashOut || 0);
        const expectedCash = kind === 'in'
          ? roundMoney((current.expectedCash || 0) + safeAmt)
          : roundMoney((current.expectedCash || 0) - safeAmt);
        tx.update(shiftRef, {
          cashIn,
          cashOut,
          expectedCash,
          note: note.slice(0, 240),
          updatedAt: serverTimestamp(),
        });
      });
      await refresh();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `tenants/${tenant.id}/shifts/${shift.id}`);
    }
  }, [tenant?.id, refresh]);

  const closeShift = useCallback(async (shift: Shift, countedCash: number, note: string) => {
    if (!tenant?.id) return;
    const safeCount = roundMoney(Math.max(0, countedCash));
    const shiftRef = doc(db, 'tenants', tenant.id, 'shifts', shift.id);
    let expectedSnapVal = shift.expectedCash;
    let finalVariance = 0;
    try {
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(shiftRef);
        if (!snap.exists()) throw new Error('Shift record not found.');
        const current = snap.data() as Shift;
        if (current.status !== 'open') throw new Error('This shift is already closed.');
        expectedSnapVal = current.expectedCash || 0;
        finalVariance = roundMoney(safeCount - expectedSnapVal);
        tx.update(shiftRef, {
          countedCash: safeCount,
          variance: finalVariance,
          status: 'closed',
          note: note.slice(0, 240),
          closedAt: new Date().toISOString(),
          updatedAt: serverTimestamp(),
        });
      });
      await writeAudit('shift_closed', 'shift', shift.id, `Closed shift. Expected ৳${expectedSnapVal.toFixed(2)}, Counted ৳${safeCount.toFixed(2)}, Var ৳${finalVariance.toFixed(2)}`);
      await refresh();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `tenants/${tenant.id}/shifts/${shift.id}`);
    }
  }, [tenant?.id, writeAudit, refresh]);

  // --- Returns & Refunds ---
  const processReturn = useCallback(async (input: {
    sale: Sale;
    reason: string;
    refundMethod: PaymentMethod | 'store_credit';
    restock: boolean;
    refundAmount: number;
  }) => {
    if (!tenant?.id || !user) return;
    const base = `tenants/${tenant.id}`;
    const retId = generateId('ret');
    const requestedAmt = roundMoney(Math.max(0, input.refundAmount));
    if (requestedAmt <= 0) throw new Error('Refund amount must be greater than zero.');

    let finalRefundAmount = requestedAmt;

    try {
      await runTransaction(db, async (tx) => {
        const now = serverTimestamp();
        const saleRef = doc(db, base, 'sales', input.sale.id);
        const aggregatedItems = aggregateQtyByProduct(input.sale.items);

        // Perform ALL reads before ANY writes
        const saleSnap = await tx.get(saleRef);
        if (!saleSnap.exists()) throw new Error('Original sale not found.');
        const liveSale = saleSnap.data() as Sale;
        if (liveSale.status === 'refunded') {
          throw new Error('This invoice has already been fully refunded.');
        }

        const safeRefund = roundMoney(Math.min(liveSale.grandTotal, requestedAmt));
        if (safeRefund <= 0) throw new Error('Refund amount must be greater than zero.');
        finalRefundAmount = safeRefund;

        const isFullRefund = safeRefund >= liveSale.grandTotal - 0.01;
        const ratio = liveSale.grandTotal > 0 ? Math.min(1, safeRefund / liveSale.grandTotal) : 1;
        const vatReversal = roundMoney((liveSale.vatTotal || 0) * ratio);
        const restockCogs = input.restock
          ? roundMoney(isFullRefund ? (liveSale.cogsTotal || 0) : (liveSale.cogsTotal || 0) * ratio)
          : 0;

        const prodSnaps = input.restock
          ? await Promise.all(aggregatedItems.map((entry) => tx.get(doc(db, base, 'products', entry.productId))))
          : [];
        const custRef = input.refundMethod === 'store_credit' && liveSale.customerId
          ? doc(db, base, 'customers', liveSale.customerId)
          : null;
        const custSnap = custRef ? await tx.get(custRef) : null;
        const shiftRef = input.refundMethod === 'cash' && activeShift
          ? doc(db, base, 'shifts', activeShift.id)
          : null;
        const shiftSnap = shiftRef ? await tx.get(shiftRef) : null;

        if (input.refundMethod === 'store_credit' && (!custRef || !custSnap?.exists())) {
          throw new Error('Store credit refund requires a linked customer account.');
        }

        // Now perform atomic writes
        tx.set(doc(db, base, 'returns', retId), {
          originalSaleId: input.sale.id,
          invoiceNo: liveSale.invoiceNo,
          branchId: liveSale.branchId,
          reason: input.reason.slice(0, 240),
          items: liveSale.items.map((i) => ({
            productId: i.productId,
            name: i.name,
            qty: i.qty,
            refundTotal: i.lineTotal,
            costPrice: i.costPrice,
          })),
          refundAmount: safeRefund,
          refundMethod: input.refundMethod,
          restock: input.restock,
          approvedBy: (user.displayName || user.email || 'Manager').slice(0, 120),
          createdBy: user.uid,
          createdAt: now,
        });

        tx.update(saleRef, {
          status: isFullRefund ? 'refunded' : 'partially_refunded',
          updatedAt: now,
        });

        if (input.restock) {
          aggregatedItems.forEach((entry, idx) => {
            const snap = prodSnaps[idx];
            if (snap?.exists()) {
              const p = snap.data() as Product;
              tx.update(snap.ref, {
                stockQty: roundMoney(p.stockQty + entry.totalQty),
                updatedAt: now,
              });
            }
          });
          for (const it of liveSale.items) {
            tx.set(doc(db, base, 'stockMovements', generateId('mov')), {
              productId: it.productId,
              productName: it.name,
              branchId: liveSale.branchId,
              type: 'return',
              qtyChange: it.qty,
              unitCost: it.costPrice,
              referenceId: retId,
              note: `Return for ${liveSale.invoiceNo}`.slice(0, 240),
              createdBy: user.uid,
              createdAt: now,
            });
          }
        }

        if (input.refundMethod === 'store_credit' && custRef && custSnap?.exists()) {
          const c = custSnap.data() as Customer;
          tx.update(custRef, {
            balanceDue: roundMoney(Math.max(0, (c.balanceDue || 0) - safeRefund)),
            updatedAt: now,
          });
          tx.set(doc(db, base, 'ledgerEntries', generateId('led')), {
            partyType: 'customer',
            partyId: liveSale.customerId,
            partyName: liveSale.customerName || c.name,
            direction: 'credit',
            amount: safeRefund,
            method: 'store_credit',
            reference: liveSale.invoiceNo,
            note: `Return credit for ${liveSale.invoiceNo}`.slice(0, 240),
            createdBy: user.uid,
            createdAt: now,
          });
        }

        const jrn = buildReturnJournalLines({
          refundAmount: safeRefund,
          refundMethod: input.refundMethod,
          restockCogs,
          vatReversal,
        });
        tx.set(doc(db, base, 'journalEntries', generateId('jrn')), {
          entryNo: `JRN-RET-${liveSale.invoiceNo}`,
          referenceType: 'return',
          referenceId: retId,
          memo: `Refund ${liveSale.invoiceNo}: ${input.reason}`.slice(0, 240),
          lines: jrn.lines,
          totalDebit: jrn.totalDebit,
          totalCredit: jrn.totalCredit,
          postedBy: user.uid,
          postedAt: now,
        });

        if (shiftRef && shiftSnap?.exists() && shiftSnap.data().status === 'open') {
          const sh = shiftSnap.data() as Shift;
          tx.update(shiftRef, {
            expectedCash: roundMoney((sh.expectedCash || 0) - safeRefund),
            updatedAt: now,
          });
        }
      });

      await writeAudit('refund_processed', 'return', retId, `Refunded ৳${finalRefundAmount.toFixed(2)} for ${input.sale.invoiceNo}`);
      await refresh();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `${base}/returns/${retId}`);
    }
  }, [tenant?.id, user, activeShift, writeAudit, refresh]);

  // --- Inventory & Products ---
  const saveProduct = useCallback(async (input: Omit<Product, 'id' | 'createdAt' | 'updatedAt' | 'reservedQty' | 'branchId' | 'active'> & { id?: string }) => {
    if (!tenant?.id) return;
    const id = input.id || generateId('prod');
    const now = serverTimestamp();
    const payload = {
      name: input.name.trim().slice(0, 160),
      nameBn: (input.nameBn || '').trim().slice(0, 160),
      sku: input.sku.trim().slice(0, 64),
      barcode: (input.barcode || '').trim().slice(0, 64),
      category: input.category.trim().slice(0, 80) || 'General',
      industryMode: input.industryMode,
      unit: input.unit.trim().slice(0, 24) || 'pcs',
      altUnit: (input.altUnit || '').trim().slice(0, 24),
      conversionFactor: Math.max(0, Number(input.conversionFactor) || 1),
      costPrice: roundMoney(Math.max(0, Number(input.costPrice) || 0)),
      sellingPrice: roundMoney(Math.max(0, Number(input.sellingPrice) || 0)),
      mrp: roundMoney(Math.max(0, Number(input.mrp) || Number(input.sellingPrice) || 0)),
      vatRate: Math.max(0, Math.min(100, Number(input.vatRate) || 0)),
      vatInclusive: Boolean(input.vatInclusive),
      stockQty: roundMoney(Number(input.stockQty) || 0),
      reorderPoint: Math.max(0, Number(input.reorderPoint) || 0),
      batchNumber: (input.batchNumber || '').trim().slice(0, 64),
      expiryDate: (input.expiryDate || '').trim().slice(0, 32),
      manufacturer: (input.manufacturer || '').trim().slice(0, 120),
      variantLabel: (input.variantLabel || '').trim().slice(0, 80),
      trackSerial: Boolean(input.trackSerial),
      warrantyMonths: Math.max(0, Math.min(120, Math.round(Number(input.warrantyMonths) || 0))),
      supplierId: (input.supplierId || '').trim().slice(0, 128),
    };
    try {
      const ref = doc(db, 'tenants', tenant.id, 'products', id);
      if (input.id) {
        await updateDoc(ref, { ...payload, updatedAt: now });
      } else {
        await setDoc(ref, {
          ...payload,
          reservedQty: 0,
          branchId: activeBranchId,
          active: true,
          createdAt: now,
          updatedAt: now,
        });
      }
      await refresh();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `tenants/${tenant.id}/products/${id}`);
    }
  }, [tenant?.id, activeBranchId, refresh]);

  const adjustStock = useCallback(async (product: Product, deltaQty: number, type: StockMovement['type'], note: string) => {
    if (!tenant?.id || !user) return;
    if (!Number.isFinite(deltaQty) || deltaQty === 0) {
      throw new Error('Adjustment quantity must be a non-zero number.');
    }
    const base = `tenants/${tenant.id}`;
    const prodRef = doc(db, base, 'products', product.id);
    try {
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(prodRef);
        if (!snap.exists()) throw new Error('Product not found.');
        const live = snap.data() as Product;
        const nextStock = roundMoney((live.stockQty || 0) + deltaQty);
        const reserved = live.reservedQty || 0;
        if (nextStock < 0) {
          throw new Error(`Stock cannot go negative (current: ${live.stockQty}, adjustment: ${deltaQty}).`);
        }
        if (nextStock < reserved) {
          throw new Error(`Stock cannot drop below reserved quantity (${reserved} reserved for pending orders).`);
        }
        const now = serverTimestamp();
        tx.update(prodRef, {
          stockQty: nextStock,
          updatedAt: now,
        });
        tx.set(doc(db, base, 'stockMovements', generateId('mov')), {
          productId: product.id,
          productName: live.name,
          branchId: live.branchId || activeBranchId,
          type,
          qtyChange: roundMoney(deltaQty),
          unitCost: live.costPrice,
          referenceId: `adj_${Date.now().toString(36)}`,
          note: note.slice(0, 240),
          createdBy: user.uid,
          createdAt: now,
        });
      });
      await writeAudit('stock_adjusted', 'product', product.id, `${product.name}: ${deltaQty >= 0 ? '+' : ''}${deltaQty} (${note})`);
      await refresh();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `${base}/products/${product.id}`);
    }
  }, [tenant?.id, user, activeBranchId, writeAudit, refresh]);

  const addSerialNumber = useCallback(async (product: Product, serialNumber: string) => {
    if (!tenant?.id) return;
    const id = generateId('ser');
    const now = serverTimestamp();
    try {
      await setDoc(doc(db, 'tenants', tenant.id, 'serials', id), {
        productId: product.id,
        productName: product.name,
        serialNumber: serialNumber.trim().slice(0, 80),
        warrantyMonths: product.warrantyMonths || 12,
        status: 'in_stock',
        saleId: '',
        branchId: activeBranchId,
        createdAt: now,
        updatedAt: now,
      });
      await refresh();
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `tenants/${tenant.id}/serials/${id}`);
    }
  }, [tenant?.id, activeBranchId, refresh]);

  // --- Customers & Bakir Khata ---
  const saveCustomer = useCallback(async (input: {
    id?: string;
    name: string;
    phone: string;
    email: string;
    segment: Customer['segment'];
    tier: Customer['tier'];
    creditLimit: number;
    marketingConsent: boolean;
    note: string;
  }) => {
    if (!tenant?.id) return;
    const id = input.id || generateId('cust');
    const now = serverTimestamp();
    try {
      if (input.id) {
        await updateDoc(doc(db, 'tenants', tenant.id, 'customers', id), {
          name: input.name.trim().slice(0, 120),
          phone: input.phone.trim().slice(0, 40),
          email: input.email.trim().slice(0, 256),
          segment: input.segment,
          tier: input.tier,
          creditLimit: roundMoney(Math.max(0, input.creditLimit)),
          marketingConsent: input.marketingConsent,
          note: input.note.slice(0, 240),
          updatedAt: now,
        });
      } else {
        await setDoc(doc(db, 'tenants', tenant.id, 'customers', id), {
          name: input.name.trim().slice(0, 120),
          phone: input.phone.trim().slice(0, 40),
          email: input.email.trim().slice(0, 256),
          segment: input.segment,
          tier: input.tier,
          loyaltyPoints: 0,
          lifetimeValue: 0,
          creditLimit: roundMoney(Math.max(0, input.creditLimit)),
          balanceDue: 0,
          marketingConsent: input.marketingConsent,
          note: input.note.slice(0, 240),
          createdAt: now,
          updatedAt: now,
        });
      }
      await refresh();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `tenants/${tenant.id}/customers/${id}`);
    }
  }, [tenant?.id, refresh]);

  const recordDuePayment = useCallback(async (input: {
    partyType: 'customer' | 'supplier';
    partyId: string;
    partyName: string;
    amount: number;
    method: PaymentMethod;
    reference: string;
    note: string;
  }) => {
    if (!tenant?.id || !user) return;
    const base = `tenants/${tenant.id}`;
    const safeAmt = roundMoney(Math.max(0, input.amount));
    if (safeAmt <= 0) throw new Error('Payment amount must be greater than zero.');

    try {
      await runTransaction(db, async (tx) => {
        const now = serverTimestamp();
        const colName = input.partyType === 'customer' ? 'customers' : 'suppliers';
        const partyRef = doc(db, base, colName, input.partyId);
        const snap = await tx.get(partyRef);
        if (!snap.exists()) throw new Error('Account not found.');

        if (input.partyType === 'customer') {
          const cur = (snap.data() as Customer).balanceDue || 0;
          if (safeAmt > cur + 0.01) {
            throw new Error(`Amount exceeds open balance (৳${cur.toFixed(2)}).`);
          }
          const nextBal = Math.abs(cur - safeAmt) <= 0.01 ? 0 : roundMoney(cur - safeAmt);
          tx.update(partyRef, { balanceDue: nextBal, updatedAt: now });
        } else {
          const cur = (snap.data() as Supplier).balancePayable || 0;
          if (safeAmt > cur + 0.01) {
            throw new Error(`Amount exceeds open payable (৳${cur.toFixed(2)}).`);
          }
          const nextBal = Math.abs(cur - safeAmt) <= 0.01 ? 0 : roundMoney(cur - safeAmt);
          tx.update(partyRef, { balancePayable: nextBal, updatedAt: now });
        }

        const ledId = generateId('led');
        tx.set(doc(db, base, 'ledgerEntries', ledId), {
          partyType: input.partyType,
          partyId: input.partyId,
          partyName: input.partyName.slice(0, 120),
          direction: 'credit',
          amount: safeAmt,
          method: input.method,
          reference: (input.reference || ledId).slice(0, 128),
          note: input.note.slice(0, 240),
          createdBy: user.uid,
          createdAt: now,
        });

        const jrn = buildDuePaymentJournalLines({
          partyType: input.partyType,
          amount: safeAmt,
          method: input.method,
        });
        tx.set(doc(db, base, 'journalEntries', generateId('jrn')), {
          entryNo: `JRN-DUE-${ledId.slice(-5).toUpperCase()}`,
          referenceType: input.partyType === 'customer' ? 'receipt' : 'payment',
          referenceId: ledId,
          memo: `${input.partyType === 'customer' ? 'Due collected from' : 'Paid supplier'} ${input.partyName}`.slice(0, 240),
          lines: jrn.lines,
          totalDebit: jrn.totalDebit,
          totalCredit: jrn.totalCredit,
          postedBy: user.uid,
          postedAt: now,
        });
      });

      await refresh();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `${base}/ledgerEntries`);
    }
  }, [tenant?.id, user, refresh]);

  // --- Suppliers & Purchase Orders ---
  const saveSupplier = useCallback(async (input: {
    name: string;
    company: string;
    phone: string;
    email: string;
    address: string;
    leadTimeDays: number;
    note: string;
  }) => {
    if (!tenant?.id) return;
    const id = generateId('supp');
    const now = serverTimestamp();
    try {
      await setDoc(doc(db, 'tenants', tenant.id, 'suppliers', id), {
        name: input.name.trim().slice(0, 120),
        company: input.company.trim().slice(0, 120),
        phone: input.phone.trim().slice(0, 40),
        email: input.email.trim().slice(0, 256),
        address: input.address.trim().slice(0, 240),
        leadTimeDays: Math.max(0, Math.round(Number(input.leadTimeDays) || 0)),
        balancePayable: 0,
        note: input.note.slice(0, 240),
        createdAt: now,
        updatedAt: now,
      });
      await refresh();
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `tenants/${tenant.id}/suppliers/${id}`);
    }
  }, [tenant?.id, refresh]);

  const createPurchaseOrder = useCallback(async (input: {
    supplierId: string;
    supplierName: string;
    items: PurchaseOrderItem[];
    landedCost: number;
    expectedDate: string;
    status?: 'draft' | 'ordered';
    note?: string;
  }) => {
    if (!tenant?.id || !user) return;
    const id = generateId('po');
    const poNumber = `PO-${new Date().getFullYear().toString().slice(2)}-${id.slice(-5).toUpperCase()}`;
    const subtotal = roundMoney(input.items.reduce((s, i) => s + i.orderedQty * i.unitCost, 0));
    const taxTotal = roundMoney(input.items.reduce((s, i) => s + i.orderedQty * i.unitCost * (i.vatRate / 100), 0));
    const grandTotal = roundMoney(subtotal + input.landedCost + taxTotal);
    const now = serverTimestamp();
    try {
      await setDoc(doc(db, 'tenants', tenant.id, 'purchaseOrders', id), {
        poNumber,
        supplierId: input.supplierId,
        supplierName: input.supplierName.slice(0, 120),
        branchId: activeBranchId,
        items: input.items,
        subtotal,
        landedCost: roundMoney(Math.max(0, input.landedCost)),
        taxTotal,
        grandTotal,
        status: input.status || 'ordered',
        expectedDate: input.expectedDate || '',
        note: (input.note || '').slice(0, 240),
        createdBy: user.uid,
        createdAt: now,
        updatedAt: now,
      });
      await refresh();
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `tenants/${tenant.id}/purchaseOrders/${id}`);
    }
  }, [tenant?.id, user, activeBranchId, refresh]);

  const receivePurchaseOrder = useCallback(async (po: PurchaseOrder) => {
    if (!tenant?.id || !user) return;
    const base = `tenants/${tenant.id}`;
    try {
      await runTransaction(db, async (tx) => {
        const now = serverTimestamp();
        const poRef = doc(db, base, 'purchaseOrders', po.id);
        const poSnap = await tx.get(poRef);
        if (!poSnap.exists()) throw new Error('Purchase order not found.');
        const livePo = poSnap.data() as PurchaseOrder;
        if (livePo.status === 'received' || livePo.status === 'cancelled') {
          throw new Error(`Purchase order ${livePo.poNumber} is already ${livePo.status}.`);
        }

        const suppRef = doc(db, base, 'suppliers', livePo.supplierId);
        const suppSnap = await tx.get(suppRef);
        const uniqueProductIds = Array.from(new Set(livePo.items.map((it) => it.productId).filter(Boolean)));
        const prodSnaps = await Promise.all(
          uniqueProductIds.map((pid) => tx.get(doc(db, base, 'products', pid)))
        );
        const prodMap = new Map<string, { ref: typeof prodSnaps[number]['ref']; stockQty: number; costPrice: number }>();
        prodSnaps.forEach((snap, idx) => {
          if (snap.exists()) {
            const p = snap.data() as Product;
            prodMap.set(uniqueProductIds[idx], { ref: snap.ref, stockQty: p.stockQty || 0, costPrice: p.costPrice || 0 });
          }
        });

        const totalOrderedUnits = livePo.items.reduce((s, i) => s + Math.max(0, i.orderedQty - i.receivedQty), 0) || 1;
        let receivedInventoryValue = 0;
        let receivedVat = 0;

        // Track cumulative updates per unique productId so duplicate lines never overwrite each other
        const prodDeltaMap = new Map<string, { ref: typeof prodSnaps[number]['ref']; qty: number; costPrice: number }>();

        const nextItems = livePo.items.map((it) => {
          const remaining = Math.max(0, it.orderedQty - it.receivedQty);
          const landedShare = (remaining / totalOrderedUnits) * (livePo.landedCost || 0);
          receivedInventoryValue = roundMoney(receivedInventoryValue + remaining * it.unitCost + landedShare);
          receivedVat = roundMoney(receivedVat + remaining * it.unitCost * (it.vatRate / 100));

          if (it.productId && remaining > 0) {
            const running = prodDeltaMap.get(it.productId) || (prodMap.has(it.productId)
              ? { ref: prodMap.get(it.productId)!.ref, qty: prodMap.get(it.productId)!.stockQty, costPrice: prodMap.get(it.productId)!.costPrice }
              : null);
            if (running) {
              const nextAvgCost = computeWeightedAverageCost(running.qty, running.costPrice, remaining, it.unitCost, landedShare);
              running.qty = roundMoney(running.qty + remaining);
              running.costPrice = nextAvgCost;
              prodDeltaMap.set(it.productId, running);
              tx.set(doc(db, base, 'stockMovements', generateId('mov')), {
                productId: it.productId,
                productName: it.name,
                branchId: livePo.branchId || activeBranchId,
                type: 'receive',
                qtyChange: remaining,
                unitCost: nextAvgCost,
                referenceId: po.id,
                note: `Received ${livePo.poNumber}`.slice(0, 240),
                createdBy: user.uid,
                createdAt: now,
              });
            }
          }
          return { ...it, receivedQty: it.orderedQty };
        });

        for (const updated of prodDeltaMap.values()) {
          tx.update(updated.ref, {
            stockQty: updated.qty,
            costPrice: updated.costPrice,
            updatedAt: now,
          });
        }

        tx.update(poRef, {
          items: nextItems,
          status: 'received',
          updatedAt: now,
        });

        if (suppSnap.exists()) {
          const curPay = (suppSnap.data() as Supplier).balancePayable || 0;
          tx.update(suppRef, {
            balancePayable: roundMoney(curPay + receivedInventoryValue + receivedVat),
            updatedAt: now,
          });
        }

        const jrn = buildPurchaseReceiveJournalLines({
          inventoryValue: receivedInventoryValue,
          inputVat: receivedVat,
        });
        tx.set(doc(db, base, 'journalEntries', generateId('jrn')), {
          entryNo: `JRN-${livePo.poNumber}`,
          referenceType: 'purchase',
          referenceId: po.id,
          memo: `Received ${livePo.poNumber} from ${livePo.supplierName}`.slice(0, 240),
          lines: jrn.lines,
          totalDebit: jrn.totalDebit,
          totalCredit: jrn.totalCredit,
          postedBy: user.uid,
          postedAt: now,
        });
      });

      await refresh();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `${base}/purchaseOrders/${po.id}`);
    }
  }, [tenant?.id, user, activeBranchId, refresh]);

  // --- Omnichannel Orders & Couriers ---
  const createOrder = useCallback(async (input: {
    channel: Order['channel'];
    fulfillmentType: Order['fulfillmentType'];
    customerName: string;
    customerPhone: string;
    address: string;
    items: Order['items'];
    deliveryCharge: number;
    courierProvider: Order['courierProvider'];
    paymentStatus: Order['paymentStatus'];
    note: string;
  }) => {
    if (!tenant?.id || !user) return;
    const base = `tenants/${tenant.id}`;
    const id = generateId('ord');
    const orderNo = `ORD-${input.channel.slice(0, 2).toUpperCase()}-${id.slice(-4).toUpperCase()}`;
    const subtotal = roundMoney(input.items.reduce((s, i) => s + i.qty * i.unitPrice, 0));
    const grandTotal = roundMoney(subtotal + input.deliveryCharge);
    const codAmount = input.paymentStatus === 'paid' ? 0 : grandTotal;
    const now = serverTimestamp();

    const aggregatedItems = aggregateQtyByProduct(input.items);

    try {
      await runTransaction(db, async (tx) => {
        const prodSnaps = await Promise.all(
          aggregatedItems.map((entry) => tx.get(doc(db, base, 'products', entry.productId)))
        );
        aggregatedItems.forEach((entry, idx) => {
          const snap = prodSnaps[idx];
          if (snap?.exists()) {
            const p = snap.data() as Product;
            const avail = roundMoney(p.stockQty - (p.reservedQty || 0));
            if (avail < entry.totalQty) {
              throw new Error(`Not enough available stock for ${entry.firstItem.name} (${avail} left).`);
            }
            tx.update(snap.ref, {
              reservedQty: roundMoney((p.reservedQty || 0) + entry.totalQty),
              updatedAt: now,
            });
          }
        });
        tx.set(doc(db, base, 'orders', id), {
          orderNo,
          channel: input.channel,
          fulfillmentType: input.fulfillmentType,
          customerId: '',
          customerName: input.customerName.trim().slice(0, 120),
          customerPhone: input.customerPhone.trim().slice(0, 40),
          address: input.address.trim().slice(0, 240),
          branchId: activeBranchId,
          items: input.items,
          subtotal,
          deliveryCharge: roundMoney(input.deliveryCharge),
          codAmount,
          grandTotal,
          status: 'confirmed',
          courierProvider: input.courierProvider,
          trackingCode: '',
          paymentStatus: input.paymentStatus,
          note: input.note.slice(0, 240),
          createdBy: user.uid,
          createdAt: now,
          updatedAt: now,
        });
      });
      await refresh();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `${base}/orders/${id}`);
    }
  }, [tenant?.id, user, activeBranchId, refresh]);

  const updateOrder = useCallback(async (order: Order, patch: Partial<Pick<Order, 'status' | 'courierProvider' | 'trackingCode' | 'paymentStatus' | 'note'>>) => {
    if (!tenant?.id || !user) return;
    const base = `tenants/${tenant.id}`;
    const orderRef = doc(db, base, 'orders', order.id);
    try {
      await runTransaction(db, async (tx) => {
        const now = serverTimestamp();
        const orderSnap = await tx.get(orderRef);
        if (!orderSnap.exists()) throw new Error('Order not found.');
        const liveOrder = orderSnap.data() as Order;

        if (liveOrder.status === 'cancelled' && patch.status && patch.status !== 'cancelled') {
          throw new Error('Cancelled orders cannot be reopened.');
        }

        const openStatuses: Order['status'][] = ['pending', 'confirmed', 'packed', 'dispatched', 'failed'];
        const isOpen = openStatuses.includes(liveOrder.status);
        const releasing = (patch.status === 'cancelled' || patch.status === 'returned') && isOpen;
        const delivering = patch.status === 'delivered' && isOpen;

        if (releasing || delivering) {
          const aggregatedItems = aggregateQtyByProduct(liveOrder.items);
          const prodSnaps = await Promise.all(
            aggregatedItems.map((entry) => tx.get(doc(db, base, 'products', entry.productId)))
          );
          aggregatedItems.forEach((entry, idx) => {
            const snap = prodSnaps[idx];
            if (snap?.exists()) {
              const p = snap.data() as Product;
              const nextReserved = roundMoney(Math.max(0, (p.reservedQty || 0) - entry.totalQty));
              const nextStock = delivering ? roundMoney(Math.max(0, p.stockQty - entry.totalQty)) : p.stockQty;
              tx.update(snap.ref, { reservedQty: nextReserved, stockQty: nextStock, updatedAt: now });
              if (delivering) {
                tx.set(doc(db, base, 'stockMovements', generateId('mov')), {
                  productId: entry.productId,
                  productName: entry.firstItem.name,
                  branchId: liveOrder.branchId || activeBranchId,
                  type: 'sale',
                  qtyChange: -entry.totalQty,
                  unitCost: p.costPrice || 0,
                  referenceId: order.id,
                  note: `Delivered order ${liveOrder.orderNo}`.slice(0, 240),
                  createdBy: user.uid,
                  createdAt: now,
                });
              }
            }
          });
        }
        tx.update(orderRef, {
          ...patch,
          updatedAt: now,
        });
      });
      await refresh();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `${base}/orders/${order.id}`);
    }
  }, [tenant?.id, user, activeBranchId, refresh]);

  // --- Manual Balanced Journal Entry (Expenses, Adjustments, Drawings) ---
  const postManualJournal = useCallback(async (input: {
    referenceType: JournalEntry['referenceType'];
    memo: string;
    lines: JournalLine[];
  }) => {
    if (!tenant?.id || !user) return;
    const balanced = assertBalancedJournal(input.lines);
    const id = generateId('jrn');
    try {
      await setDoc(doc(db, 'tenants', tenant.id, 'journalEntries', id), {
        entryNo: `JRN-MAN-${id.slice(-5).toUpperCase()}`,
        referenceType: input.referenceType,
        referenceId: id,
        memo: input.memo.slice(0, 240),
        lines: balanced.lines,
        totalDebit: balanced.totalDebit,
        totalCredit: balanced.totalCredit,
        postedBy: user.uid,
        postedAt: serverTimestamp(),
      });
      await refresh();
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `tenants/${tenant.id}/journalEntries/${id}`);
    }
  }, [tenant?.id, user, refresh]);

  // --- Branch & Tenant Settings ---
  const saveBranch = useCallback(async (input: { name: string; code: string; address: string; phone: string }) => {
    if (!tenant?.id) return;
    const id = generateId('br');
    const now = serverTimestamp();
    try {
      await setDoc(doc(db, 'tenants', tenant.id, 'branches', id), {
        name: input.name.trim().slice(0, 120),
        code: input.code.trim().toUpperCase().slice(0, 32),
        address: input.address.trim().slice(0, 240),
        phone: input.phone.trim().slice(0, 40),
        receiptHeader: tenant.name,
        receiptFooter: 'Thank you for shopping with us! ধন্যবাদ।',
        active: true,
        createdAt: now,
        updatedAt: now,
      });
      await refresh();
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `tenants/${tenant.id}/branches/${id}`);
    }
  }, [tenant, refresh]);

  const updateTenantSettings = useCallback(async (patch: Partial<Pick<Tenant, 'name' | 'binNumber' | 'phone' | 'address' | 'vatDefaultRate' | 'language' | 'planId'>>) => {
    if (!tenant?.id) return;
    try {
      await updateDoc(doc(db, 'tenants', tenant.id), {
        ...patch,
        updatedAt: serverTimestamp(),
      });
      await refresh();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `tenants/${tenant.id}`);
    }
  }, [tenant?.id, refresh]);

  const exportTenantBackup = useCallback(() => {
    const payload = {
      exportedAt: new Date().toISOString(),
      tenant,
      branches,
      products,
      serials,
      customers,
      suppliers,
      sales,
      returns,
      purchaseOrders,
      orders,
      ledgerEntries,
      accounts,
      journals,
      shifts,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `retailflow-backup-${tenant?.name?.toLowerCase().replace(/\s+/g, '-') || 'store'}-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }, [tenant, branches, products, serials, customers, suppliers, sales, returns, purchaseOrders, orders, ledgerEntries, accounts, journals, shifts]);

  // Keep TS usage clean if Timestamp imported
  void Timestamp;

  return {
    authReady,
    user,
    userProfile,
    tenant,
    member,
    members,
    branches,
    activeBranchId,
    setActiveBranchId,
    products,
    serials,
    stockMovements,
    shifts,
    activeShift,
    sales,
    tickets,
    returns,
    customers,
    suppliers,
    ledgerEntries,
    purchaseOrders,
    orders,
    accounts,
    journals,
    auditLogs,
    loadingData,
    errorBanner,
    setErrorBanner,
    isOnline,
    offlineQueue,
    signInWithGoogle,
    logout,
    createWorkspace,
    refresh,
    loadSampleData,
    completeSale,
    syncOfflineQueue,
    holdTicket,
    deleteTicket,
    openShift,
    adjustShiftCash,
    closeShift,
    processReturn,
    saveProduct,
    adjustStock,
    addSerialNumber,
    saveCustomer,
    recordDuePayment,
    saveSupplier,
    createPurchaseOrder,
    receivePurchaseOrder,
    createOrder,
    updateOrder,
    postManualJournal,
    saveBranch,
    updateTenantSettings,
    exportTenantBackup,
  };
}

export type RetailStore = ReturnType<typeof useRetailStore>;
