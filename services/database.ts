import {
  addDoc,
  collection,
  doc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  where,
} from "firebase/firestore";
import { db } from "./firebase";
import { auth } from "../utils/auth"; // ✅ Import auth

const firestoreDb = db;

// ==========================================
// TIMEZONE WIB
// ==========================================
const getNowWIB = () => {
  const now = new Date();
  const wibOffset = 7 * 60;
  const utc = now.getTime() + now.getTimezoneOffset() * 60000;
  return new Date(utc + wibOffset * 60000);
};

const toDateStrWIB = (date: Date): string => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
};

// ✅ Ambil desaId dari auth
const getDesaId = (): string | null => {
  const desaId = auth.desaId;
  console.log('📍 [DB] Current desaId:', desaId || 'NULL');
  return desaId || null;
};

// ✅ scopedCollection - pakai auth.desaId
const scopedCollection = (name: string) => {
  const desaId = getDesaId();
  if (!desaId || name === "users") {
    return collection(firestoreDb, name);
  }
  return collection(firestoreDb, "desa", desaId, name);
};

// ✅ scopedDoc - pakai auth.desaId
const scopedDoc = (name: string, id: string) => {
  const desaId = getDesaId();
  if (!desaId || name === "users") {
    return doc(firestoreDb, name, id);
  }
  return doc(firestoreDb, "desa", desaId, name, id);
};

// ==========================================
// CHECK FIREBASE
// ==========================================
async function checkFirebase() {
  try {
    await getDocs(query(collection(firestoreDb, "desa")));
    console.log("✅ Firebase connected");
  } catch (error) {
    console.warn("Firebase connection check failed");
  }
}
checkFirebase();

// ==========================================
// HELPER
// ==========================================
function extractDate(timestamp: any): string {
  if (!timestamp) return "";
  try {
    let date: Date;
    if (timestamp.toDate) date = timestamp.toDate();
    else if (timestamp.seconds) date = new Date(timestamp.seconds * 1000);
    else if (timestamp instanceof Date) date = timestamp;
    else return String(timestamp).split("T")[0];
    return toDateStrWIB(date);
  } catch {
    return "";
  }
}

