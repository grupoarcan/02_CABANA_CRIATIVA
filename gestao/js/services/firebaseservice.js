import { auth, db } from '../../../firebase-config.js';
import { onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/10.12.4/firebase-auth.js';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  serverTimestamp,
  setDoc,
  writeBatch,
} from 'https://www.gstatic.com/firebasejs/10.12.4/firebase-firestore.js';

const APP_ID = 'gestao';
const META_COLLECTION = 'meta';
const CONFIG_DOC_ID = 'config';
const STATE_DOC_ID = 'state';

function requireUid(uid) {
  if (!uid) {
    throw new Error('Usuário não autenticado.');
  }
}

function appRootRef(uid) {
  requireUid(uid);
  return doc(db, 'users', uid, 'apps', APP_ID);
}

function configRef(uid) {
  return doc(db, 'users', uid, 'apps', APP_ID, META_COLLECTION, CONFIG_DOC_ID);
}

function stateRef(uid) {
  return doc(db, 'users', uid, 'apps', APP_ID, META_COLLECTION, STATE_DOC_ID);
}

function collectionRef(uid, key) {
  return collection(db, 'users', uid, 'apps', APP_ID, key);
}


function sanitizeFirestoreValue(value) {
  if (value === undefined || typeof value === 'function' || typeof value === 'symbol') return undefined;
  if (value === null) return null;
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  if (typeof value !== 'object') return value;
  if (value instanceof Date) return value;
  if (Array.isArray(value)) {
    return value.map((item) => {
      const clean = sanitizeFirestoreValue(item);
      return clean === undefined ? null : clean;
    });
  }

  const cleaned = {};
  Object.entries(value).forEach(([key, item]) => {
    const clean = sanitizeFirestoreValue(item);
    if (clean !== undefined) cleaned[key] = clean;
  });
  return cleaned;
}

function sanitizeFirestorePayload(payload = {}) {
  const clean = sanitizeFirestoreValue(payload);
  return clean && typeof clean === 'object' && !Array.isArray(clean) ? clean : {};
}

