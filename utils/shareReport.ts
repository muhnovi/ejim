import { databaseService } from '../services/database';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../services/firebase';
import { auth } from '../utils/auth';
import * as Sharing from 'expo-sharing';
import { MONTHS } from '../constants/Colors';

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
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

// ✅ Ambil nominal iuran dari Firestore
const getNominalIuran = async (): Promise<number> => {
  try {
    const desaId = auth.desaId;
    if (!desaId) return 500;
    
    const desaRef = doc(db, 'desa', desaId);
    const desaSnap = await getDoc(desaRef);
    
    if (desaSnap.exists()) {
      const data = desaSnap.data();
      return data.nominalIuran || 500;
    }
    return 500;
  } catch (error) {
    console.error('Error getting nominal:', error);
    return 500;
  }
};

export async function generateDailyReport(userName?: string): Promise<string> {
  const today = getNowWIB();
  const dateStr = toDateStrWIB(today);

  const dayNames = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  const dayName = dayNames[today.getDay()];
  const formattedDate = `${dayName}, ${today.getDate()} ${MONTHS[today.getMonth()]} ${today.getFullYear()}`;
  
  // ✅ Ambil nominal dari Firestore
  const tarifPerKK = await getNominalIuran();
  console.log('💰 Nominal iuran:', tarifPerKK);

  // ==========================================
  // AMBIL DATA
  // ==========================================
  const [allKK, totalKKCount, activeEmptyNotes, scansCreatedToday] = await Promise.all([
    databaseService.getAllKK(),
    databaseService.getTotalKK(),
    databaseService.getActiveEmptyNotes(),
    databaseService.getScansCreatedOn(dateStr),
  ]);

  // ==========================================
  // KELOMPOKKAN per KK
  // ==========================================
  const paidTodayByKK: { [kkId: string]: string[] } = {};
  for (const scan of scansCreatedToday) {
    if (!paidTodayByKK[scan.kkId]) paidTodayByKK[scan.kkId] = [];
    if (!paidTodayByKK[scan.kkId].includes(scan.date)) {
      paidTodayByKK[scan.kkId].push(scan.date);
    }
  }

  const scannedTodayIds = Object.keys(paidTodayByKK);

  // ==========================================
  // KLASIFIKASI
  // ==========================================
  let totalPemasukan = 0;
  const normalList: string[] = [];
  const doubleList: {
    nama: string;
    paidDates: string[];
    jumlahHari: number;
    total: number;
    adaMuka: boolean;
    adaMundur: boolean;
  }[] = [];

  for (const kkId of scannedTodayIds) {
    const kk = allKK.find((k: any) => k.id === kkId);
    if (!kk) continue;

    const paidDates = [...paidTodayByKK[kkId]].sort();
    const jumlahHari = paidDates.length;
    const nominal = jumlahHari * tarifPerKK;
    totalPemasukan += nominal;

    const adaMuka = paidDates.some(d => d > dateStr);
    const adaMundur = paidDates.some(d => d < dateStr);

    if (jumlahHari === 1) {
      normalList.push(kk.nama);
    } else {
      doubleList.push({
        nama: kk.nama,
        paidDates,
        jumlahHari,
        total: nominal,
        adaMuka,
        adaMundur,
      });
    }
  }

  // ==========================================
  // KOSONG
  // ==========================================
  const emptyKK: { nama: string; hari: number; desc: string }[] = [];
  for (const note of activeEmptyNotes) {
    const kk = allKK.find((k: any) => k.id === note.kkId);
    if (!kk) continue;

    let hariKosong = 1;
    const noteDate = note.timestamp?.toDate
      ? note.timestamp.toDate()
      : note.timestamp?.seconds
        ? new Date(note.timestamp.seconds * 1000)
        : null;

    if (noteDate) {
      const diffTime = today.getTime() - noteDate.getTime();
      hariKosong = Math.max(1, Math.ceil(diffTime / (1000 * 60 * 60 * 24)));
    }

    emptyKK.push({ nama: kk.nama, hari: hariKosong, desc: note.description || '' });
  }

  // ==========================================
  // FORMAT tanggal
  // ==========================================
  const formatDateList = (dates: string[]): string =>
    dates.map(ds => {
      const d = new Date(ds + 'T00:00:00');
      return `${d.getDate()}/${d.getMonth() + 1}`;
    }).join(', ');

  const formatDateRange = (dates: string[]): string => {
    if (dates.length === 0) return '';
    if (dates.length === 1) return formatDateList(dates);

    const sorted = [...dates].sort();
    const isConsecutive = sorted.every((d, i) => {
      if (i === 0) return true;
      const prev = new Date(sorted[i - 1] + 'T00:00:00');
      const curr = new Date(d + 'T00:00:00');
      return (curr.getTime() - prev.getTime()) / (1000 * 60 * 60 * 24) === 1;
    });

    if (isConsecutive) {
      const first = new Date(sorted[0] + 'T00:00:00');
      const last = new Date(sorted[sorted.length - 1] + 'T00:00:00');
      if (first.getMonth() !== last.getMonth()) {
        return `${first.getDate()}/${first.getMonth() + 1}–${last.getDate()}/${last.getMonth() + 1}`;
      }
      return `${first.getDate()}–${last.getDate()}/${last.getMonth() + 1}`;
    }

    return formatDateList(sorted);
  };

  // ==========================================
  // BANGUN PESAN WHATSAPP
  // ==========================================
  let msg = '';

  msg += `*𝐋𝐚𝐩𝐨𝐫𝐚𝐧 𝐉𝐢𝐦𝐩𝐢𝐭𝐚𝐧 𝐇𝐚𝐫𝐢𝐚𝐧*\n`;
  msg += `      *RW 08 Baruna*\n\n`;
  msg += `📅 *${formattedDate}*\n`;
  msg += `👤 *Petugas :* ${userName || 'Petugas'}\n`;
  msg += `💰 *Tarif :* Rp ${tarifPerKK.toLocaleString('id-ID')}/KK/hari\n`;
  msg += `\n▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔\n\n`;

  // KOSONG
  msg += `🏠 *𝙍𝙪𝙢𝙖𝙝 𝙆𝙤𝙨𝙤𝙣𝙜 :* `;
  if (emptyKK.length > 0) {
    msg += `(${emptyKK.length} KK)\n`;
    emptyKK.forEach((k, i) => {
      const hari = k.hari > 1 ? ` [${k.hari} hari]` : '';
      const desc = k.desc ? ` - ${k.desc}` : '';
      msg += `${i + 1}. ${k.nama}${hari}${desc}\n`;
    });
  } else {
    msg += `NIHIL\n`;
  }
  msg += `\n`;

  // DOUBLE
  msg += `💰 *𝙋𝙚𝙢𝙗𝙖𝙮𝙖𝙧𝙖𝙣 𝘿𝙤𝙪𝙗𝙡𝙚 :* `;
  if (doubleList.length > 0) {
    msg += `(${doubleList.length} KK)\n`;
    doubleList.forEach((d, i) => {
      const rangeStr = formatDateRange(d.paidDates);
      let jenisLabel = '';
      if (d.adaMuka && d.adaMundur) jenisLabel = ' _(mundur + muka)_';
      else if (d.adaMuka) jenisLabel = ' _(bayar muka)_';
      else if (d.adaMundur) jenisLabel = ' _(bayar mundur)_';
      else jenisLabel = ' _(multi hari)_';

      msg += `${i + 1}. *${d.nama}*${jenisLabel}\n`;
      msg += `   📅 Tgl: ${rangeStr}\n`;
      msg += `   💵 ${d.jumlahHari} hari × Rp ${tarifPerKK.toLocaleString('id-ID')} = *Rp ${d.total.toLocaleString('id-ID')}*\n`;
    });
  } else {
    msg += `NIHIL\n`;
  }
  msg += `\n`;

  // NORMAL
  msg += `✅ *𝙋𝙚𝙢𝙗𝙖𝙮𝙖𝙧𝙖𝙣 𝙉𝙤𝙧𝙢𝙖𝙡 :* `;
  if (normalList.length > 0) {
    msg += `(${normalList.length} KK)\n`;
    normalList.forEach((n, i) => { msg += `${i + 1}. ${n}\n`; });
  } else {
    msg += `NIHIL\n`;
  }
  msg += `\n▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔\n\n`;

  // TOTAL
  msg += `💵 *Total Pemasukan :* Rp ${totalPemasukan.toLocaleString('id-ID')}\n`;
  msg += `📊 *Total Scan :* ${scannedTodayIds.length}/${totalKKCount} KK\n`;
  msg += `🏠 *Rumah Kosong :* ${emptyKK.length > 0 ? emptyKK.length + ' KK' : 'NIHIL'}\n`;

  return msg;
}

export async function shareToWhatsApp(userName?: string): Promise<boolean> {
  try {
    const message = await generateDailyReport(userName);
    const encoded = encodeURIComponent(message);
    const whatsappUrl = `whatsapp://send?text=${encoded}`;

    const { Linking } = require('react-native');
    const supported = await Linking.canOpenURL(whatsappUrl);

    if (supported) {
      await Linking.openURL(whatsappUrl);
      return true;
    } else {
      await Sharing.shareAsync(message, {
        mimeType: 'text/plain',
        dialogTitle: 'Share Laporan Jimpitan',
        UTI: 'public.plain-text',
      });
      return true;
    }
  } catch (error) {
    console.error('Share error:', error);
    throw error;
  }
}