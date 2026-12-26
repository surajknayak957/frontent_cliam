import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  collection,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  deleteDoc,
  where,
  writeBatch,
  Timestamp,
} from 'firebase/firestore';
import {
  INITIAL_AUDIT_EVENTS,
  INITIAL_BILL_ITEMS,
  INITIAL_CLAIMS,
  INITIAL_DOCUMENTS,
  INITIAL_RBAC_RULES,
  INITIAL_STAFF,
  ROLE_META,
} from '../data/seedData';
import { auth, db, googleProvider } from '../lib/firebase';
import { handleFirestoreError, isQuotaError, OperationType, testConnection } from '../lib/firestoreErrors';
import { sanitizeId } from '../lib/format';
import type {
  AppRoute,
  AuditEvent,
  BillLineItem,
  CashlessClaim,
  ClaimDocument,
  ClaimStage,
  LanguageCode,
  RbacRule,
  StaffDirectoryEntry,
  ToastMessage,
  UserRole,
} from '../types';

const VALID_ROUTES: AppRoute[] = [
  'landing',
  'login',
  'register',
  'forgot-password',
  'dashboard',
  'register-claim',
  'claim-details',
  'final-bill',
  'documents-reports',
  'users-rbac',
];

function parseHashRoute(): AppRoute {
  const hash = window.location.hash.replace(/^#\/?/, '').split('?')[0] as AppRoute;
  if (VALID_ROUTES.includes(hash)) return hash;
  return 'landing';
}

function tsToIso(val: unknown): string {
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === 'string' && val.length > 0) return val;
  return new Date().toISOString();
}

export interface ClaimFlowContextValue {
  route: AppRoute;
  navigate: (next: AppRoute, claimId?: string) => void;
  darkMode: boolean;
  toggleDarkMode: () => void;
  language: LanguageCode;
  setLanguage: (lang: LanguageCode) => void;
  role: UserRole;
  setRole: (role: UserRole) => void;
  sidebarOpen: boolean;
  setSidebarOpen: (open: boolean) => void;
  toggleSidebar: () => void;
  authReady: boolean;
  firebaseUser: User | null;
  cloudSynced: boolean;
  cloudLoading: boolean;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  syncSampleDataToCloud: () => Promise<void>;
  claims: CashlessClaim[];
  selectedClaimId: string;
  selectedClaim: CashlessClaim | undefined;
  setSelectedClaimId: (id: string) => void;
  auditEvents: AuditEvent[];
  billItems: BillLineItem[];
  documents: ClaimDocument[];
  staffDirectory: StaffDirectoryEntry[];
  rbacRules: RbacRule[];
  registerNewClaim: (
    claimData: Omit<CashlessClaim, 'id' | 'claimNumber' | 'ownerId' | 'createdAtIso' | 'updatedAtIso'>,
    initialFiles: { fileName: string; sizeLabel: string; docType: string }[],
  ) => Promise<CashlessClaim>;
  updateClaimAdjudication: (
    claimId: string,
    updates: {
      stage?: ClaimStage;
      initialApprovedAmount?: number;
      finalApprovedAmount?: number;
      availableFloater?: number;
      slaPaused?: boolean;
      denialReason?: string;
      notes?: string;
    },
    auditTitle: string,
    auditDetail: string,
  ) => Promise<void>;
  saveBillItemsForClaim: (
    claimId: string,
    items: BillLineItem[],
    finalApprovedAmount: number,
    approveClaim: boolean,
  ) => Promise<void>;
  addClaimDocument: (
    claimId: string,
    docMeta: { fileName: string; docType: string; sizeLabel: string; notes: string },
  ) => Promise<void>;
  verifyDocument: (claimId: string, docId: string) => Promise<void>;
  addStaffMember: (entry: Omit<StaffDirectoryEntry, 'id' | 'ownerId' | 'createdAtIso'>) => Promise<void>;
  toggleStaffStatus: (staffId: string) => Promise<void>;
  deleteStaffMember: (staffId: string) => Promise<void>;
  updateRbacCell: (ruleId: string, field: keyof Pick<RbacRule, 'adminAccess' | 'deskAccess' | 'moAccess' | 'seniorMoAccess' | 'accountsAccess' | 'insurerAccess'>, value: string) => Promise<void>;
  toasts: ToastMessage[];
  pushToast: (tone: ToastMessage['tone'], text: string) => void;
  dismissToast: (id: string) => void;
}

const ClaimFlowContext = createContext<ClaimFlowContextValue | null>(null);

