import React, { useState, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  StatusBar,
  Platform,
  Modal,
  Pressable,
  ActivityIndicator,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../context/AuthContext';

// ── Palet ──
const SKY = {
  light: '#87CEEB',
  mid: '#4FACFE',
  deep: '#00C6FB',
  navy: '#0F4C81',
};

const TOP_PADDING =
  Platform.OS === 'android' ? (StatusBar.currentHeight || 24) + 12 : 56;

const API_BASE = 'https://taper-presensi.my.id/api';

// ── Status (Selaras dengan database: H, I, S, A, T) ──
const STATUS = {
  H: { label: 'Hadir', color: '#22C55E' },
  I: { label: 'Izin', color: '#3B82F6' },
  S: { label: 'Sakit', color: '#F59E0B' },
  A: { label: 'Alpa', color: '#EF4444' },
  T: { label: 'Terlambat', color: '#F97316' },
};
const STATUS_KEYS = ['H', 'I', 'S', 'A', 'T'];

const NAMA_BULAN = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

const HARI_SEKOLAH = [
  { dayIdx: 1, short: 'Sen', full: 'Senin' },
  { dayIdx: 2, short: 'Sel', full: 'Selasa' },
  { dayIdx: 3, short: 'Rab', full: 'Rabu' },
  { dayIdx: 4, short: 'Kam', full: 'Kamis' },
  { dayIdx: 5, short: 'Jum', full: 'Jumat' },
  { dayIdx: 6, short: 'Sab', full: 'Sabtu' },
];

// ── Minggu dalam bulan (Senin - Sabtu per kalender minggu) ──
function getMingguDalamBulan(tahun, bulanIdx) {
  const minggu = [];
  const lastDate = new Date(tahun, bulanIdx + 1, 0).getDate();

  let mingguKe = 1;
  let cursor = 1;

  while (cursor <= lastDate) {
    const startObj = new Date(tahun, bulanIdx, cursor);
    const dayOfWeek = startObj.getDay();

    if (dayOfWeek === 0) {
      cursor += 1;
      continue;
    }

    const sisaKeSabtu = 6 - dayOfWeek;
    const endTgl = Math.min(cursor + sisaKeSabtu, lastDate);

    const startStr = `${tahun}-${String(bulanIdx + 1).padStart(2, '0')}-${String(cursor).padStart(2, '0')}`;
    const endStr = `${tahun}-${String(bulanIdx + 1).padStart(2, '0')}-${String(endTgl).padStart(2, '0')}`;

    minggu.push({
      mingguKe,
      start: startStr,
      end: endStr,
      label:
        cursor === endTgl
          ? `${cursor} ${NAMA_BULAN[bulanIdx].slice(0, 3)}`
          : `${cursor} - ${endTgl} ${NAMA_BULAN[bulanIdx].slice(0, 3)}`,
    });

    mingguKe++;
    cursor = endTgl + 1;
  }

  return minggu;
}

// ── Bangun slot hari Senin - Sabtu untuk minggu yang dipilih ──
function getSlotHariMingguan(startStr, endStr) {
  const [yS, mS, dS] = startStr.split('-').map(Number);
  const [yE, mE, dE] = endStr.split('-').map(Number);
  const startDate = new Date(yS, mS - 1, dS);
  const endDate = new Date(yE, mE - 1, dE);

  const dayOfStart = startDate.getDay();
  const mondayDate = new Date(startDate);
  mondayDate.setDate(startDate.getDate() - (dayOfStart - 1));

  return HARI_SEKOLAH.map((h, idx) => {
    const cur = new Date(mondayDate);
    cur.setDate(mondayDate.getDate() + idx);
    const tglStr = `${cur.getFullYear()}-${String(cur.getMonth() + 1).padStart(2, '0')}-${String(cur.getDate()).padStart(2, '0')}`;
    const inRange = cur >= startDate && cur <= endDate;

    return {
      ...h,
      tanggal: tglStr,
      tglNum: cur.getDate(),
      inRange,
    };
  });
}

// ── Agregasi rentang tanggal dari log harian siswa ──
// Pada mode walikelas, jika dalam 1 hari ada beberapa mapel, ambil prioritas ketidakhadiran (A > S > I > T > H) untuk tampilan ikon harian, sambil tetap menghitung total seluruh jam pelajaran
function agregasiRentang(logsSiswa, startStr, endStr) {
  const counts = { H: 0, I: 0, S: 0, A: 0, T: 0 };
  const statusByDate = {};
  const prioritas = { A: 5, S: 4, I: 3, T: 2, H: 1 };
  let total = 0;

  if (Array.isArray(logsSiswa)) {
    for (let i = 0; i < logsSiswa.length; i++) {
      const item = logsSiswa[i];
      if (item.tanggal >= startStr && item.tanggal <= endStr) {
        const st = item.status;
        const prevSt = statusByDate[item.tanggal];
        if (!prevSt || (prioritas[st] || 0) >= (prioritas[prevSt] || 0)) {
          statusByDate[item.tanggal] = st;
        }
        if (counts[st] !== undefined) {
          counts[st] += 1;
        }
        total += 1;
      }
    }
  }

  const persenHadir =
    total > 0 ? Math.round(((counts.H + counts.T) / total) * 100) : 0;
  return { counts, statusByDate, total, persenHadir };
}

export default function RekapAbsenScreen() {
  const { user } = useAuth();

  // State Data API
  const [tahunAjaran, setTahunAjaran] = useState('');
  const [daftarKelasWali, setDaftarKelasWali] = useState([]);
  const [daftarMapel, setDaftarMapel] = useState([]);
  const [loadingMapel, setLoadingMapel] = useState(false);

  const [detailData, setDetailData] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  // State Navigasi Drill-Down
  const [selectedItem, setSelectedItem] = useState(null);
  const [selectedSemester, setSelectedSemester] = useState(null);
  const [selectedBulan, setSelectedBulan] = useState(null);
  const [selectedMinggu, setSelectedMinggu] = useState(null);
  const [detailSiswa, setDetailSiswa] = useState(null);
  const [showSemesterDetail, setShowSemesterDetail] = useState(false);

  // ── 1. Fetch Daftar Kelas Wali & Mata Pelajaran yang Diajar ──
  const fetchDaftarMengajar = useCallback(async () => {
    if (!user?.id) return;
    setLoadingMapel(true);
    try {
      const token = user?.token || '';
      const res = await fetch(
        `${API_BASE}/rekap_mengajar.php?id=${user.id}`,
        {
          headers: {
            Accept: 'application/json',
            Authorization: `Bearer ${token}`,
          },
        }
      );
      const json = await res.json();
      if (json.success && json.data) {
        setTahunAjaran(json.data.tahun_ajaran || '');
        setDaftarKelasWali(
          Array.isArray(json.data.daftar_kelas_wali)
            ? json.data.daftar_kelas_wali
            : []
        );
        setDaftarMapel(
          Array.isArray(json.data.daftar_mapel) ? json.data.daftar_mapel : []
        );
      } else {
        setDaftarKelasWali([]);
        setDaftarMapel([]);
      }
    } catch (e) {
      setDaftarKelasWali([]);
      setDaftarMapel([]);
    } finally {
      setLoadingMapel(false);
    }
  }, [user?.id, user?.token]);

  useFocusEffect(
    useCallback(() => {
      fetchDaftarMengajar();
    }, [fetchDaftarMengajar])
  );

  // ── 2. Fetch Detail Rekap Siswa (Mendukung mode 'walikelas' dan 'mapel') ──
  const handleSelectItem = async (item) => {
    setSelectedItem(item);
    setSelectedSemester(null);
    setSelectedBulan(null);
    setSelectedMinggu(null);
    setShowSemesterDetail(false);
    setLoadingDetail(true);

    try {
      const token = user?.token || '';
      const modeParam = item.mode === 'walikelas' ? 'walikelas' : 'mapel';
      const url = `${API_BASE}/rekap_detail.php?id=${user.id}&mode=${modeParam}&mapel=${item.id_mapel || 0}&kelas=${item.id_mkelas}`;

      const res = await fetch(url, {
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${token}`,
        },
      });
      const json = await res.json();
      if (json.success && json.data) {
        setDetailData(json.data);
      } else {
        setDetailData(null);
      }
    } catch (e) {
      setDetailData(null);
    } finally {
      setLoadingDetail(false);
    }
  };

  // Hitung tahun ganjil & genap otomatis agar selalu selaras dengan tahun tanggal presensi
  const semesterList = useMemo(() => {
    const tglList = detailData?.daftar_tanggal || [];
    const tahunDariData =
      tglList.length > 0
        ? Number(tglList[tglList.length - 1].slice(0, 4))
        : null;

    const match = String(tahunAjaran).match(/(\d{4})\s*\/\s*(\d{4})/);
    let thAwal = match ? Number(match[1]) : new Date().getFullYear();
    let thAkhir = match ? Number(match[2]) : thAwal + 1;

    if (tahunDariData && tahunDariData !== thAwal && tahunDariData !== thAkhir) {
      const blnTerakhir = Number(tglList[tglList.length - 1].slice(5, 7));
      if (blnTerakhir >= 7) {
        thAwal = tahunDariData;
        thAkhir = tahunDariData + 1;
      } else {
        thAwal = tahunDariData - 1;
        thAkhir = tahunDariData;
      }
    }

    return [
      {
        id: 'ganjil',
        nama: `Ganjil ${thAwal}/${thAkhir}`,
        bulan: [6, 7, 8, 9, 10, 11],
        tahun: thAwal,
      },
      {
        id: 'genap',
        nama: `Genap ${thAwal}/${thAkhir}`,
        bulan: [0, 1, 2, 3, 4, 5],
        tahun: thAkhir,
      },
    ];
  }, [tahunAjaran, detailData?.daftar_tanggal]);

  const semesterInfo = semesterList.find((s) => s.id === selectedSemester);
  const siswaList = detailData?.rekap_siswa || [];

  const handleBack = () => {
    if (selectedMinggu) setSelectedMinggu(null);
    else if (selectedBulan !== null) setSelectedBulan(null);
    else if (selectedSemester) setSelectedSemester(null);
    else {
      setSelectedItem(null);
      setDetailData(null);
    }
  };

  // ═══════════════════════════════════════════
  // VIEW 1: Daftar Kelas Wali & Mata Pelajaran yang Diajar
  // ═══════════════════════════════════════════
  if (!selectedItem) {
    return (
      <View style={styles.root}>
        <StatusBar
          translucent
          backgroundColor="transparent"
          barStyle="light-content"
        />
        <LinearGradient colors={[SKY.mid, SKY.deep]} style={styles.header}>
          <Text style={styles.headerTitle}>Rekap Presensi</Text>
          <Text style={styles.headerSub}>
            {tahunAjaran
              ? `Tahun Pelajaran ${tahunAjaran}`
              : 'Pilih kelas wali atau mata pelajaran'}
          </Text>
        </LinearGradient>

        <ScrollView contentContainerStyle={styles.listContent}>
          {loadingMapel ? (
            <View style={styles.centerBox}>
              <ActivityIndicator size="large" color={SKY.mid} />
              <Text style={styles.loadingText}>Memuat data rekap...</Text>
            </View>
          ) : (
            <>
              {/* ── Bagian 1: Rekap Wali Kelas (Jika Guru Menjadi Wali Kelas) ── */}
              {daftarKelasWali.length > 0 && (
                <View style={{ marginBottom: 20 }}>
                  <View style={styles.waliSectionBadge}>
                    <Ionicons name="ribbon" size={14} color={SKY.navy} />
                    <Text style={styles.waliSectionBadgeText}>
                      Rekap Keseluruhan Kelas Wali
                    </Text>
                  </View>

                  {daftarKelasWali.map((waliItem) => (
                    <TouchableOpacity
                      key={`wali-${waliItem.id_mkelas}`}
                      style={[styles.kelasCard, styles.waliKelasCard]}
                      activeOpacity={0.85}
                      onPress={() => handleSelectItem(waliItem)}
                    >
                      <LinearGradient
                        colors={[SKY.mid, SKY.deep]}
                        style={styles.kelasIconWrap}
                      >
                        <Ionicons name="people" size={24} color="#fff" />
                      </LinearGradient>
                      <View style={styles.kelasInfo}>
                        <Text style={styles.kelasNama} numberOfLines={1}>
                          WALI KELAS {waliItem.nama_kelas}
                        </Text>
                        <Text style={styles.waliSubBadge}>
                          Total Semua Mata Pelajaran
                        </Text>
                        <Text style={styles.kelasDetail}>
                          {waliItem.jumlah_siswa} siswa • {waliItem.jumlah_hari}{' '}
                          hari aktif
                        </Text>
                      </View>
                      <Ionicons
                        name="chevron-forward"
                        size={20}
                        color={SKY.mid}
                      />
                    </TouchableOpacity>
                  ))}
                </View>
              )}

              {/* ── Bagian 2: Rekap Mata Pelajaran yang Diajar ── */}
              <Text style={styles.sectionTitle}>
                Mata Pelajaran yang Diajar
              </Text>

              {daftarMapel.length === 0 ? (
                <View style={styles.centerBox}>
                  <Ionicons
                    name="folder-open-outline"
                    size={42}
                    color="#94A3B8"
                  />
                  <Text style={styles.emptyTitle}>
                    Belum Ada Jadwal Mengajar
                  </Text>
                  <Text style={styles.emptySub}>
                    Data mata pelajaran yang Anda ampu belum tersedia.
                  </Text>
                </View>
              ) : (
                daftarMapel.map((item) => (
                  <TouchableOpacity
                    key={`${item.id_mapel}-${item.id_mkelas}`}
                    style={styles.kelasCard}
                    activeOpacity={0.85}
                    onPress={() => handleSelectItem(item)}
                  >
                    <LinearGradient
                      colors={['#EAF7FF', '#D4EEFF']}
                      style={styles.kelasIconWrap}
                    >
                      <Ionicons name="school" size={24} color={SKY.mid} />
                    </LinearGradient>
                    <View style={styles.kelasInfo}>
                      <Text style={styles.kelasNama} numberOfLines={1}>
                        {item.mapel}
                      </Text>
                      <Text style={styles.kelasBadgeText}>
                        {item.nama_kelas}
                      </Text>
                      <Text style={styles.kelasDetail}>
                        {item.hari_mengajar || 'Jadwal aktif'} •{' '}
                        {item.jumlah_pertemuan} pertemuan
                      </Text>
                    </View>
                    <Ionicons
                      name="chevron-forward"
                      size={20}
                      color="#B0BEC5"
                    />
                  </TouchableOpacity>
                ))
              )}
            </>
          )}
        </ScrollView>
      </View>
    );
  }

  // ═══════════════════════════════════════════
  // VIEW 2: Pilih Semester
  // ═══════════════════════════════════════════
  if (!selectedSemester) {
    const isModeWali = selectedItem.mode === 'walikelas';
    return (
      <View style={styles.root}>
        <StatusBar
          translucent
          backgroundColor="transparent"
          barStyle="light-content"
        />
        <LinearGradient colors={[SKY.mid, SKY.deep]} style={styles.header}>
          <HeaderBack
            onBack={handleBack}
            title={
              isModeWali
                ? `Wali Kelas ${selectedItem.nama_kelas}`
                : selectedItem.nama_kelas
            }
            subtitle={`${selectedItem.mapel} • ${siswaList.length} siswa`}
          />
          <Text style={styles.levelLabel}>Pilih Semester</Text>
        </LinearGradient>

        <ScrollView contentContainerStyle={styles.listContent}>
          {loadingDetail ? (
            <View style={styles.centerBox}>
              <ActivityIndicator size="large" color={SKY.mid} />
              <Text style={styles.loadingText}>Memuat rekap siswa...</Text>
            </View>
          ) : (
            semesterList.map((sem) => (
              <TouchableOpacity
                key={sem.id}
                style={styles.semesterCard}
                activeOpacity={0.85}
                onPress={() => setSelectedSemester(sem.id)}
              >
                <LinearGradient
                  colors={[SKY.mid, SKY.deep]}
                  style={styles.semesterIconWrap}
                >
                  <Ionicons name="library" size={22} color="#fff" />
                </LinearGradient>
                <View style={{ flex: 1 }}>
                  <Text style={styles.semesterNama}>{sem.nama}</Text>
                  <Text style={styles.semesterDetail}>
                    {sem.bulan.length} bulan
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={20} color="#B0BEC5" />
              </TouchableOpacity>
            ))
          )}
        </ScrollView>
      </View>
    );
  }

  // ═══════════════════════════════════════════
  // VIEW 3: Semester → Total Per Siswa + Daftar Bulan
  // ═══════════════════════════════════════════
  if (selectedBulan === null) {
    const firstBulan = semesterInfo.bulan[0];
    const lastBulan = semesterInfo.bulan[semesterInfo.bulan.length - 1];
    const lastDay = new Date(semesterInfo.tahun, lastBulan + 1, 0).getDate();
    const startSem = `${semesterInfo.tahun}-${String(firstBulan + 1).padStart(2, '0')}-01`;
    const endSem = `${semesterInfo.tahun}-${String(lastBulan + 1).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;

    const totalPerSiswa = siswaList.map((siswa) => {
      if (Array.isArray(siswa.logs)) {
        const agg = agregasiRentang(siswa.logs, startSem, endSem);
        return { ...siswa, ...agg };
      }
      const counts = {
        H: siswa.hadir || 0,
        I: siswa.izin || 0,
        S: siswa.sakit || 0,
        A: siswa.alpa || 0,
        T: siswa.terlambat || 0,
      };
      const total = counts.H + counts.I + counts.S + counts.A + counts.T;
      return {
        ...siswa,
        counts,
        total,
        persenHadir: siswa.persentase || 0,
      };
    });

    const rataKelas =
      totalPerSiswa.length > 0
        ? Math.round(
            totalPerSiswa.reduce((sum, s) => sum + s.persenHadir, 0) /
              totalPerSiswa.length
          )
        : 0;

    const displayed = showSemesterDetail
      ? totalPerSiswa
      : totalPerSiswa.slice(0, 5);

    const satuanPertemuan =
      selectedItem.mode === 'walikelas' ? 'jam' : 'pert.';

    return (
      <View style={styles.root}>
        <StatusBar
          translucent
          backgroundColor="transparent"
          barStyle="light-content"
        />
        <LinearGradient colors={[SKY.mid, SKY.deep]} style={styles.header}>
          <HeaderBack
            onBack={handleBack}
            title={semesterInfo.nama}
            subtitle={`${selectedItem.nama_kelas} • ${selectedItem.mapel}`}
          />
        </LinearGradient>

        <ScrollView contentContainerStyle={styles.listContent}>
          <View style={styles.totalHeaderCard}>
            <View style={styles.totalHeaderRow}>
              <View style={styles.totalHeaderIcon}>
                <Ionicons name="trophy" size={22} color={SKY.mid} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.totalHeaderTitle}>
                  {selectedItem.mode === 'walikelas'
                    ? 'Total Keseluruhan Kelas Wali'
                    : 'Total Keseluruhan Semester'}
                </Text>
                <Text style={styles.totalHeaderSub}>
                  {semesterInfo.nama} • {siswaList.length} siswa • Rata-rata{' '}
                  {rataKelas}% hadir
                </Text>
              </View>
            </View>
          </View>

          {displayed.map((siswa, idx) => (
            <TouchableOpacity
              key={siswa.id_siswa || idx}
              style={styles.siswaCard}
              activeOpacity={0.85}
              onPress={() => setDetailSiswa(siswa)}
            >
              <View style={styles.siswaTop}>
                <View style={styles.numBadge}>
                  <Text style={styles.numText}>{idx + 1}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.siswaNama} numberOfLines={1}>
                    {siswa.nama}
                  </Text>
                  <Text style={styles.siswaNis}>NIS {siswa.nis}</Text>
                </View>
                <View style={styles.persenWrap}>
                  <Text style={styles.persenValue}>{siswa.persenHadir}%</Text>
                  <Text style={styles.persenLabel}>hadir</Text>
                </View>
              </View>

              <View style={styles.statusGrid}>
                {STATUS_KEYS.map((k) => (
                  <View key={k} style={styles.statusItem}>
                    <View
                      style={[
                        styles.statusChip,
                        { backgroundColor: `${STATUS[k].color}18` },
                      ]}
                    >
                      <Text
                        style={[
                          styles.statusChipKey,
                          { color: STATUS[k].color },
                        ]}
                      >
                        {k}
                      </Text>
                      <Text
                        style={[
                          styles.statusChipVal,
                          { color: STATUS[k].color },
                        ]}
                      >
                        {siswa.counts[k]}
                      </Text>
                    </View>
                  </View>
                ))}
              </View>

              <View style={styles.progressRow}>
                <View style={styles.progressBarBg}>
                  <View
                    style={[
                      styles.progressBarFill,
                      { width: `${siswa.persenHadir}%` },
                    ]}
                  />
                </View>
                <Text style={styles.progressTotal}>
                  {siswa.total} {satuanPertemuan}
                </Text>
              </View>
            </TouchableOpacity>
          ))}

          {totalPerSiswa.length > 5 && (
            <TouchableOpacity
              style={styles.toggleBtn}
              activeOpacity={0.7}
              onPress={() => setShowSemesterDetail(!showSemesterDetail)}
            >
              <Text style={styles.toggleBtnText}>
                {showSemesterDetail
                  ? 'Tampilkan lebih sedikit'
                  : `Lihat semua ${totalPerSiswa.length} siswa`}
              </Text>
              <Ionicons
                name={showSemesterDetail ? 'chevron-up' : 'chevron-down'}
                size={16}
                color={SKY.mid}
              />
            </TouchableOpacity>
          )}

          <Text style={[styles.sectionTitle, { marginTop: 24 }]}>
            Pilih Bulan
          </Text>

          {semesterInfo.bulan.map((bulanIdx) => {
            const bulanPrefix = `${semesterInfo.tahun}-${String(bulanIdx + 1).padStart(2, '0')}`;
            const tanggalBulanIni = (detailData?.daftar_tanggal || []).filter(
              (tgl) => tgl.startsWith(bulanPrefix)
            );

            return (
              <TouchableOpacity
                key={bulanIdx}
                style={styles.bulanCard}
                activeOpacity={0.85}
                onPress={() => setSelectedBulan(bulanIdx)}
              >
                <View style={styles.bulanLeft}>
                  <View style={styles.bulanBadge}>
                    <Text style={styles.bulanBadgeText}>
                      {NAMA_BULAN[bulanIdx].slice(0, 3).toUpperCase()}
                    </Text>
                  </View>
                  <View>
                    <Text style={styles.bulanNama}>{NAMA_BULAN[bulanIdx]}</Text>
                    <Text style={styles.bulanDetail}>
                      {tanggalBulanIni.length} hari tercatat
                    </Text>
                  </View>
                </View>
                <Ionicons name="chevron-forward" size={20} color="#B0BEC5" />
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        <SiswaDetailModal
          siswa={detailSiswa}
          onClose={() => setDetailSiswa(null)}
        />
      </View>
    );
  }

  // ═══════════════════════════════════════════
  // VIEW 4: Daftar Minggu dalam Bulan
  // ═══════════════════════════════════════════
  if (!selectedMinggu) {
    const mingguList = getMingguDalamBulan(semesterInfo.tahun, selectedBulan);
    const semuaTanggal = detailData?.daftar_tanggal || [];

    return (
      <View style={styles.root}>
        <StatusBar
          translucent
          backgroundColor="transparent"
          barStyle="light-content"
        />
        <LinearGradient colors={[SKY.mid, SKY.deep]} style={styles.header}>
          <HeaderBack
            onBack={handleBack}
            title={`${NAMA_BULAN[selectedBulan]} ${semesterInfo.tahun}`}
            subtitle={`${selectedItem.nama_kelas} • Pilih minggu`}
          />
        </LinearGradient>

        <ScrollView contentContainerStyle={styles.listContent}>
          <Text style={styles.sectionTitle}>Pilih Minggu</Text>

          {mingguList.map((m) => {
            const jmlHariMinggu = semuaTanggal.filter(
              (tgl) => tgl >= m.start && tgl <= m.end
            ).length;

            return (
              <TouchableOpacity
                key={m.mingguKe}
                style={styles.mingguCard}
                activeOpacity={0.85}
                onPress={() => setSelectedMinggu(m)}
              >
                <View style={styles.mingguBadge}>
                  <Text style={styles.mingguBadgeText}>M{m.mingguKe}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.mingguNama}>Minggu {m.mingguKe}</Text>
                  <Text style={styles.mingguDetail}>
                    {m.label} • {jmlHariMinggu} hari tercatat
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color="#B0BEC5" />
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>
    );
  }

  // ═══════════════════════════════════════════
  // VIEW 5: Presensi Siswa per Hari (Senin - Sabtu) di Minggu Terpilih
  // ═══════════════════════════════════════════
  const slotHariMinggu = getSlotHariMingguan(
    selectedMinggu.start,
    selectedMinggu.end
  );

  const rekapMinggu = siswaList.map((siswa) => {
    const agg = agregasiRentang(
      siswa.logs || [],
      selectedMinggu.start,
      selectedMinggu.end
    );

    const jadwalHarian = slotHariMinggu.map((slot) => ({
      ...slot,
      status: slot.inRange ? agg.statusByDate[slot.tanggal] || null : null,
    }));

    return {
      ...siswa,
      ...agg,
      jadwalHarian,
    };
  });

  const satuanMinggu =
    selectedItem.mode === 'walikelas' ? 'jam' : 'pert.';

  return (
    <View style={styles.root}>
      <StatusBar
        translucent
        backgroundColor="transparent"
        barStyle="light-content"
      />
      <LinearGradient colors={[SKY.mid, SKY.deep]} style={styles.header}>
        <HeaderBack
          onBack={handleBack}
          title={`Minggu ${selectedMinggu.mingguKe}`}
          subtitle={`${NAMA_BULAN[selectedBulan]} • ${selectedMinggu.label}`}
        />
      </LinearGradient>

      <ScrollView contentContainerStyle={styles.listContent}>
        <View style={styles.listHeaderRow}>
          <Text style={styles.sectionTitle}>Kehadiran Senin - Sabtu</Text>
          <Text style={styles.listCount}>{rekapMinggu.length} siswa</Text>
        </View>

        {/* Legenda Singkat */}
        <View style={styles.legendCard}>
          {STATUS_KEYS.map((k) => (
            <View key={k} style={styles.legendItem}>
              <View
                style={[styles.legendDot, { backgroundColor: STATUS[k].color }]}
              />
              <Text style={styles.legendText}>
                {k} = {STATUS[k].label}
              </Text>
            </View>
          ))}
        </View>

        {rekapMinggu.map((siswa, idx) => (
          <TouchableOpacity
            key={siswa.id_siswa || idx}
            style={styles.siswaCard}
            activeOpacity={0.85}
            onPress={() => setDetailSiswa(siswa)}
          >
            <View style={styles.siswaTop}>
              <View style={styles.numBadge}>
                <Text style={styles.numText}>{idx + 1}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.siswaNama} numberOfLines={1}>
                  {siswa.nama}
                </Text>
                <Text style={styles.siswaNis}>NIS {siswa.nis}</Text>
              </View>
              <View style={styles.persenWrap}>
                <Text style={styles.persenValue}>{siswa.persenHadir}%</Text>
                <Text style={styles.persenLabel}>hadir</Text>
              </View>
            </View>

            {/* ── Grid 6 Hari (Senin, Selasa, Rabu, Kamis, Jumat, Sabtu) ── */}
            <View style={styles.hariGrid}>
              {siswa.jadwalHarian.map((hari) => {
                const stInfo = hari.status ? STATUS[hari.status] : null;

                return (
                  <View key={hari.dayIdx} style={styles.hariItem}>
                    <View
                      style={[
                        styles.hariChip,
                        !hari.inRange
                          ? styles.hariChipOutOfMonth
                          : stInfo
                          ? {
                              backgroundColor: `${stInfo.color}18`,
                              borderColor: `${stInfo.color}55`,
                            }
                          : styles.hariChipEmpty,
                      ]}
                    >
                      <Text
                        style={[
                          styles.hariLabel,
                          !hari.inRange && { color: '#CBD5E1' },
                        ]}
                      >
                        {hari.short}
                      </Text>
                      <Text
                        style={[
                          styles.hariTgl,
                          !hari.inRange && { color: '#CBD5E1' },
                        ]}
                      >
                        {hari.inRange ? hari.tglNum : ''}
                      </Text>
                      <Text
                        style={[
                          styles.hariStatusVal,
                          !hari.inRange
                            ? { color: '#CBD5E1' }
                            : stInfo
                            ? { color: stInfo.color }
                            : { color: '#94A3B8' },
                        ]}
                      >
                        {!hari.inRange ? '•' : hari.status || '-'}
                      </Text>
                    </View>
                  </View>
                );
              })}
            </View>

            {/* ── Ringkasan Hitungan Minggu Ini ── */}
            <View style={styles.weeklyMiniSummary}>
              <Text style={styles.weeklyMiniText}>
                H: {siswa.counts.H} • I: {siswa.counts.I} • S: {siswa.counts.S}{' '}
                • A: {siswa.counts.A} • T: {siswa.counts.T}
              </Text>
              <Text style={styles.progressTotal}>
                {siswa.total} {satuanMinggu}
              </Text>
            </View>
          </TouchableOpacity>
        ))}
      </ScrollView>

      <SiswaDetailModal
        siswa={detailSiswa}
        onClose={() => setDetailSiswa(null)}
      />
    </View>
  );
}

// ── Komponen header dengan back ──
function HeaderBack({ onBack, title, subtitle }) {
  return (
    <View style={styles.headerTop}>
      <TouchableOpacity
        style={styles.backBtn}
        activeOpacity={0.7}
        onPress={onBack}
      >
        <Ionicons name="arrow-back" size={22} color="#fff" />
      </TouchableOpacity>
      <View style={{ flex: 1, marginLeft: 12 }}>
        <Text style={styles.headerClass} numberOfLines={1}>
          {title}
        </Text>
        <Text style={styles.headerSub2} numberOfLines={1}>
          {subtitle}
        </Text>
      </View>
    </View>
  );
}

// ── Modal detail siswa ──
function SiswaDetailModal({ siswa, onClose }) {
  return (
    <Modal
      visible={!!siswa}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <Pressable style={styles.modalOverlay} onPress={onClose}>
        <Pressable style={styles.modalCard} onPress={() => {}}>
          {siswa && (
            <>
              <View style={styles.modalHeader}>
                <View style={styles.modalAvatar}>
                  <Ionicons name="person" size={26} color={SKY.mid} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.modalNama}>{siswa.nama}</Text>
                  <Text style={styles.modalNis}>NIS {siswa.nis}</Text>
                </View>
              </View>

              {Array.isArray(siswa.jadwalHarian) && (
                <View style={styles.modalDailyList}>
                  {siswa.jadwalHarian.map((h) => {
                    const st = h.status ? STATUS[h.status] : null;
                    return (
                      <View key={h.dayIdx} style={styles.modalDailyRow}>
                        <Text style={styles.modalDailyDay}>
                          {h.full}
                          {h.inRange ? ` (${h.tglNum})` : ''}
                        </Text>
                        <View
                          style={[
                            styles.modalDailyBadge,
                            {
                              backgroundColor: st
                                ? `${st.color}18`
                                : '#F1F5F9',
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.modalDailyStatus,
                              { color: st ? st.color : '#94A3B8' },
                            ]}
                          >
                            {!h.inRange
                              ? 'Di luar bulan'
                              : st
                              ? `${h.status} - ${st.label}`
                              : 'Tidak ada jadwal / Belum absen'}
                          </Text>
                        </View>
                      </View>
                    );
                  })}
                </View>
              )}

              <View style={styles.modalStatusGrid}>
                {STATUS_KEYS.map((k) => (
                  <View
                    key={k}
                    style={[
                      styles.modalStatusCard,
                      { backgroundColor: `${STATUS[k].color}15` },
                    ]}
                  >
                    <Text
                      style={[
                        styles.modalStatusCount,
                        { color: STATUS[k].color },
                      ]}
                    >
                      {siswa.counts[k]}
                    </Text>
                    <Text style={styles.modalStatusLabel}>
                      {STATUS[k].label}
                    </Text>
                  </View>
                ))}
              </View>

              <View style={styles.modalSummary}>
                <Text style={styles.modalSummaryText}>
                  Kehadiran {siswa.persenHadir}% dari {siswa.total} catatan
                  presensi
                </Text>
              </View>

              <TouchableOpacity
                style={styles.modalClose}
                activeOpacity={0.85}
                onPress={onClose}
              >
                <LinearGradient
                  colors={[SKY.mid, SKY.deep]}
                  style={styles.modalCloseGradient}
                >
                  <Text style={styles.modalCloseText}>Tutup</Text>
                </LinearGradient>
              </TouchableOpacity>
            </>
          )}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#F5FBFF' },
  header: {
    paddingTop: TOP_PADDING,
    paddingHorizontal: 20,
    paddingBottom: 20,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
  },
  headerTitle: { color: '#fff', fontSize: 22, fontWeight: '800' },
  headerSub: { color: 'rgba(255,255,255,0.9)', fontSize: 13, marginTop: 4 },
  headerTop: { flexDirection: 'row', alignItems: 'center' },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.22)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.35)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerClass: { color: '#fff', fontSize: 20, fontWeight: '800' },
  headerSub2: { color: 'rgba(255,255,255,0.9)', fontSize: 12, marginTop: 2 },
  levelLabel: {
    color: 'rgba(255,255,255,0.85)',
    fontSize: 13,
    fontWeight: '600',
    marginTop: 16,
  },

  listContent: { padding: 16, paddingBottom: 100 },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: SKY.navy,
    marginBottom: 12,
    paddingHorizontal: 4,
  },
  listHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginBottom: 10,
    paddingHorizontal: 4,
  },
  listCount: { fontSize: 12, color: '#8A98A5' },

  centerBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 48,
  },
  loadingText: {
    fontSize: 13,
    color: '#6B7A88',
    marginTop: 10,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: SKY.navy,
    marginTop: 12,
  },
  emptySub: {
    fontSize: 12,
    color: '#8A98A5',
    marginTop: 4,
    textAlign: 'center',
  },

  // ── Badge Section Wali Kelas ──
  waliSectionBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
    paddingHorizontal: 4,
  },
  waliSectionBadgeText: {
    fontSize: 16,
    fontWeight: '800',
    color: SKY.navy,
    marginLeft: 6,
  },
  waliKelasCard: {
    borderLeftWidth: 4,
    borderLeftColor: SKY.mid,
    backgroundColor: '#F8FCFF',
  },
  waliSubBadge: {
    fontSize: 12,
    fontWeight: '800',
    color: SKY.mid,
    marginBottom: 3,
  },

  // ── Legenda mingguan ──
  legendCard: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    backgroundColor: '#fff',
    borderRadius: 12,
    paddingVertical: 8,
    paddingHorizontal: 12,
    marginBottom: 12,
    gap: 10,
    borderWidth: 1,
    borderColor: '#E2EFFA',
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 5,
  },
  legendText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#475569',
  },

  // ── Card mapel & kelas ──
  kelasCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 18,
    padding: 16,
    marginBottom: 10,
    shadowColor: SKY.mid,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 2,
  },
  kelasIconWrap: {
    width: 52,
    height: 52,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 14,
  },
  kelasInfo: { flex: 1, marginRight: 8 },
  kelasNama: {
    fontSize: 15,
    fontWeight: '800',
    color: SKY.navy,
    marginBottom: 3,
  },
  kelasBadgeText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#DC2626',
    marginBottom: 3,
  },
  kelasDetail: { fontSize: 11, color: '#6B7A88' },

  // ── Card semester ──
  semesterCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 18,
    padding: 16,
    marginBottom: 10,
    shadowColor: SKY.mid,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 2,
  },
  semesterIconWrap: {
    width: 48,
    height: 48,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 14,
  },
  semesterNama: {
    fontSize: 16,
    fontWeight: '800',
    color: SKY.navy,
    marginBottom: 4,
  },
  semesterDetail: { fontSize: 12, color: '#6B7A88' },

  // ── Header total semester ──
  totalHeaderCard: {
    backgroundColor: '#fff',
    borderRadius: 18,
    padding: 16,
    marginBottom: 12,
    shadowColor: SKY.mid,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 10,
    elevation: 3,
    borderLeftWidth: 4,
    borderLeftColor: SKY.mid,
  },
  totalHeaderRow: { flexDirection: 'row', alignItems: 'center' },
  totalHeaderIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: '#EAF7FF',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  totalHeaderTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: SKY.navy,
    marginBottom: 3,
  },
  totalHeaderSub: { fontSize: 11, color: '#6B7A88' },

  // ── Card siswa ──
  siswaCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 14,
    marginBottom: 10,
    shadowColor: SKY.mid,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 6,
    elevation: 2,
  },
  siswaTop: { flexDirection: 'row', alignItems: 'center', marginBottom: 10 },
  numBadge: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#EAF7FF',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
  },
  numText: { fontSize: 13, fontWeight: '700', color: SKY.mid },
  siswaNama: {
    fontSize: 14,
    fontWeight: '700',
    color: SKY.navy,
    textTransform: 'uppercase',
  },
  siswaNis: { fontSize: 11, color: '#8A98A5', marginTop: 1 },
  persenWrap: { alignItems: 'flex-end' },
  persenValue: { fontSize: 16, fontWeight: '800', color: '#22C55E' },
  persenLabel: { fontSize: 10, color: '#8A98A5', marginTop: 1 },

  // ── Grid Status H, I, S, A, T (Semester) ──
  statusGrid: { flexDirection: 'row', marginBottom: 10 },
  statusItem: { flex: 1, marginHorizontal: 2 },
  statusChip: { borderRadius: 8, paddingVertical: 6, alignItems: 'center' },
  statusChipKey: { fontSize: 10, fontWeight: '800' },
  statusChipVal: { fontSize: 13, fontWeight: '800', marginTop: 1 },

  // ── Grid 6 Hari Senin - Sabtu (Mingguan) ──
  hariGrid: {
    flexDirection: 'row',
    marginBottom: 8,
  },
  hariItem: {
    flex: 1,
    marginHorizontal: 2,
  },
  hariChip: {
    borderRadius: 10,
    paddingVertical: 6,
    alignItems: 'center',
    borderWidth: 1,
  },
  hariChipEmpty: {
    backgroundColor: '#F8FAFC',
    borderColor: '#E2E8F0',
  },
  hariChipOutOfMonth: {
    backgroundColor: '#FAFAFA',
    borderColor: '#F1F5F9',
  },
  hariLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: SKY.navy,
  },
  hariTgl: {
    fontSize: 9,
    fontWeight: '600',
    color: '#64748B',
    marginTop: 1,
  },
  hariStatusVal: {
    fontSize: 13,
    fontWeight: '800',
    marginTop: 3,
  },
  weeklyMiniSummary: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  weeklyMiniText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#64748B',
  },

  progressRow: { flexDirection: 'row', alignItems: 'center' },
  progressBarBg: {
    flex: 1,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#EEF3F7',
    overflow: 'hidden',
    marginRight: 10,
  },
  progressBarFill: {
    height: '100%',
    borderRadius: 3,
    backgroundColor: '#22C55E',
  },
  progressTotal: {
    fontSize: 11,
    color: '#8A98A5',
    minWidth: 50,
    textAlign: 'right',
  },

  // ── Tombol toggle lihat semua ──
  toggleBtn: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 14,
    paddingVertical: 12,
    marginTop: 4,
    borderWidth: 1.5,
    borderColor: '#E1E8EE',
    borderStyle: 'dashed',
  },
  toggleBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: SKY.mid,
    marginRight: 6,
  },

  // ── Card bulan ──
  bulanCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 14,
    marginBottom: 10,
    shadowColor: SKY.mid,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 6,
    elevation: 2,
  },
  bulanLeft: { flex: 1, flexDirection: 'row', alignItems: 'center' },
  bulanBadge: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: '#EAF7FF',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 14,
  },
  bulanBadgeText: { fontSize: 11, fontWeight: '800', color: SKY.mid },
  bulanNama: {
    fontSize: 15,
    fontWeight: '700',
    color: SKY.navy,
    marginBottom: 3,
  },
  bulanDetail: { fontSize: 11, color: '#8A98A5' },

  // ── Card minggu ──
  mingguCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 14,
    marginBottom: 10,
    shadowColor: SKY.mid,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 6,
    elevation: 2,
  },
  mingguBadge: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#EAF7FF',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 14,
  },
  mingguBadgeText: { fontSize: 13, fontWeight: '800', color: SKY.mid },
  mingguNama: {
    fontSize: 15,
    fontWeight: '700',
    color: SKY.navy,
    marginBottom: 3,
  },
  mingguDetail: { fontSize: 11, color: '#8A98A5' },

  // ── Modal ──
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  modalCard: { backgroundColor: '#fff', borderRadius: 22, padding: 20 },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 14,
  },
  modalAvatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#EAF7FF',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  modalNama: {
    fontSize: 16,
    fontWeight: '800',
    color: SKY.navy,
    textTransform: 'uppercase',
  },
  modalNis: { fontSize: 12, color: '#8A98A5', marginTop: 2 },
  modalDailyList: {
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 10,
    marginBottom: 14,
    gap: 6,
  },
  modalDailyRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  modalDailyDay: {
    fontSize: 12,
    fontWeight: '700',
    color: SKY.navy,
  },
  modalDailyBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  modalDailyStatus: {
    fontSize: 11,
    fontWeight: '700',
  },
  modalStatusGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  modalStatusCard: {
    width: '31%',
    borderRadius: 12,
    paddingVertical: 10,
    alignItems: 'center',
    marginBottom: 8,
  },
  modalStatusCount: { fontSize: 18, fontWeight: '800' },
  modalStatusLabel: { fontSize: 10, color: '#6B7A88', marginTop: 2 },
  modalSummary: {
    backgroundColor: '#F5FBFF',
    borderRadius: 12,
    padding: 12,
    marginBottom: 16,
    alignItems: 'center',
  },
  modalSummaryText: { fontSize: 12, color: '#3B5B73', fontWeight: '600' },
  modalClose: { borderRadius: 12, overflow: 'hidden' },
  modalCloseGradient: { paddingVertical: 14, alignItems: 'center' },
  modalCloseText: { fontSize: 14, fontWeight: '700', color: '#fff' },
});