// ==========================================
// DATABASE SERVICE
// ==========================================
export const databaseService = {
  /**
   * ✅ Setup desa - Simpan ke Firestore + set auth
   */
  setupVillage: async (villageName: string, kkList: any[], nominalIuran: number = 500): Promise<any> => {
    const desaId = auth.desaId;
    if (!desaId) throw new Error("No desaId in auth. Setup desa dulu.");

    console.log('🏗️ [Setup] Setting up village:', { desaId, villageName, kkCount: kkList.length });

    // Simpan data desa
    await setDoc(doc(firestoreDb, "desa", desaId), {
      nama: villageName.trim(),
      nominalIuran,
      updatedAt: serverTimestamp(),
      totalKK: kkList.length,
    }, { merge: true });

    // Simpan KK
    if (kkList.length > 0) {
      const batch = writeBatch(firestoreDb);
      kkList.forEach((kk, index) => {
        const id = kk.id || `KK${String(index + 1).padStart(3, "0")}`;
        batch.set(doc(firestoreDb, "desa", desaId, "kepala_keluarga", id), {
          nama: kk.nama,
          alamat: kk.alamat,
          rt: kk.rt || "",
          qrValue: id,
          updatedAt: serverTimestamp(),
        }, { merge: true });
      });
      await batch.commit();
      console.log('✅ KK saved:', kkList.length);
    }

    return { id: desaId, name: villageName.trim(), nominalIuran };
  },

  /**
   * ✅ Get total KK
   */
  getTotalKK: async (): Promise<number> => {
    try {
      const desaId = getDesaId();
      if (!desaId) {
        console.warn('⚠️ getTotalKK: No desaId');
        return 0;
      }
      const snapshot = await getDocs(scopedCollection("kepala_keluarga"));
      console.log('📊 Total KK:', snapshot.size);
      return snapshot.size;
    } catch (error) {
      console.error('❌ getTotalKK error:', error);
      return 0;
    }
  },

  /**
   * ✅ Get all KK
   */
  getAllKK: async (): Promise<any[]> => {
    try {
      const desaId = getDesaId();
      console.log('🔍 getAllKK - desaId:', desaId);
      
      if (!desaId) {
        console.warn('⚠️ getAllKK: No desaId');
        return [];
      }
      
      const colRef = collection(firestoreDb, "desa", desaId, "kepala_keluarga");
      const snapshot = await getDocs(colRef);
      
      const list: any[] = [];
      snapshot.forEach((d: any) => {
        list.push({ id: d.id, ...d.data() });
      });
      
      console.log('📊 getAllKK result:', list.length, 'records');
      return list;
    } catch (error) {
      console.error('❌ getAllKK error:', error);
      return [];
    }
  },

  /**
   * ✅ Add jimpitan
   */
  addJimpitan: async (data: any): Promise<string> => {
    const docRef = await addDoc(scopedCollection("jimpitan"), {
      ...data,
      timestamp: serverTimestamp(),
      scannedAt: serverTimestamp(),
    });
    return docRef.id;
  },

  /**
   * ✅ Get today scans
   */
  getTodayScans: async (date: string): Promise<number> => {
    try {
      const q = query(scopedCollection("jimpitan"), where("date", "==", date));
      const snapshot = await getDocs(q);
      return snapshot.size;
    } catch {
      return 0;
    }
  },

  /**
   * ✅ Check existing scan
   */
  checkExistingScan: async (kkId: string, date: string): Promise<boolean> => {
    try {
      const q = query(
        scopedCollection("jimpitan"),
        where("kkId", "==", kkId),
        where("date", "==", date)
      );
      const snapshot = await getDocs(q);
      return !snapshot.empty;
    } catch {
      return false;
    }
  },

  /**
   * ✅ Get scans in range
   */
  getScansInRange: async (startDate: string, endDate: string): Promise<any[]> => {
    try {
      const q = query(
        scopedCollection("jimpitan"),
        where("date", ">=", startDate),
        where("date", "<=", endDate)
      );
      const snapshot = await getDocs(q);
      const scans: any[] = [];
      snapshot.forEach((d: any) => scans.push({ id: d.id, ...d.data() }));
      return scans;
    } catch {
      return [];
    }
  },

  /**
   * ✅ Get scans created on date
   */
  getScansCreatedOn: async (dateStr: string): Promise<any[]> => {
    try {
      const d = getNowWIB();
      d.setDate(d.getDate() - 30);
      const wideStart = toDateStrWIB(d);
      const d2 = getNowWIB();
      d2.setDate(d2.getDate() + 30);
      const wideEnd = toDateStrWIB(d2);

      const q = query(
        scopedCollection("jimpitan"),
        where("date", ">=", wideStart),
        where("date", "<=", wideEnd)
      );
      const snapshot = await getDocs(q);
      const scans: any[] = [];
      snapshot.forEach((d: any) => scans.push({ id: d.id, ...d.data() }));
      return scans.filter((s: any) => {
        const tsField = s.scannedAt || s.timestamp;
        if (!tsField) return s.date === dateStr;
        return extractDate(tsField) === dateStr;
      });
    } catch {
      return [];
    }
  },

  /**
   * ✅ Get monthly recap
   */
  getMonthlyRecap: async (kkId: string, month: string, year: string): Promise<number> => {
    const m = String(month).padStart(2, "0");
    const y = String(year);
    try {
      const q = query(scopedCollection("jimpitan"), where("kkId", "==", kkId));
      const snapshot = await getDocs(q);
      let count = 0;
      snapshot.forEach((d: any) => {
        if (d.data().date?.startsWith(`${y}-${m}`)) count++;
      });
      return count;
    } catch {
      return 0;
    }
  },

  /**
   * ✅ Get KK scan history
   */
  getKKScanHistory: async (kkId: string, month: string, year: string): Promise<any[]> => {
    const startDate = `${year}-${String(month).padStart(2, "0")}-01`;
    const endDate = `${year}-${String(month).padStart(2, "0")}-31`;
    try {
      const q = query(scopedCollection("jimpitan"), where("kkId", "==", kkId));
      const snapshot = await getDocs(q);
      const scans: any[] = [];
      snapshot.forEach((d: any) => {
        if (d.data().date >= startDate && d.data().date <= endDate) {
          scans.push({ id: d.id, ...d.data() });
        }
      });
      return scans;
    } catch {
      return [];
    }
  },

  wasYesterdayEmpty: async (kkId: string): Promise<boolean> => {
    const yesterday = getNowWIB();
    yesterday.setDate(yesterday.getDate() - 1);
    return !(await databaseService.checkExistingScan(kkId, toDateStrWIB(yesterday)));
  },

  getMissingDates: async (kkId: string, maxDays: number = 7): Promise<string[]> => {
    const missing: string[] = [];
    const today = getNowWIB();
    for (let i = 1; i <= maxDays; i++) {
      const date = new Date(today);
      date.setDate(date.getDate() - i);
      const ds = toDateStrWIB(date);
      if (!(await databaseService.checkExistingScan(kkId, ds))) missing.push(ds);
    }
    return missing;
  },

  fillMissingDates: async (
    kkId: string, nama: string, alamat: string, scannedBy: string, nominal?: number
  ): Promise<number> => {
    const missing = await databaseService.getMissingDates(kkId, 7);
    const nominalIuran = nominal || 500;
    for (const ds of missing) {
      await databaseService.addJimpitan({ 
        kkId, nama, alamat, date: ds, scannedBy, status: "ada", nominal: nominalIuran 
      });
    }
    return missing.length;
  },

  getWeekReport: async (startDate: string, endDate: string): Promise<{ scans: any[]; emptyNotes: any[] }> => {
    try {
      const [sSnap, nSnap] = await Promise.all([
        getDocs(query(scopedCollection("jimpitan"), where("date", ">=", startDate), where("date", "<=", endDate))),
        getDocs(query(scopedCollection("catatan_kosong"), where("status", "==", "active"))),
      ]);
      const scans: any[] = [];
      sSnap.forEach((d: any) => scans.push({ id: d.id, ...d.data() }));
      const empty: any[] = [];
      nSnap.forEach((d: any) => {
        const dt = extractDate(d.data().timestamp);
        if (dt >= startDate && dt <= endDate) empty.push({ id: d.id, ...d.data() });
      });
      return { scans, emptyNotes: empty };
    } catch {
      return { scans: [], emptyNotes: [] };
    }
  },

  addEmptyNote: async (data: any): Promise<string> => {
    const docRef = await addDoc(scopedCollection("catatan_kosong"), {
      ...data, status: "active", timestamp: serverTimestamp(),
    });
    return docRef.id;
  },

  getActiveEmptyNotes: async (): Promise<any[]> => {
    try {
      const q = query(scopedCollection("catatan_kosong"), where("status", "==", "active"));
      const snap = await getDocs(q);
      const notes: any[] = [];
      snap.forEach((d: any) => notes.push({ id: d.id, ...d.data() }));
      notes.sort((a: any, b: any) => (b.timestamp?.seconds || 0) - (a.timestamp?.seconds || 0));
      return notes;
    } catch {
      return [];
    }
  },

  getEmptyNotesInRange: async (startDate: string, endDate: string): Promise<any[]> => {
    try {
      const q = query(scopedCollection("catatan_kosong"), where("status", "==", "active"));
      const snap = await getDocs(q);
      const notes: any[] = [];
      snap.forEach((d: any) => {
        const dt = extractDate(d.data().timestamp);
        if (dt >= startDate && dt <= endDate) notes.push({ id: d.id, ...d.data() });
      });
      return notes;
    } catch {
      return [];
    }
  },

  resolveEmptyNote: async (noteId: string): Promise<void> => {
    try {
      await updateDoc(scopedDoc("catatan_kosong", noteId), {
        status: "resolved", resolvedDate: serverTimestamp(),
      });
    } catch {}
  },

  getKKEmptyNotes: async (kkId: string, month: string, year: string): Promise<any[]> => {
    const startDate = `${year}-${String(month).padStart(2, "0")}-01`;
    const endDate = `${year}-${String(month).padStart(2, "0")}-31`;
    try {
      const q = query(scopedCollection("catatan_kosong"), where("kkId", "==", kkId));
      const snap = await getDocs(q);
      const notes: any[] = [];
      snap.forEach((d: any) => {
        const dt = extractDate(d.data().timestamp);
        if (dt >= startDate && dt <= endDate) notes.push({ id: d.id, ...d.data() });
      });
      return notes;
    } catch {
      return [];
    }
  },

  addBerita: async (data: any): Promise<string> => {
    try {
      const docRef = await addDoc(scopedCollection("berita"), {
        ...data,
        timestamp: serverTimestamp(),
      });
      return docRef.id;
    } catch (error) {
      console.error('❌ ADD BERITA ERROR:', error);
      throw error;
    }
  },

  getAllBerita: async (): Promise<any[]> => {
    try {
      const snap = await getDocs(scopedCollection("berita"));
      const list: any[] = [];
      snap.forEach((d: any) => list.push({ id: d.id, ...d.data() }));
      list.sort((a, b) => (b.timestamp?.seconds || 0) - (a.timestamp?.seconds || 0));
      return list;
    } catch {
      return [];
    }
  },
};