function withTimestamps(payload = {}, preserveCreatedAt = null) {
  const safePayload = sanitizeFirestorePayload(payload);
  return {
    ...safePayload,
    createdAt: preserveCreatedAt || payload.createdAt || serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

function sanitizeForSave(items = []) {
  return items.map((item) => {
    const clone = sanitizeFirestorePayload(item);
    delete clone.createdAt;
    delete clone.updatedAt;
    return clone;
  });
}

export function getCurrentUser() {
  return auth.currentUser || null;
}

export function getCurrentUid() {
  return auth.currentUser?.uid || null;
}

export function watchAuth(callback) {
  return onAuthStateChanged(auth, (user) => {
    callback?.(user || null);
  });
}

export async function ensureAppRoot(uid = getCurrentUid()) {
  requireUid(uid);

  const user = getCurrentUser();

  if (user?.uid) {
    await setDoc(
      doc(db, 'users', uid),
      {
        email: user.email || '',
        displayName: user.displayName || '',
        nome: user.displayName || '',
        lastLoginAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  }

  const currentApp = await getDoc(appRootRef(uid));
  if (currentApp.exists()) {
    await setDoc(
      appRootRef(uid),
      {
        appId: APP_ID,
        initialized: true,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
    return;
  }

  await setDoc(
    appRootRef(uid),
    {
      appId: APP_ID,
      plan: 'free',
      role: 'user',
      subscriptionStatus: 'active',
      initialized: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );
}

export async function saveConfig(config, uid = getCurrentUid()) {
  requireUid(uid);
  await ensureAppRoot(uid);

  await setDoc(
    configRef(uid),
    withTimestamps(
      {
        ...config,
      }
    ),
    { merge: true }
  );
}

export async function loadConfig(uid = getCurrentUid()) {
  requireUid(uid);

  const snap = await getDoc(configRef(uid));
  if (!snap.exists()) return null;

  return {
    id: snap.id,
    ...snap.data(),
  };
}

export async function saveStateSnapshot(state, uid = getCurrentUid()) {
  requireUid(uid);
  await ensureAppRoot(uid);

  const payload = {
    user: state.user || null,
    config: state.config || null,
    lastCalc: state.lastCalc || null,
    draftQuoteItems: Array.isArray(state.draftQuoteItems) ? state.draftQuoteItems : [],
    savedAt: serverTimestamp(),
  };

  await setDoc(stateRef(uid), withTimestamps(payload), { merge: true });
}

export async function loadStateSnapshot(uid = getCurrentUid()) {
  requireUid(uid);

  const snap = await getDoc(stateRef(uid));
  if (!snap.exists()) return null;

  return snap.data();
}

export async function replaceCollection(key, items = [], uid = getCurrentUid()) {
  requireUid(uid);
  await ensureAppRoot(uid);

  const ref = collectionRef(uid, key);
  const existing = await getDocs(ref);
  const batch = writeBatch(db);

  existing.forEach((docSnap) => {
    batch.delete(docSnap.ref);
  });

  sanitizeForSave(items).forEach((item) => {
    const itemId = item.id || doc(ref).id;
    const itemRef = doc(db, 'users', uid, 'apps', APP_ID, key, itemId);
    batch.set(itemRef, withTimestamps({ ...item, id: itemId }));
  });

  await batch.commit();
}

export async function loadCollection(key, uid = getCurrentUid()) {
  requireUid(uid);

  const ref = collectionRef(uid, key);
  const snap = await getDocs(ref);

  return snap.docs.map((docSnap) => ({
    id: docSnap.id,
    ...docSnap.data(),
  }));
}

export async function saveRecord(key, record, uid = getCurrentUid()) {
  requireUid(uid);
  await ensureAppRoot(uid);

  const recordId = record.id || doc(collectionRef(uid, key)).id;
  const recordRef = doc(db, 'users', uid, 'apps', APP_ID, key, recordId);

  const existing = await getDoc(recordRef);
  const createdAt = existing.exists() ? existing.data()?.createdAt || null : null;

  await setDoc(
    recordRef,
    withTimestamps(
      {
        ...record,
        id: recordId,
      },
      createdAt
    ),
    { merge: true }
  );

  return recordId;
}

export async function deleteRecord(key, recordId, uid = getCurrentUid()) {
  requireUid(uid);
  if (!recordId) throw new Error('ID do registro não informado.');

  const recordRef = doc(db, 'users', uid, 'apps', APP_ID, key, recordId);
  await deleteDoc(recordRef);
}

export async function loadWorkspace(uid = getCurrentUid()) {
  requireUid(uid);

  const [
    config,
    snapshot,
    stock,
    fixedCosts,
    equipment,
    team,
    customers,
    quotes,
    orders,
    productPresets,
  ] = await Promise.all([
    loadConfig(uid),
    loadStateSnapshot(uid),
    loadCollection('stock', uid),
    loadCollection('fixedCosts', uid),
    loadCollection('equipment', uid),
    loadCollection('team', uid),
    loadCollection('customers', uid),
    loadCollection('quotes', uid),
    loadCollection('orders', uid),
    loadCollection('productPresets', uid),
  ]);

  return {
    config: config || null,
    snapshot: snapshot || null,
    stock,
    fixedCosts,
    equipment,
    team,
    customers,
    quotes,
    orders,
    productPresets,
  };
}

export async function saveWorkspace(state, uid = getCurrentUid()) {
  requireUid(uid);
  await ensureAppRoot(uid);

  await Promise.all([
    saveConfig(state.config || {}, uid),
    saveStateSnapshot(state, uid),
    replaceCollection('stock', state.stock || [], uid),
    replaceCollection('fixedCosts', state.fixedCosts || [], uid),
    replaceCollection('equipment', state.equipment || [], uid),
    replaceCollection('team', state.team || [], uid),
    replaceCollection('customers', state.customers || [], uid),
    replaceCollection('quotes', state.quotes || [], uid),
    replaceCollection('orders', state.orders || [], uid),
    replaceCollection('productPresets', state.productPresets || [], uid),
  ]);

  return true;
}

export async function bootstrapUserWorkspace(uid = getCurrentUid()) {
  requireUid(uid);
  await ensureAppRoot(uid);

  const [configSnap, stateSnap] = await Promise.all([
    getDoc(configRef(uid)),
    getDoc(stateRef(uid)),
  ]);

  if (!configSnap.exists()) {
    await saveConfig(
      {
        profile: 'principal',
        workingDays: [1, 2, 3, 4, 5],
        hoursPerDay: 8,
        wasteFactor: 1.1,
        profitTarget: 50,
        currency: 'BRL',
        locale: 'pt-BR',
      },
      uid
    );
  }

  if (!stateSnap.exists()) {
    await saveStateSnapshot(
      {
        user: {
          id: uid,
          name: auth.currentUser?.displayName || 'Usuário Cabana',
          salon: 'Cabana Criativa',
          email: auth.currentUser?.email || null,
          plan: 'free',
          modules: {
            dashboard: true,
            stock: true,
            company: true,
            calc: true,
            quotes: true,
            premium: false,
          },
        },
        config: {
          profile: 'principal',
          workingDays: [1, 2, 3, 4, 5],
          hoursPerDay: 8,
          wasteFactor: 1.1,
          profitTarget: 50,
          currency: 'BRL',
          locale: 'pt-BR',
        },
        lastCalc: null,
      },
      uid
    );
  }

  return true;
}

export async function loadGlobalGestaoQuoteSettings() {
  try {
    const snap = await getDoc(doc(db, 'settings', 'gestaoQuotes'));
    if (!snap.exists()) return null;
    const data = snap.data() || {};
    return {
      statuses: Array.isArray(data.statuses) ? data.statuses : [],
      templates: data.templates && typeof data.templates === 'object' ? data.templates : {},
    };
  } catch (error) {
    console.warn('Falha ao carregar configurações globais de orçamentos:', error);
    return null;
  }
}


export async function saveGlobalGestaoQuoteSettings(settings = {}) {
  const payload = sanitizeFirestorePayload({
    statuses: Array.isArray(settings.statuses) ? settings.statuses : [],
    templates: settings.templates && typeof settings.templates === 'object' ? settings.templates : {},
    updatedAt: serverTimestamp(),
  });

  await setDoc(doc(db, 'settings', 'gestaoQuotes'), payload, { merge: true });
  return true;
}