export function ClaimFlowProvider({ children }: { children: React.ReactNode }) {
  const [route, setRoute] = useState<AppRoute>(() => parseHashRoute());
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('claimflow-theme') === 'dark';
    } catch {
      return false;
    }
  });
  const [language, setLanguage] = useState<LanguageCode>('EN');
  const [role, setRole] = useState<UserRole>('Administrator');
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(true);
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [cloudSynced, setCloudSynced] = useState<boolean>(false);
  const [cloudLoading, setCloudLoading] = useState<boolean>(false);

  const [claims, setClaims] = useState<CashlessClaim[]>(INITIAL_CLAIMS);
  const [selectedClaimId, setSelectedClaimId] = useState<string>(INITIAL_CLAIMS[0].id);
  const [auditEvents, setAuditEvents] = useState<AuditEvent[]>(INITIAL_AUDIT_EVENTS);
  const [billItems, setBillItems] = useState<BillLineItem[]>(INITIAL_BILL_ITEMS);
  const [documents, setDocuments] = useState<ClaimDocument[]>(INITIAL_DOCUMENTS);
  const [staffDirectory, setStaffDirectory] = useState<StaffDirectoryEntry[]>(INITIAL_STAFF);
  const [rbacRules, setRbacRules] = useState<RbacRule[]>(INITIAL_RBAC_RULES);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const pushToast = useCallback((tone: ToastMessage['tone'], text: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { id, tone, text }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Sync dark mode class on <html>
  useEffect(() => {
    const el = document.documentElement;
    if (darkMode) {
      el.classList.add('dark');
    } else {
      el.classList.remove('dark');
    }
    try {
      localStorage.setItem('claimflow-theme', darkMode ? 'dark' : 'light');
    } catch {
      // ignore storage errors
    }
  }, [darkMode]);

  // Sync hash routing
  useEffect(() => {
    const onHashChange = () => setRoute(parseHashRoute());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const navigate = useCallback((next: AppRoute, claimId?: string) => {
    if (claimId) setSelectedClaimId(claimId);
    setRoute(next);
    window.location.hash = `#/${next}`;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  // Test Firestore connection once on boot
  useEffect(() => {
    void testConnection();
  }, []);

  // Load user's scoped Firestore data when signed in
  const loadCloudData = useCallback(
    async (user: User) => {
      setCloudLoading(true);
      const uid = user.uid;
      try {
        const claimsSnap = await getDocs(
          query(collection(db, 'claims'), where('ownerId', '==', uid), limit(50)),
        );
        const staffSnap = await getDocs(
          query(collection(db, 'staffDirectory'), where('ownerId', '==', uid), limit(50)),
        );
        const rbacSnap = await getDocs(
          query(collection(db, 'rbacMatrix'), where('ownerId', '==', uid), limit(50)),
        );

        if (!claimsSnap.empty) {
          const loadedClaims: CashlessClaim[] = claimsSnap.docs.map((d) => {
            const x = d.data();
            return {
              id: d.id,
              claimNumber: String(x.claimNumber || d.id),
              memberId: String(x.memberId || ''),
              memberName: String(x.memberName || ''),
              relation: String(x.relation || 'SELF'),
              genderAge: String(x.genderAge || ''),
              corporate: String(x.corporate || ''),
              employeeNo: String(x.employeeNo || ''),
              coverWindow: String(x.coverWindow || ''),
              policyNumber: String(x.policyNumber || ''),
              insurer: String(x.insurer || ''),
              hospital: String(x.hospital || ''),
              rohiniId: String(x.rohiniId || ''),
              treatingDoctor: String(x.treatingDoctor || ''),
              roomCategory: String(x.roomCategory || ''),
              roomRentPerDay: Number(x.roomRentPerDay || 0),
              roomRentLimitPerDay: Number(x.roomRentLimitPerDay || 0),
              totalSumInsured: Number(x.totalSumInsured || 0),
              availableFloater: Number(x.availableFloater || 0),
              admissionDate: String(x.admissionDate || ''),
              diagnosis: String(x.diagnosis || ''),
              treatmentLine: String(x.treatmentLine || ''),
              estimatedAmount: Number(x.estimatedAmount || 0),
              initialApprovedAmount: Number(x.initialApprovedAmount || 0),
              finalApprovedAmount: Number(x.finalApprovedAmount || 0),
              coPayPercent: Number(x.coPayPercent || 0),
              stage: (x.stage as ClaimStage) || 'Registered',
              slaMinutesElapsed: Number(x.slaMinutesElapsed || 0),
              slaPaused: Boolean(x.slaPaused),
              denialReason: String(x.denialReason || ''),
              notes: String(x.notes || ''),
              branch: String(x.branch || 'Begumpet HQ'),
              ownerId: String(x.ownerId || uid),
              createdAtIso: tsToIso(x.createdAt),
              updatedAtIso: tsToIso(x.updatedAt),
            };
          });
          setClaims(loadedClaims);
          setSelectedClaimId(loadedClaims[0].id);

          // Fetch subcollections for the active claim (bounded)
          const firstClaimId = loadedClaims[0].id;
          const [evSnap, billSnap, docSnap] = await Promise.all([
            getDocs(query(collection(db, 'claims', firstClaimId, 'auditEvents'), limit(50))),
            getDocs(query(collection(db, 'claims', firstClaimId, 'billItems'), limit(50))),
            getDocs(query(collection(db, 'claims', firstClaimId, 'documents'), limit(50))),
          ]);

          if (!evSnap.empty) {
            setAuditEvents(
              evSnap.docs
                .map((d) => {
                  const x = d.data();
                  return {
                    id: d.id,
                    claimId: firstClaimId,
                    title: String(x.title || ''),
                    actorName: String(x.actorName || ''),
                    actorRole: String(x.actorRole || ''),
                    branch: String(x.branch || ''),
                    detail: String(x.detail || ''),
                    createdBy: String(x.createdBy || uid),
                    createdAtIso: tsToIso(x.createdAt),
                  };
                })
                .sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso)),
            );
          }

          if (!billSnap.empty) {
            setBillItems(
              billSnap.docs
                .map((d) => {
                  const x = d.data();
                  return {
                    id: d.id,
                    claimId: firstClaimId,
                    category: String(x.category || ''),
                    description: String(x.description || ''),
                    qty: Number(x.qty || 1),
                    billed: Number(x.billed || 0),
                    deducted: Number(x.deducted || 0),
                    reason: String(x.reason || ''),
                    admissible: Number(x.admissible || 0),
                    exemptFromRatio: Boolean(x.exemptFromRatio),
                    nonPayableDeduction: Number(x.nonPayableDeduction || 0),
                    sortOrder: Number(x.sortOrder || 0),
                    updatedBy: String(x.updatedBy || uid),
                    updatedAtIso: tsToIso(x.updatedAt),
                  };
                })
                .sort((a, b) => a.sortOrder - b.sortOrder),
            );
          }

          if (!docSnap.empty) {
            setDocuments(
              docSnap.docs
                .map((d) => {
                  const x = d.data();
                  return {
                    id: d.id,
                    claimId: firstClaimId,
                    fileName: String(x.fileName || ''),
                    docType: String(x.docType || ''),
                    version: Number(x.version || 1),
                    sizeLabel: String(x.sizeLabel || '1.0 MB'),
                    uploadedBy: String(x.uploadedBy || ''),
                    status: (x.status as ClaimDocument['status']) || 'Active',
                    notes: String(x.notes || ''),
                    ownerId: String(x.ownerId || uid),
                    createdAtIso: tsToIso(x.createdAt),
                  };
                })
                .sort((a, b) => b.version - a.version),
            );
          }

          setCloudSynced(true);
        }

        if (!staffSnap.empty) {
          setStaffDirectory(
            staffSnap.docs.map((d) => {
              const x = d.data();
              return {
                id: d.id,
                employeeId: String(x.employeeId || d.id),
                fullName: String(x.fullName || ''),
                role: (x.role as UserRole) || 'Desk Executive',
                branch: String(x.branch || ''),
                department: String(x.department || ''),
                status: (x.status as StaffDirectoryEntry['status']) || 'Active',
                ownerId: String(x.ownerId || uid),
                createdAtIso: tsToIso(x.createdAt),
              };
            }),
          );
        }

        if (!rbacSnap.empty) {
          setRbacRules(
            rbacSnap.docs
              .map((d) => {
                const x = d.data();
                return {
                  id: d.id,
                  capability: String(x.capability || ''),
                  adminAccess: String(x.adminAccess || '—'),
                  deskAccess: String(x.deskAccess || '—'),
                  moAccess: String(x.moAccess || '—'),
                  seniorMoAccess: String(x.seniorMoAccess || '—'),
                  accountsAccess: String(x.accountsAccess || '—'),
                  insurerAccess: String(x.insurerAccess || '—'),
                  sortOrder: Number(x.sortOrder || 0),
                  ownerId: String(x.ownerId || uid),
                  updatedAtIso: tsToIso(x.updatedAt),
                };
              })
              .sort((a, b) => a.sortOrder - b.sortOrder),
          );
        }
      } catch (error) {
        if (isQuotaError(error)) {
          pushToast('warning', 'Daily Firestore free-tier quota reached. Displaying local workspace data.');
        } else {
          console.error('Could not load cloud data:', error);
        }
      } finally {
        setCloudLoading(false);
      }
    },
    [pushToast],
  );

  // Subscribe to Auth state
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (user) {
        void loadCloudData(user);
      } else {
        setCloudSynced(false);
      }
    });
    return unsub;
  }, [loadCloudData]);

  const signInWithGoogle = useCallback(async () => {
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const user = result.user;
      pushToast('success', `Signed in as ${user.displayName || user.email}`);
      if (user.emailVerified) {
        try {
          const userRef = doc(db, 'users', sanitizeId(user.uid, 'user'));
          await setDoc(
            userRef,
            {
              uid: user.uid,
              displayName: (user.displayName || 'ClaimFlow User').slice(0, 120),
              email: (user.email || 'user@example.com').slice(0, 180),
              role: user.email === 'surajknayak957@gmail.com' ? 'Administrator' : 'Desk Executive',
              branch: 'Begumpet HQ',
              department: 'Cashless Pre-Auth Desk',
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            },
            { merge: true },
          );
        } catch {
          // Existing profile may already exist; ignore duplicate create constraint silently
        }
      }
      navigate('dashboard');
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Google Sign-In failed.';
      if (!msg.includes('popup-closed-by-user')) {
        pushToast('error', `Sign-in failed: ${msg}`);
      }
    }
  }, [navigate, pushToast]);

  const signOutUser = useCallback(async () => {
    try {
      await signOut(auth);
      setCloudSynced(false);
      pushToast('info', 'Signed out of ClaimFlow.');
      navigate('login');
    } catch (error) {
      pushToast('error', 'Failed to sign out.');
      console.error(error);
    }
  }, [navigate, pushToast]);

  // Explicit user-triggered sample data seed to Firestore (<= 10 core docs per batch rule)
  const syncSampleDataToCloud = useCallback(async () => {
    if (!firebaseUser) {
      pushToast('warning', 'Please sign in with Google first to save workspace data to Firestore.');
      return;
    }
    const uid = firebaseUser.uid;
    setCloudLoading(true);
    try {
      const batch = writeBatch(db);
      for (const c of INITIAL_CLAIMS) {
        const cid = sanitizeId(c.id);
        batch.set(doc(db, 'claims', cid), {
          claimNumber: c.claimNumber,
          memberId: c.memberId,
          memberName: c.memberName,
          relation: c.relation,
          genderAge: c.genderAge,
          corporate: c.corporate,
          employeeNo: c.employeeNo,
          coverWindow: c.coverWindow,
          policyNumber: c.policyNumber,
          insurer: c.insurer,
          hospital: c.hospital,
          rohiniId: c.rohiniId,
          treatingDoctor: c.treatingDoctor,
          roomCategory: c.roomCategory,
          roomRentPerDay: c.roomRentPerDay,
          roomRentLimitPerDay: c.roomRentLimitPerDay,
          totalSumInsured: c.totalSumInsured,
          availableFloater: c.availableFloater,
          admissionDate: c.admissionDate,
          diagnosis: c.diagnosis,
          treatmentLine: c.treatmentLine,
          estimatedAmount: c.estimatedAmount,
          initialApprovedAmount: c.initialApprovedAmount,
          finalApprovedAmount: c.finalApprovedAmount,
          coPayPercent: c.coPayPercent,
          stage: c.stage,
          slaMinutesElapsed: c.slaMinutesElapsed,
          slaPaused: c.slaPaused,
          denialReason: c.denialReason,
          notes: c.notes,
          branch: c.branch,
          ownerId: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();

      const subBatch = writeBatch(db);
      const firstId = INITIAL_CLAIMS[0].id;
      for (const b of INITIAL_BILL_ITEMS) {
        subBatch.set(doc(db, 'claims', firstId, 'billItems', sanitizeId(b.id)), {
          category: b.category,
          description: b.description,
          qty: b.qty,
          billed: b.billed,
          deducted: b.deducted,
          reason: b.reason,
          admissible: b.admissible,
          exemptFromRatio: b.exemptFromRatio,
          nonPayableDeduction: b.nonPayableDeduction,
          sortOrder: b.sortOrder,
          updatedBy: uid,
          updatedAt: serverTimestamp(),
        });
      }
      for (const ev of INITIAL_AUDIT_EVENTS.filter((e) => e.claimId === firstId)) {
        subBatch.set(doc(db, 'claims', firstId, 'auditEvents', sanitizeId(ev.id)), {
          title: ev.title,
          actorName: ev.actorName,
          actorRole: ev.actorRole,
          branch: ev.branch,
          detail: ev.detail,
          createdBy: uid,
          createdAt: serverTimestamp(),
        });
      }
      for (const d of INITIAL_DOCUMENTS) {
        subBatch.set(doc(db, 'claims', d.claimId, 'documents', sanitizeId(d.id)), {
          fileName: d.fileName,
          docType: d.docType,
          version: d.version,
          sizeLabel: d.sizeLabel,
          uploadedBy: d.uploadedBy,
          status: d.status,
          notes: d.notes,
          ownerId: uid,
          createdAt: serverTimestamp(),
        });
      }
      await subBatch.commit();

      const orgBatch = writeBatch(db);
      for (const s of INITIAL_STAFF) {
        orgBatch.set(doc(db, 'staffDirectory', sanitizeId(s.id)), {
          employeeId: s.employeeId,
          fullName: s.fullName,
          role: s.role,
          branch: s.branch,
          department: s.department,
          status: s.status,
          ownerId: uid,
          createdAt: serverTimestamp(),
        });
      }
      for (const r of INITIAL_RBAC_RULES) {
        orgBatch.set(doc(db, 'rbacMatrix', sanitizeId(r.id)), {
          capability: r.capability,
          adminAccess: r.adminAccess,
          deskAccess: r.deskAccess,
          moAccess: r.moAccess,
          seniorMoAccess: r.seniorMoAccess,
          accountsAccess: r.accountsAccess,
          insurerAccess: r.insurerAccess,
          sortOrder: r.sortOrder,
          ownerId: uid,
          updatedAt: serverTimestamp(),
        });
      }
      await orgBatch.commit();

      setCloudSynced(true);
      pushToast('success', 'Workspace data synced to Cloud Firestore.');
    } catch (error) {
      if (isQuotaError(error)) {
        pushToast('warning', 'Firestore free-tier quota exceeded.');
      } else {
        handleFirestoreError(error, OperationType.WRITE, 'claims');
      }
    } finally {
      setCloudLoading(false);
    }
  }, [firebaseUser, pushToast]);

  const registerNewClaim = useCallback(
    async (
      claimData: Omit<CashlessClaim, 'id' | 'claimNumber' | 'ownerId' | 'createdAtIso' | 'updatedAtIso'>,
      initialFiles: { fileName: string; sizeLabel: string; docType: string }[],
    ): Promise<CashlessClaim> => {
      const nextNum = 4201 + Math.max(0, claims.length - INITIAL_CLAIMS.length);
      const claimNumber = `AM-HYD-2627-0${nextNum}`;
      const nowIso = new Date().toISOString();
      const uid = firebaseUser?.uid || 'demo';

      const newClaim: CashlessClaim = {
        ...claimData,
        id: claimNumber,
        claimNumber,
        ownerId: uid,
        createdAtIso: nowIso,
        updatedAtIso: nowIso,
      };

      const actor = ROLE_META[role];
      const newAudit: AuditEvent = {
        id: `ev-${Date.now()}`,
        claimId: claimNumber,
        title: `Claim Registered (${claimNumber})`,
        actorName: actor.name,
        actorRole: role,
        branch: claimData.branch,
        detail: `Cover Verified • Routed to Medical Officer queue`,
        createdBy: uid,
        createdAtIso: nowIso,
      };

      const newDocs: ClaimDocument[] = initialFiles.map((f, idx) => ({
        id: `doc-${Date.now()}-${idx}`,
        claimId: claimNumber,
        fileName: f.fileName,
        docType: f.docType,
        version: 1,
        sizeLabel: f.sizeLabel,
        uploadedBy: actor.name,
        status: 'Active',
        notes: 'Uploaded during 9-step claim intake',
        ownerId: uid,
        createdAtIso: nowIso,
      }));

      setClaims((prev) => [newClaim, ...prev]);
      setAuditEvents((prev) => [newAudit, ...prev]);
      if (newDocs.length > 0) setDocuments((prev) => [...newDocs, ...prev]);
      setSelectedClaimId(claimNumber);

      if (firebaseUser) {
        try {
          await setDoc(doc(db, 'claims', claimNumber), {
            claimNumber: newClaim.claimNumber,
            memberId: newClaim.memberId,
            memberName: newClaim.memberName,
            relation: newClaim.relation,
            genderAge: newClaim.genderAge,
            corporate: newClaim.corporate,
            employeeNo: newClaim.employeeNo,
            coverWindow: newClaim.coverWindow,
            policyNumber: newClaim.policyNumber,
            insurer: newClaim.insurer,
            hospital: newClaim.hospital,
            rohiniId: newClaim.rohiniId,
            treatingDoctor: newClaim.treatingDoctor,
            roomCategory: newClaim.roomCategory,
            roomRentPerDay: newClaim.roomRentPerDay,
            roomRentLimitPerDay: newClaim.roomRentLimitPerDay,
            totalSumInsured: newClaim.totalSumInsured,
            availableFloater: newClaim.availableFloater,
            admissionDate: newClaim.admissionDate,
            diagnosis: newClaim.diagnosis,
            treatmentLine: newClaim.treatmentLine,
            estimatedAmount: newClaim.estimatedAmount,
            initialApprovedAmount: newClaim.initialApprovedAmount,
            finalApprovedAmount: newClaim.finalApprovedAmount,
            coPayPercent: newClaim.coPayPercent,
            stage: newClaim.stage,
            slaMinutesElapsed: newClaim.slaMinutesElapsed,
            slaPaused: newClaim.slaPaused,
            denialReason: newClaim.denialReason,
            notes: newClaim.notes,
            branch: newClaim.branch,
            ownerId: uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          await setDoc(doc(db, 'claims', claimNumber, 'auditEvents', newAudit.id), {
            title: newAudit.title,
            actorName: newAudit.actorName,
            actorRole: newAudit.actorRole,
            branch: newAudit.branch,
            detail: newAudit.detail,
            createdBy: uid,
            createdAt: serverTimestamp(),
          });
        } catch (error) {
          if (isQuotaError(error)) {
            pushToast('warning', 'Saved locally. Daily Firestore quota exceeded.');
          } else {
            handleFirestoreError(error, OperationType.CREATE, `claims/${claimNumber}`);
          }
        }
      }

      pushToast('success', `Claim ${claimNumber} registered successfully.`);
      return newClaim;
    },
    [claims.length, firebaseUser, pushToast, role],
  );

  const updateClaimAdjudication = useCallback(
    async (
      claimId: string,
      updates: {
        stage?: ClaimStage;
        initialApprovedAmount?: number;
        finalApprovedAmount?: number;
        availableFloater?: number;
        slaPaused?: boolean;
        denialReason?: string;
        notes?: string;
      },
      auditTitle: string,
      auditDetail: string,
    ) => {
      const nowIso = new Date().toISOString();
      const actor = ROLE_META[role];
      const uid = firebaseUser?.uid || 'demo';

      setClaims((prev) =>
        prev.map((c) => (c.id === claimId ? { ...c, ...updates, updatedAtIso: nowIso } : c)),
      );

      const newAudit: AuditEvent = {
        id: `ev-${Date.now()}`,
        claimId,
        title: auditTitle,
        actorName: actor.name,
        actorRole: role,
        branch: actor.branch,
        detail: auditDetail,
        createdBy: uid,
        createdAtIso: nowIso,
      };
      setAuditEvents((prev) => [newAudit, ...prev]);

      if (firebaseUser) {
        try {
          await updateDoc(doc(db, 'claims', claimId), {
            ...updates,
            updatedAt: serverTimestamp(),
          });
          await setDoc(doc(db, 'claims', claimId, 'auditEvents', newAudit.id), {
            title: newAudit.title,
            actorName: newAudit.actorName,
            actorRole: newAudit.actorRole,
            branch: newAudit.branch,
            detail: newAudit.detail,
            createdBy: uid,
            createdAt: serverTimestamp(),
          });
        } catch (error) {
          if (isQuotaError(error)) {
            pushToast('warning', 'Updated locally. Daily Firestore quota exceeded.');
          } else {
            handleFirestoreError(error, OperationType.UPDATE, `claims/${claimId}`);
          }
        }
      }

      pushToast('success', auditTitle);
    },
    [firebaseUser, pushToast, role],
  );

  const saveBillItemsForClaim = useCallback(
    async (
      claimId: string,
      items: BillLineItem[],
      finalApprovedAmount: number,
      approveClaim: boolean,
    ) => {
      const nowIso = new Date().toISOString();
      const uid = firebaseUser?.uid || 'demo';
      const actor = ROLE_META[role];

      setBillItems((prev) => [
        ...prev.filter((i) => i.claimId !== claimId),
        ...items.map((i, idx) => ({ ...i, sortOrder: idx + 1, updatedBy: uid, updatedAtIso: nowIso })),
      ]);

      if (approveClaim) {
        setClaims((prev) =>
          prev.map((c) =>
            c.id === claimId
              ? {
                  ...c,
                  finalApprovedAmount,
                  stage: 'Finally Approved',
                  slaPaused: false,
                  updatedAtIso: nowIso,
                }
              : c,
          ),
        );
        const ev: AuditEvent = {
          id: `ev-${Date.now()}`,
          claimId,
          title: `Final Bill Approved (₹${Math.round(finalApprovedAmount).toLocaleString('en-IN')})`,
          actorName: actor.name,
          actorRole: role,
          branch: actor.branch,
          detail: `${items.length} line items reconciled with room-rent ratio`,
          createdBy: uid,
          createdAtIso: nowIso,
        };
        setAuditEvents((prev) => [ev, ...prev]);

        if (firebaseUser) {
          try {
            const batch = writeBatch(db);
            for (const [idx, item] of items.entries()) {
              batch.set(doc(db, 'claims', claimId, 'billItems', sanitizeId(item.id)), {
                category: item.category,
                description: item.description,
                qty: item.qty,
                billed: item.billed,
                deducted: item.deducted,
                reason: item.reason,
                admissible: item.admissible,
                exemptFromRatio: item.exemptFromRatio,
                nonPayableDeduction: item.nonPayableDeduction,
                sortOrder: idx + 1,
                updatedBy: uid,
                updatedAt: serverTimestamp(),
              });
            }
            batch.update(doc(db, 'claims', claimId), {
              finalApprovedAmount,
              stage: 'Finally Approved',
              slaPaused: false,
              updatedAt: serverTimestamp(),
            });
            batch.set(doc(db, 'claims', claimId, 'auditEvents', ev.id), {
              title: ev.title,
              actorName: ev.actorName,
              actorRole: ev.actorRole,
              branch: ev.branch,
              detail: ev.detail,
              createdBy: uid,
              createdAt: serverTimestamp(),
            });
            await batch.commit();
          } catch (error) {
            if (isQuotaError(error)) {
              pushToast('warning', 'Saved locally. Daily Firestore quota exceeded.');
            } else {
              handleFirestoreError(error, OperationType.WRITE, `claims/${claimId}/billItems`);
            }
          }
        }
        pushToast('success', `Final bill approved at ₹${Math.round(finalApprovedAmount).toLocaleString('en-IN')}.`);
      }
    },
    [firebaseUser, pushToast, role],
  );

  const addClaimDocument = useCallback(
    async (
      claimId: string,
      docMeta: { fileName: string; docType: string; sizeLabel: string; notes: string },
    ) => {
      const uid = firebaseUser?.uid || 'demo';
      const actor = ROLE_META[role];
      const nowIso = new Date().toISOString();
      const existingSame = documents.filter((d) => d.claimId === claimId && d.docType === docMeta.docType);
      const nextVer = existingSame.reduce((max, d) => Math.max(max, d.version), 0) + 1;
      const newDoc: ClaimDocument = {
        id: `doc-${Date.now()}`,
        claimId,
        fileName: docMeta.fileName,
        docType: docMeta.docType,
        version: nextVer,
        sizeLabel: docMeta.sizeLabel,
        uploadedBy: actor.name,
        status: 'Active',
        notes: docMeta.notes || `Uploaded by ${actor.name}`,
        ownerId: uid,
        createdAtIso: nowIso,
      };
      setDocuments((prev) => [
        newDoc,
        ...prev.map((d) =>
          d.claimId === claimId && d.docType === docMeta.docType && d.status === 'Active'
            ? { ...d, status: 'Superseded' as const }
            : d,
        ),
      ]);

      if (firebaseUser) {
        try {
          await setDoc(doc(db, 'claims', claimId, 'documents', newDoc.id), {
            fileName: newDoc.fileName,
            docType: newDoc.docType,
            version: newDoc.version,
            sizeLabel: newDoc.sizeLabel,
            uploadedBy: newDoc.uploadedBy,
            status: newDoc.status,
            notes: newDoc.notes,
            ownerId: uid,
            createdAt: serverTimestamp(),
          });
        } catch (error) {
          if (!isQuotaError(error)) {
            handleFirestoreError(error, OperationType.CREATE, `claims/${claimId}/documents/${newDoc.id}`);
          }
        }
      }
      pushToast('success', `${docMeta.fileName} uploaded as v${nextVer}.`);
    },
    [documents, firebaseUser, pushToast, role],
  );

  const verifyDocument = useCallback(
    async (claimId: string, docId: string) => {
      setDocuments((prev) =>
        prev.map((d) => (d.id === docId ? { ...d, status: 'Verified' } : d)),
      );
      if (firebaseUser) {
        try {
          await updateDoc(doc(db, 'claims', claimId, 'documents', docId), {
            status: 'Verified',
          });
        } catch (error) {
          if (!isQuotaError(error)) {
            handleFirestoreError(error, OperationType.UPDATE, `claims/${claimId}/documents/${docId}`);
          }
        }
      }
      pushToast('success', 'Document marked as Verified.');
    },
    [firebaseUser, pushToast],
  );

  const addStaffMember = useCallback(
    async (entry: Omit<StaffDirectoryEntry, 'id' | 'ownerId' | 'createdAtIso'>) => {
      const uid = firebaseUser?.uid || 'demo';
      const id = sanitizeId(entry.employeeId, `AM-${Date.now()}`);
      const newEntry: StaffDirectoryEntry = {
        ...entry,
        id,
        ownerId: uid,
        createdAtIso: new Date().toISOString(),
      };
      setStaffDirectory((prev) => [newEntry, ...prev]);

      if (firebaseUser) {
        try {
          await setDoc(doc(db, 'staffDirectory', id), {
            employeeId: newEntry.employeeId,
            fullName: newEntry.fullName,
            role: newEntry.role,
            branch: newEntry.branch,
            department: newEntry.department,
            status: newEntry.status,
            ownerId: uid,
            createdAt: serverTimestamp(),
          });
        } catch (error) {
          if (!isQuotaError(error)) {
            handleFirestoreError(error, OperationType.CREATE, `staffDirectory/${id}`);
          }
        }
      }
      pushToast('success', `${entry.fullName} added to directory.`);
    },
    [firebaseUser, pushToast],
  );

  const toggleStaffStatus = useCallback(
    async (staffId: string) => {
      let nextStatus: StaffDirectoryEntry['status'] = 'Active';
      setStaffDirectory((prev) =>
        prev.map((s) => {
          if (s.id !== staffId) return s;
          nextStatus = s.status === 'Active' ? 'Inactive' : 'Active';
          return { ...s, status: nextStatus };
        }),
      );
      if (firebaseUser) {
        try {
          await updateDoc(doc(db, 'staffDirectory', staffId), { status: nextStatus });
        } catch (error) {
          if (!isQuotaError(error)) {
            handleFirestoreError(error, OperationType.UPDATE, `staffDirectory/${staffId}`);
          }
        }
      }
      pushToast('info', `Staff status updated to ${nextStatus}.`);
    },
    [firebaseUser, pushToast],
  );

  const deleteStaffMember = useCallback(
    async (staffId: string) => {
      setStaffDirectory((prev) => prev.filter((s) => s.id !== staffId));
      if (firebaseUser) {
        try {
          await deleteDoc(doc(db, 'staffDirectory', staffId));
        } catch (error) {
          if (!isQuotaError(error)) {
            handleFirestoreError(error, OperationType.DELETE, `staffDirectory/${staffId}`);
          }
        }
      }
      pushToast('info', 'Staff record removed.');
    },
    [firebaseUser, pushToast],
  );

  const updateRbacCell = useCallback(
    async (
      ruleId: string,
      field: keyof Pick<
        RbacRule,
        'adminAccess' | 'deskAccess' | 'moAccess' | 'seniorMoAccess' | 'accountsAccess' | 'insurerAccess'
      >,
      value: string,
    ) => {
      const nowIso = new Date().toISOString();
      setRbacRules((prev) =>
        prev.map((r) => (r.id === ruleId ? { ...r, [field]: value, updatedAtIso: nowIso } : r)),
      );
      if (firebaseUser) {
        try {
          await updateDoc(doc(db, 'rbacMatrix', ruleId), {
            [field]: value,
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          if (!isQuotaError(error)) {
            handleFirestoreError(error, OperationType.UPDATE, `rbacMatrix/${ruleId}`);
          }
        }
      }
    },
    [firebaseUser],
  );

  const selectedClaim = useMemo(
    () => claims.find((c) => c.id === selectedClaimId) || claims[0],
    [claims, selectedClaimId],
  );

  const value: ClaimFlowContextValue = {
    route,
    navigate,
    darkMode,
    toggleDarkMode: () => setDarkMode((d) => !d),
    language,
    setLanguage,
    role,
    setRole,
    sidebarOpen,
    setSidebarOpen,
    toggleSidebar: () => setSidebarOpen((s) => !s),
    authReady,
    firebaseUser,
    cloudSynced,
    cloudLoading,
    signInWithGoogle,
    signOutUser,
    syncSampleDataToCloud,
    claims,
    selectedClaimId,
    selectedClaim,
    setSelectedClaimId,
    auditEvents,
    billItems,
    documents,
    staffDirectory,
    rbacRules,
    registerNewClaim,
    updateClaimAdjudication,
    saveBillItemsForClaim,
    addClaimDocument,
    verifyDocument,
    addStaffMember,
    toggleStaffStatus,
    deleteStaffMember,
    updateRbacCell,
    toasts,
    pushToast,
    dismissToast,
  };

  return <ClaimFlowContext.Provider value={value}>{children}</ClaimFlowContext.Provider>;
}

export function useClaimFlow(): ClaimFlowContextValue {
  const ctx = useContext(ClaimFlowContext);
  if (!ctx) throw new Error('useClaimFlow must be used within ClaimFlowProvider');
  return ctx;
}
