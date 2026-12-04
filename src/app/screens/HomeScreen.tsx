// src/screens/HomeScreen.tsx
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import { memo, useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useAuth } from '../context/AuthContext';
import AbsenGuruCard from './AbsenGuruCard';
import KepsekDashboardView from './KepsekDashboardView';
import KepsekPengaturanAbsenCard from './KepsekPengaturanAbsenCard';

const SKY = {
  light: '#87CEEB',
  mid: '#4FACFE',
  deep: '#00C6FB',
  navy: '#0F4C81',
};
const TOP_PADDING =
  Platform.OS === 'android' ? (StatusBar.currentHeight || 24) + 16 : 60;
const API_BASE = 'https://taper-presensi.my.id/api';

const STATUS_TIDAK_HADIR: Record<
  string,
  { label: string; color: string; bg: string }
> = {
  S: { label: 'Sakit', color: '#F59E0B', bg: '#FEF3C7' },
  I: { label: 'Izin', color: '#3B82F6', bg: '#DBEAFE' },
  A: { label: 'Alpa', color: '#EF4444', bg: '#FEE2E2' },
  T: { label: 'Terlambat', color: '#F97316', bg: '#FFEDD5' },
};

const STATUS_OPTIONS = [
  { code: 'H', label: 'H', color: '#16A34A' },
  { code: 'S', label: 'S', color: '#D97706' },
  { code: 'I', label: 'I', color: '#2563EB' },
  { code: 'A', label: 'A', color: '#DC2626' },
  { code: 'T', label: 'T', color: '#EA580C' },
];

const SiswaEditRow = memo(function SiswaEditRow({
  siswa,
  index,
  selectedCode,
  onSelectStatus,
}: any) {
  return (
    <View style={styles.editSiswaRow}>
      <View style={{ flex: 1, marginRight: 8 }}>
        <Text numberOfLines={1} style={styles.siswaNama}>
          {index + 1}. {siswa.nama}
        </Text>
        <Text style={styles.siswaNis}>NIS {siswa.nis}</Text>
      </View>
      <View style={styles.statusBtnGroup}>
        {STATUS_OPTIONS.map((opt) => {
          const isSelected = selectedCode === opt.code;
          return (
            <Pressable
              key={opt.code}
              hitSlop={4}
              onPress={() => onSelectStatus(siswa.id, opt.code)}
              style={[
                styles.statusOptBtn,
                isSelected
                  ? {
                      backgroundColor: opt.color,
                      borderColor: opt.color,
                    }
                  : styles.statusOptBtnDefault,
              ]}
            >
              <Text
                style={[
                  styles.statusOptText,
                  isSelected
                    ? styles.statusOptTextActive
                    : styles.statusOptTextDefault,
                ]}
              >
                {opt.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
});

function QuickAction({ icon, label, onPress }: any) {
  return (
    <TouchableOpacity
      activeOpacity={0.8}
      onPress={onPress}
      style={styles.quickCard}
    >
      <View style={styles.quickIconWrap}>
        <Ionicons color={SKY.mid} name={icon} size={22} />
      </View>
      <Text style={styles.quickLabel}>{label}</Text>
    </TouchableOpacity>
  );
}

export default function HomeScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const { user } = useAuth();

  const scrollViewRef = useRef<ScrollView>(null);
  const catatanYRef = useRef<number>(0);

  const [daftarWaliKelas, setDaftarWaliKelas] = useState<any[]>([]);
  const [hariIni, setHariIni] = useState('');
  const [expandedJadwal, setExpandedJadwal] = useState<Record<string, boolean>>(
    {}
  );
  const [loadingWali, setLoadingWali] = useState(false);
  const [loadingSiswa, setLoadingSiswa] = useState(false);
  const [siswaDashboard, setSiswaDashboard] = useState<any>({
    hari_ini: '',
    profil: { nama_kelas: '', nis: '' },
    presensi_hari_ini: {
      tanggal: '',
      status: 'Belum Absen',
      keterangan: 'Belum ada catatan presensi hari ini',
      jam: '-',
      is_hadir: false,
    },
    rekap_absen: { H: 0, I: 0, S: 0, A: 0 },
    jadwal_hari_ini: [],
    catatan_disiplin: [],
  });

  // State Modal Edit Presensi Wali Kelas
  const [editModalVisible, setEditModalVisible] = useState(false);
  const [selectedKelasInfo, setSelectedKelasInfo] = useState<any>(null);
  const [selectedJadwal, setSelectedJadwal] = useState<any>(null);
  const [modalSiswaList, setModalSiswaList] = useState<any[]>([]);
  const [draftStatus, setDraftStatus] = useState<Record<string, string>>({});
  const [savingEdit, setSavingEdit] = useState(false);

  const isKepsek = (user?.role || user?.level || '').toLowerCase() === 'kepsek';
  const namaUser = user?.nama || 'Pengguna';
  const isGuru = user?.role === 'guru' || user?.level === 'guru';
  const isSiswa = (user?.role || user?.level || '').toLowerCase() === 'siswa';

  const toggleExpandJadwal = useCallback((idMengajar: any) => {
    setExpandedJadwal((prev) => ({
      ...prev,
      [idMengajar]: !prev[idMengajar],
    }));
  }, []);

  const fetchWaliData = useCallback(async () => {
    if (!isGuru || !user?.id) return;
    setLoadingWali(true);
    try {
      const token = user?.token || '';
      const now = new Date();
      const tanggal = `${now.getFullYear()}-${String(
        now.getMonth() + 1
      ).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
      const resWali = await fetch(
        `${API_BASE}/walikelas.php?id=${user.id}&tanggal=${tanggal}`,
        {
          headers: {
            Accept: 'application/json',
            Authorization: `Bearer ${token}`,
          },
        }
      );
      const jsonWali = await resWali.json();
      if (!jsonWali.success || !jsonWali.data?.is_walikelas) {
        setDaftarWaliKelas([]);
        return;
      }
      setHariIni(jsonWali.data.hari || '');
      const list = Array.isArray(jsonWali.data.daftar_kelas)
        ? jsonWali.data.daftar_kelas
        : [];
      setDaftarWaliKelas(list);
    } catch (e) {
      setDaftarWaliKelas([]);
    } finally {
      setLoadingWali(false);
    }
  }, [isGuru, user?.id, user?.token]);

  const fetchSiswaData = useCallback(async () => {
    const siswaId = user?.id_siswa || user?.id;
    if (!isSiswa || !siswaId) return;
    setLoadingSiswa(true);
    try {
      const token = user?.token || '';
      const res = await fetch(
        `${API_BASE}/siswa_portal.php?action=get_dashboard&id_siswa=${encodeURIComponent(
          siswaId
        )}&id=${encodeURIComponent(siswaId)}&_t=${Date.now()}`,
        {
          headers: {
            Accept: 'application/json',
            Authorization: `Bearer ${token}`,
          },
        }
      );
      const json = await res.json();
      if (json.success && json.data) {
        setSiswaDashboard((prev: any) => ({
          ...prev,
          ...json.data,
          jadwal_hari_ini: Array.isArray(json.data.jadwal_hari_ini)
            ? json.data.jadwal_hari_ini
            : [],
          catatan_disiplin: Array.isArray(json.data.catatan_disiplin)
            ? json.data.catatan_disiplin
            : [],
        }));
      }
    } catch (_) {
    } finally {
      setLoadingSiswa(false);
    }
  }, [isSiswa, user?.id, user?.id_siswa, user?.token]);

  useFocusEffect(
    useCallback(() => {
      if (isGuru) {
        fetchWaliData();
      } else if (isSiswa) {
        fetchSiswaData();
      }
    }, [isGuru, isSiswa, fetchWaliData, fetchSiswaData])
  );

  // Tangani navigasi dari banner notifikasi (misal Catatan Wali Kelas)
  useEffect(() => {
    const params = route?.params || {};
    if (params.refreshTs) {
      if (isSiswa) fetchSiswaData();
      else if (isGuru) fetchWaliData();
    }
    if (params.focusSection === 'catatan' && isSiswa) {
      const timer = setTimeout(() => {
        if (catatanYRef.current > 0) {
          scrollViewRef.current?.scrollTo({
            y: Math.max(0, catatanYRef.current - 16),
            animated: true,
          });
        } else {
          scrollViewRef.current?.scrollToEnd({ animated: true });
        }
      }, 550);
      return () => clearTimeout(timer);
    }
  }, [
    route?.params?.refreshTs,
    route?.params?.focusSection,
    isSiswa,
    isGuru,
    fetchSiswaData,
    fetchWaliData,
  ]);

  const openEditModal = useCallback((kelasObj: any, jadwalItem: any) => {
    if (!kelasObj || !jadwalItem) return;
    const absentMap: Record<string, string> = {};
    const listTidakHadir = jadwalItem.tidak_hadir || [];
    for (let i = 0; i < listTidakHadir.length; i++) {
      absentMap[listTidakHadir[i].id] = listTidakHadir[i].status;
    }
    const siswaKelas = Array.isArray(kelasObj.semua_siswa)
      ? kelasObj.semua_siswa
      : [];
    const baseList = siswaKelas.length > 0 ? siswaKelas : listTidakHadir;
    const initialDraft: Record<string, string> = {};
    for (let i = 0; i < baseList.length; i++) {
      const sid = baseList[i].id;
      initialDraft[sid] = absentMap[sid] || 'H';
    }
    setSelectedKelasInfo(kelasObj);
    setSelectedJadwal(jadwalItem);
    setModalSiswaList(baseList);
    setDraftStatus(initialDraft);
    setEditModalVisible(true);
  }, []);

  const handleSelectStatus = useCallback((siswaId: any, code: string) => {
    setDraftStatus((prev) => {
      if (prev[siswaId] === code) return prev;
      return { ...prev, [siswaId]: code };
    });
  }, []);

  const handleSaveEditWali = async () => {
    if (!selectedJadwal) return;
    setSavingEdit(true);
    try {
      const token = user?.token || '';
      const now = new Date();
      const tanggal = `${now.getFullYear()}-${String(
        now.getMonth() + 1
      ).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
      const updates = Object.keys(draftStatus).map((idSiswa) => ({
        id_siswa: Number(idSiswa),
        status: draftStatus[idSiswa],
      }));
      if (updates.length === 0) {
        Alert.alert('Info', 'Tidak ada data siswa untuk disimpan.');
        return;
      }
      const res = await fetch(
        `${API_BASE}/walikelas_update_absen.php?id=${user.id}`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            id_guru: user.id,
            id_mengajar: selectedJadwal.id_mengajar,
            tanggal,
            updates,
          }),
        }
      );
      const rawText = await res.text();
      let json = null;
      try {
        json = JSON.parse(rawText);
      } catch (parseErr) {
        Alert.alert(
          'Respon Server Tidak Valid',
          rawText.slice(0, 200) || `HTTP Status: ${res.status}`
        );
        return;
      }
      if (!json.success) {
        Alert.alert('Gagal', json.message || 'Gagal memperbarui presensi.');
        return;
      }
      setEditModalVisible(false);
      await fetchWaliData();
      Alert.alert(
        'Berhasil',
        json.message || 'Status kehadiran siswa berhasil diperbarui.'
      );
    } catch (err: any) {
      Alert.alert(
        'Error',
        err?.message || 'Terjadi kesalahan koneksi ke server.'
      );
    } finally {
      setSavingEdit(false);
    }
  };

  const renderSiswaEditItem = useCallback(
    ({ item, index }: any) => (
      <SiswaEditRow
        siswa={item}
        index={index}
        selectedCode={draftStatus[item.id] || 'H'}
        onSelectStatus={handleSelectStatus}
      />
    ),
    [draftStatus, handleSelectStatus]
  );

  const isWaliKelas = daftarWaliKelas.length > 0;
  const namaSemuaKelas = daftarWaliKelas.map((k) => k.kelas).join(' & ');
  const presensiToday = siswaDashboard.presensi_hari_ini || {};
  const todayStatusUpper = (presensiToday.status || '').toUpperCase();
  const isTodayHadir =
    presensiToday.is_hadir || todayStatusUpper === 'HADIR';
  const isTodayAlpa = todayStatusUpper === 'ALPA';

  const todayBadgeStyle = isTodayHadir
    ? {
        bg: '#DCFCE7',
        color: '#15803D',
        border: '#22C55E',
        icon: 'checkmark-circle' as const,
      }
    : isTodayAlpa
      ? {
          bg: '#FEE2E2',
          color: '#DC2626',
          border: '#EF4444',
          icon: 'close-circle' as const,
        }
      : {
          bg: '#FEF3C7',
          color: '#B45309',
          border: '#F59E0B',
          icon: 'time' as const,
        };

  return (
    <View style={styles.root}>
      <StatusBar
        backgroundColor="transparent"
        barStyle="light-content"
        translucent
      />
      <ScrollView
        ref={scrollViewRef}
        bounces={false}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <LinearGradient
          colors={[SKY.mid, SKY.deep, SKY.light]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.hero}
        >
          <View style={styles.heroTopRow}>
            <View style={styles.avatarWrap}>
              <Ionicons color={SKY.mid} name="person" size={20} />
            </View>
          </View>
          <Text style={styles.headerSub}>Halo 👋 {namaUser}</Text>
          <Text style={styles.heroTitle}>Presensi Online</Text>
          <Text style={styles.heroSubtitle}>
            {isSiswa
              ? 'Pantau status kehadiranmu dan jadwal pelajaran hari ini.'
              : 'Absen jadi lebih mudah, cepat, dan akurat — di mana pun kamu berada.'}
          </Text>
          {isGuru && (
            <View style={styles.roleBadge}>
              <Ionicons
                color="#fff"
                name={isWaliKelas ? 'ribbon' : 'school-outline'}
                size={14}
              />
              <Text style={styles.roleBadgeText}>
                {loadingWali
                  ? 'Memeriksa status wali kelas...'
                  : isWaliKelas
                    ? `Guru • Wali Kelas ${namaSemuaKelas}`
                    : 'Guru Mata Pelajaran (Bukan Wali Kelas)'}
              </Text>
            </View>
          )}
          {isSiswa && (
            <View style={styles.roleBadge}>
              <Ionicons color="#fff" name="school-outline" size={14} />
              <Text style={styles.roleBadgeText}>
                {loadingSiswa
                  ? 'Memuat data siswa...'
                  : `Siswa • ${
                      siswaDashboard.profil?.nama_kelas || 'Kelas'
                    } (NIS: ${
                      siswaDashboard.profil?.nis || user?.nis || '-'
                    })`}
              </Text>
            </View>
          )}
          {isKepsek && (
            <View style={styles.roleBadge}>
              <Ionicons color="#fff" name="shield-checkmark" size={14} />
              <Text style={styles.roleBadgeText}>
                Kepala Sekolah • Monitoring & Evaluasi Sekolah
              </Text>
            </View>
          )}
        </LinearGradient>

        <View style={styles.content}>
          {isSiswa && (
            <>
              {loadingSiswa ? (
                <View style={styles.waliSection}>
                  <View style={styles.loadingBox}>
                    <ActivityIndicator color={SKY.mid} />
                    <Text style={styles.loadingText}>
                      Memuat kehadiran & jadwal hari ini...
                    </Text>
                  </View>
                </View>
              ) : (
                <>
                  <Text style={styles.sectionTitle}>Kehadiran Hari Ini</Text>
                  <View
                    style={[
                      styles.studentTodayCard,
                      { borderLeftColor: todayBadgeStyle.border },
                    ]}
                  >
                    <View style={styles.studentTodayTop}>
                      <View
                        style={[
                          styles.studentTodayIcon,
                          { backgroundColor: todayBadgeStyle.bg },
                        ]}
                      >
                        <Ionicons
                          color={todayBadgeStyle.color}
                          name={todayBadgeStyle.icon}
                          size={28}
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.studentTodayDate}>
                          {siswaDashboard.hari_ini
                            ? `${siswaDashboard.hari_ini}, `
                            : ''}
                          {presensiToday.tanggal || '-'}
                        </Text>
                        <Text
                          style={[
                            styles.studentTodayStatus,
                            { color: todayBadgeStyle.color },
                          ]}
                        >
                          {presensiToday.status || 'Belum Absen'}
                        </Text>
                        <Text style={styles.studentTodayDesc}>
                          {presensiToday.keterangan ||
                            'Belum ada catatan presensi hari ini'}
                          {presensiToday.jam && presensiToday.jam !== '-'
                            ? ` • Pukul ${presensiToday.jam}`
                            : ''}
                        </Text>
                      </View>
                    </View>
                    <View style={styles.studentMiniStats}>
                      <View
                        style={[
                          styles.miniStatBox,
                          { backgroundColor: '#DCFCE7' },
                        ]}
                      >
                        <Text
                          style={[styles.miniStatNum, { color: '#15803D' }]}
                        >
                          {siswaDashboard.rekap_absen?.H ?? 0}
                        </Text>
                        <Text
                          style={[styles.miniStatLbl, { color: '#15803D' }]}
                        >
                          Hadir
                        </Text>
                      </View>
                      <View
                        style={[
                          styles.miniStatBox,
                          { backgroundColor: '#DBEAFE' },
                        ]}
                      >
                        <Text
                          style={[styles.miniStatNum, { color: '#1D4ED8' }]}
                        >
                          {siswaDashboard.rekap_absen?.I ?? 0}
                        </Text>
                        <Text
                          style={[styles.miniStatLbl, { color: '#1D4ED8' }]}
                        >
                          Izin
                        </Text>
                      </View>
                      <View
                        style={[
                          styles.miniStatBox,
                          { backgroundColor: '#FEF3C7' },
                        ]}
                      >
                        <Text
                          style={[styles.miniStatNum, { color: '#B45309' }]}
                        >
                          {siswaDashboard.rekap_absen?.S ?? 0}
                        </Text>
                        <Text
                          style={[styles.miniStatLbl, { color: '#B45309' }]}
                        >
                          Sakit
                        </Text>
                      </View>
                      <View
                        style={[
                          styles.miniStatBox,
                          { backgroundColor: '#FEE2E2' },
                        ]}
                      >
                        <Text
                          style={[styles.miniStatNum, { color: '#B91C1C' }]}
                        >
                          {siswaDashboard.rekap_absen?.A ?? 0}
                        </Text>
                        <Text
                          style={[styles.miniStatLbl, { color: '#B91C1C' }]}
                        >
                          Alpa
                        </Text>
                      </View>
                    </View>
                  </View>

                  <View style={styles.waliSection}>
                    <View style={styles.waliHeader}>
                      <View style={styles.waliTitleWrap}>
                        <View style={styles.waliIcon}>
                          <Ionicons color="#fff" name="book" size={18} />
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.waliTitle}>
                            Jadwal Mata Pelajaran Hari Ini
                          </Text>
                          <Text style={styles.waliSub}>
                            {siswaDashboard.hari_ini || 'Hari Ini'} •{' '}
                            {siswaDashboard.profil?.nama_kelas || 'Kelas'}
                          </Text>
                        </View>
                      </View>
                    </View>

                    {siswaDashboard.jadwal_hari_ini.length === 0 ? (
                      <View style={styles.emptyBox}>
                        <Ionicons
                          color="#64748B"
                          name="calendar-clear-outline"
                          size={30}
                        />
                        <Text style={styles.emptyTextNeutral}>
                          Tidak ada jadwal mata pelajaran hari ini
                        </Text>
                      </View>
                    ) : (
                      <View style={styles.jadwalList}>
                        {siswaDashboard.jadwal_hari_ini.map((mp: any) => {
                          const stUpper = (
                            mp.status_absen || ''
                          ).toUpperCase();
                          const pillStyle =
                            stUpper === 'HADIR'
                              ? { bg: '#DCFCE7', color: '#15803D' }
                              : stUpper === 'IZIN'
                                ? { bg: '#DBEAFE', color: '#1D4ED8' }
                                : stUpper === 'SAKIT'
                                  ? { bg: '#FEF3C7', color: '#B45309' }
                                  : stUpper === 'ALPA'
                                    ? { bg: '#FEE2E2', color: '#DC2626' }
                                    : { bg: '#F1F5F9', color: '#64748B' };
                          return (
                            <View
                              key={mp.id_mengajar}
                              style={styles.jadwalCard}
                            >
                              <View style={styles.jadwalTopRow}>
                                <View style={styles.jamBadge}>
                                  <Text style={styles.jamKeText}>
                                    Jam {mp.jamke}
                                  </Text>
                                  {mp.jam_mengajar ? (
                                    <Text style={styles.jamWaktuText}>
                                      {mp.jam_mengajar}
                                    </Text>
                                  ) : null}
                                </View>
                                <View style={{ flex: 1, marginRight: 8 }}>
                                  <Text
                                    numberOfLines={1}
                                    style={styles.mapelTitle}
                                  >
                                    {mp.nama_mapel}
                                  </Text>
                                  <Text
                                    numberOfLines={1}
                                    style={styles.guruSub}
                                  >
                                    {mp.nama_guru}
                                  </Text>
                                </View>
                                <View
                                  style={[
                                    styles.absenPill,
                                    { backgroundColor: pillStyle.bg },
                                  ]}
                                >
                                  <Text
                                    style={[
                                      styles.absenPillText,
                                      { color: pillStyle.color },
                                    ]}
                                  >
                                    {mp.status_absen || 'Belum Absen'}
                                  </Text>
                                </View>
                              </View>
                            </View>
                          );
                        })}
                      </View>
                    )}
                  </View>

                  {Array.isArray(siswaDashboard.catatan_disiplin) &&
                    siswaDashboard.catatan_disiplin.length > 0 && (
                      <View
                        onLayout={(e) => {
                          catatanYRef.current = e.nativeEvent.layout.y;
                        }}
                      >
                        <Text style={styles.sectionTitle}>
                          Catatan dari Wali Kelas
                        </Text>
                        {siswaDashboard.catatan_disiplin.map((c: any) => {
                          const isPeringatan = c.kategori === 'PERINGATAN';
                          const isApresiasi = c.kategori === 'APRESIASI';
                          const borderCol = isPeringatan
                            ? '#EF4444'
                            : isApresiasi
                              ? '#16A34A'
                              : '#F59E0B';
                          const badgeBg = isPeringatan
                            ? '#FEE2E2'
                            : isApresiasi
                              ? '#DCFCE7'
                              : '#FEF3C7';
                          return (
                            <View
                              key={String(c.id_catatan)}
                              style={[
                                styles.waliSection,
                                {
                                  borderLeftWidth: 4,
                                  borderLeftColor: borderCol,
                                  marginBottom: 12,
                                },
                              ]}
                            >
                              <View
                                style={{
                                  flexDirection: 'row',
                                  justifyContent: 'space-between',
                                  alignItems: 'center',
                                  marginBottom: 4,
                                }}
                              >
                                <Text
                                  style={{
                                    fontSize: 11,
                                    fontWeight: '800',
                                    color: borderCol,
                                  }}
                                >
                                  {c.kategori} • {c.tanggal}
                                </Text>
                                <View
                                  style={{
                                    backgroundColor: badgeBg,
                                    paddingHorizontal: 8,
                                    paddingVertical: 2,
                                    borderRadius: 6,
                                  }}
                                >
                                  <Text
                                    style={{
                                      fontSize: 10,
                                      fontWeight: '700',
                                      color: borderCol,
                                    }}
                                  >
                                    {c.nama_walikelas}
                                  </Text>
                                </View>
                              </View>
                              <Text
                                style={{
                                  fontSize: 14,
                                  fontWeight: '800',
                                  color: '#0F4C81',
                                }}
                              >
                                {c.judul}
                              </Text>
                              <Text
                                style={{
                                  fontSize: 12,
                                  color: '#475569',
                                  marginTop: 4,
                                  lineHeight: 18,
                                }}
                              >
                                {c.isi_catatan}
                              </Text>
                            </View>
                          );
                        })}
                      </View>
                    )}
                </>
              )}
            </>
          )}

          {isKepsek && <KepsekDashboardView user={user} />}
          {isKepsek && <KepsekPengaturanAbsenCard user={user} />}

          {!isSiswa && !isKepsek && (
            <Text style={styles.sectionTitle}>Aksi Cepat</Text>
          )}
          {!isSiswa && !isKepsek && (
            <View style={styles.quickRow}>
              <QuickAction
                icon="location"
                label="Presensi"
                onPress={() => navigation.navigate('Presensi')}
              />
              <QuickAction
                icon="bar-chart"
                label="Rekap"
                onPress={() => navigation.navigate('Rekap Absen')}
              />
              <QuickAction
                icon="calendar"
                label="Jadwal"
                onPress={() => navigation.navigate('Jadwal')}
              />
            </View>
          )}

          {isGuru && (
            <>
              <AbsenGuruCard user={user} />
              {loadingWali ? (
                <View style={styles.waliSection}>
                  <View style={styles.loadingBox}>
                    <ActivityIndicator color={SKY.mid} />
                    <Text style={styles.loadingText}>
                      Memuat data kelas wali...
                    </Text>
                  </View>
                </View>
              ) : !isWaliKelas ? (
                <View style={[styles.waliSection, styles.nonWaliSection]}>
                  <View style={styles.waliHeader}>
                    <View style={styles.waliTitleWrap}>
                      <View
                        style={[
                          styles.waliIcon,
                          { backgroundColor: '#94A3B8' },
                        ]}
                      >
                        <Ionicons
                          color="#fff"
                          name="person-outline"
                          size={18}
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.waliTitle}>Bukan Wali Kelas</Text>
                        <Text style={styles.waliSub}>
                          Anda login sebagai Guru Pengajar (tidak mengampu kelas)
                        </Text>
                      </View>
                    </View>
                  </View>
                </View>
              ) : (
                daftarWaliKelas.map((kelasObj) => {
                  const jadwalList = kelasObj.jadwal || [];
                  return (
                    <View key={kelasObj.id_kelas} style={styles.waliSection}>
                      <View style={styles.waliHeader}>
                        <View
                          style={[
                            styles.waliTitleWrap,
                            { alignItems: 'flex-start' },
                          ]}
                        >
                          <View style={styles.waliIcon}>
                            <Ionicons color="#fff" name="people" size={18} />
                          </View>
                          <View style={{ flex: 1 }}>
                            <Text style={styles.waliTitle}>
                              Wali Kelas {kelasObj.kelas}
                            </Text>
                            <Text style={styles.waliSub}>
                              Jadwal & Presensi Siswa • {hariIni || 'Hari Ini'}
                            </Text>
                            {isWaliKelas && (
                              <View>
                                <TouchableOpacity
                                  activeOpacity={0.85}
                                  onPress={() =>
                                    navigation.navigate('WaliKelasCatatan', {
                                      id_kelas: kelasObj.id_kelas,
                                      nama_kelas: kelasObj.kelas,
                                    })
                                  }
                                  style={{
                                    flexDirection: 'row',
                                    alignItems: 'center',
                                    marginTop: 10,
                                    backgroundColor: '#FFFBEB',
                                    paddingHorizontal: 10,
                                    paddingVertical: 8,
                                    borderRadius: 10,
                                    borderWidth: 1,
                                    borderColor: '#FDE68A',
                                  }}
                                >
                                  <Ionicons
                                    name="clipboard-outline"
                                    size={16}
                                    color="#B45309"
                                    style={{ marginRight: 6 }}
                                  />
                                  <Text
                                    style={{
                                      flex: 1,
                                      fontSize: 13,
                                      fontWeight: '800',
                                      color: '#0F4C81',
                                    }}
                                  >
                                    Catatan Disiplin Siswa ({kelasObj.kelas})
                                  </Text>
                                  <Ionicons
                                    name="chevron-forward"
                                    size={16}
                                    color="#4FACFE"
                                  />
                                </TouchableOpacity>
                              </View>
                            )}
                          </View>
                        </View>
                      </View>

                      {jadwalList.length === 0 ? (
                        <View style={styles.emptyBox}>
                          <Ionicons
                            color="#64748B"
                            name="calendar-clear-outline"
                            size={30}
                          />
                          <Text style={styles.emptyTextNeutral}>
                            Tidak ada jadwal pelajaran untuk kelas ini hari ini
                          </Text>
                        </View>
                      ) : (
                        <View style={styles.jadwalList}>
                          {jadwalList.map((item: any) => {
                            const isExpanded =
                              !!expandedJadwal[item.id_mengajar];
                            const hasAbsent = item.jumlah_tidak_hadir > 0;
                            return (
                              <View
                                key={item.id_mengajar}
                                style={styles.jadwalCard}
                              >
                                <View style={styles.jadwalTopRow}>
                                  <Pressable
                                    onPress={() =>
                                      toggleExpandJadwal(item.id_mengajar)
                                    }
                                    style={styles.jadwalInfoArea}
                                  >
                                    <View style={{ flex: 1, marginRight: 8 }}>
                                      <Text
                                        numberOfLines={1}
                                        style={styles.mapelTitle}
                                      >
                                        {item.mapel}
                                      </Text>
                                      <Text
                                        numberOfLines={1}
                                        style={styles.guruSub}
                                      >
                                        {item.guru || '-'} • Jam ke-
                                        {item.jamke || '-'}
                                      </Text>
                                    </View>
                                    <View
                                      style={[
                                        styles.absenCountBadge,
                                        {
                                          backgroundColor: hasAbsent
                                            ? '#FEE2E2'
                                            : '#DCFCE7',
                                        },
                                      ]}
                                    >
                                      <Text
                                        style={[
                                          styles.absenCountText,
                                          {
                                            color: hasAbsent
                                              ? '#DC2626'
                                              : '#15803D',
                                          },
                                        ]}
                                      >
                                        {hasAbsent
                                          ? `${item.jumlah_tidak_hadir} Absen`
                                          : 'Hadir Semua'}
                                      </Text>
                                    </View>
                                  </Pressable>
                                  <TouchableOpacity
                                    onPress={() =>
                                      openEditModal(kelasObj, item)
                                    }
                                    style={styles.editWaliBtn}
                                  >
                                    <Ionicons
                                      color={SKY.navy}
                                      name="create-outline"
                                      size={16}
                                    />
                                  </TouchableOpacity>
                                </View>

                                {isExpanded && hasAbsent && (
                                  <View style={styles.absentDetailBox}>
                                    {(item.tidak_hadir || []).map(
                                      (th: any, idx: number) => {
                                        const stInfo =
                                          STATUS_TIDAK_HADIR[th.status] || {
                                            label: th.status,
                                            color: '#64748B',
                                            bg: '#F1F5F9',
                                          };
                                        return (
                                          <View
                                            key={th.id || idx}
                                            style={styles.absentItemRow}
                                          >
                                            <Text
                                              numberOfLines={1}
                                              style={styles.absentSiswaName}
                                            >
                                              • {th.nama}
                                            </Text>
                                            <View
                                              style={[
                                                styles.absentStatusPill,
                                                { backgroundColor: stInfo.bg },
                                              ]}
                                            >
                                              <Text
                                                style={[
                                                  styles.absentStatusText,
                                                  { color: stInfo.color },
                                                ]}
                                              >
                                                {stInfo.label}
                                              </Text>
                                            </View>
                                          </View>
                                        );
                                      }
                                    )}
                                  </View>
                                )}
                              </View>
                            );
                          })}
                        </View>
                      )}
                    </View>
                  );
                })
              )}
            </>
          )}
        </View>
      </ScrollView>

      {/* ── MODAL EDIT PRESENSI WALI KELAS ── */}
      <Modal
        animationType="slide"
        onRequestClose={() => setEditModalVisible(false)}
        transparent
        visible={editModalVisible}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.modalTitle}>
                  Edit Presensi • {selectedKelasInfo?.kelas || ''}
                </Text>
                <Text style={styles.modalSub}>
                  {selectedJadwal?.mapel || ''}
                </Text>
              </View>
              <Pressable onPress={() => setEditModalVisible(false)}>
                <Ionicons color={SKY.navy} name="close" size={24} />
              </Pressable>
            </View>
            <FlatList
              data={modalSiswaList}
              keyExtractor={(item) => String(item.id)}
              renderItem={renderSiswaEditItem}
              initialNumToRender={15}
              maxToRenderPerBatch={15}
              windowSize={7}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{ paddingBottom: 16 }}
            />
            <TouchableOpacity
              disabled={savingEdit}
              onPress={handleSaveEditWali}
              style={styles.saveModalBtn}
            >
              {savingEdit ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.saveModalBtnText}>
                  Simpan Perubahan Presensi
                </Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#F5FBFF' },
  scrollContent: { paddingBottom: 110 },
  hero: {
    paddingTop: TOP_PADDING,
    paddingHorizontal: 22,
    paddingBottom: 28,
    borderBottomLeftRadius: 30,
    borderBottomRightRadius: 30,
  },
  heroTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  avatarWrap: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#fff',
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerSub: { color: 'rgba(255,255,255,0.92)', fontSize: 13, fontWeight: '600' },
  heroTitle: { color: '#fff', fontSize: 24, fontWeight: '800', marginTop: 2 },
  heroSubtitle: {
    color: 'rgba(255,255,255,0.9)',
    fontSize: 12,
    marginTop: 4,
    lineHeight: 18,
  },
  roleBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(255,255,255,0.22)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    marginTop: 10,
    gap: 6,
  },
  roleBadgeText: { color: '#fff', fontSize: 11, fontWeight: '700' },
  content: { paddingHorizontal: 18, paddingTop: 18 },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: SKY.navy,
    marginBottom: 10,
  },
  quickRow: { flexDirection: 'row', gap: 10, marginBottom: 18 },
  quickCard: {
    flex: 1,
    backgroundColor: '#fff',
    borderRadius: 18,
    paddingVertical: 14,
    alignItems: 'center',
    shadowColor: SKY.mid,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 2,
  },
  quickIconWrap: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: '#E0F2FE',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 6,
  },
  quickLabel: { fontSize: 12, fontWeight: '800', color: SKY.navy },
  studentTodayCard: {
    backgroundColor: '#fff',
    borderRadius: 20,
    padding: 16,
    marginBottom: 18,
    borderLeftWidth: 5,
    shadowColor: SKY.mid,
    shadowOpacity: 0.1,
    shadowRadius: 10,
    elevation: 3,
  },
  studentTodayTop: { flexDirection: 'row', alignItems: 'center', marginBottom: 14 },
  studentTodayIcon: {
    width: 50,
    height: 50,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  studentTodayDate: { fontSize: 11, color: '#64748B', fontWeight: '600' },
  studentTodayStatus: { fontSize: 18, fontWeight: '800', marginTop: 1 },
  studentTodayDesc: { fontSize: 11, color: '#475569', marginTop: 2 },
  studentMiniStats: { flexDirection: 'row', gap: 8 },
  miniStatBox: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 9,
    alignItems: 'center',
  },
  miniStatNum: { fontSize: 16, fontWeight: '800' },
  miniStatLbl: { fontSize: 10, fontWeight: '700', marginTop: 1 },
  waliSection: {
    backgroundColor: '#fff',
    borderRadius: 20,
    padding: 16,
    marginBottom: 18,
    shadowColor: SKY.mid,
    shadowOpacity: 0.09,
    shadowRadius: 10,
    elevation: 3,
  },
  nonWaliSection: { opacity: 0.9 },
  waliHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  waliTitleWrap: { flexDirection: 'row', alignItems: 'center', flex: 1 },
  waliIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: SKY.mid,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
  },
  waliTitle: { fontSize: 15, fontWeight: '800', color: SKY.navy },
  waliSub: { fontSize: 11, color: '#64748B', marginTop: 1 },
  loadingBox: { alignItems: 'center', paddingVertical: 16 },
  loadingText: { fontSize: 12, color: '#64748B', marginTop: 6 },
  emptyBox: { alignItems: 'center', paddingVertical: 18 },
  emptyTextNeutral: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 6,
    textAlign: 'center',
  },
  jadwalList: { gap: 10 },
  jadwalCard: {
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  jadwalTopRow: { flexDirection: 'row', alignItems: 'center' },
  jadwalInfoArea: { flex: 1, flexDirection: 'row', alignItems: 'center' },
  jamBadge: {
    backgroundColor: '#E0F2FE',
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 8,
    marginRight: 10,
    alignItems: 'center',
    minWidth: 54,
  },
  jamKeText: { fontSize: 11, fontWeight: '800', color: SKY.navy },
  jamWaktuText: { fontSize: 9, color: '#475569', marginTop: 1 },
  mapelTitle: { fontSize: 13, fontWeight: '800', color: SKY.navy },
  guruSub: { fontSize: 11, color: '#64748B', marginTop: 2 },
  absenPill: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 8 },
  absenPillText: { fontSize: 10, fontWeight: '800' },
  absenCountBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    marginRight: 8,
  },
  absenCountText: { fontSize: 10, fontWeight: '800' },
  editWaliBtn: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: '#E0F2FE',
    justifyContent: 'center',
    alignItems: 'center',
  },
  absentDetailBox: {
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    gap: 6,
  },
  absentItemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  absentSiswaName: { fontSize: 12, color: '#334155', flex: 1, marginRight: 8 },
  absentStatusPill: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6 },
  absentStatusText: { fontSize: 10, fontWeight: '800' },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: '#fff',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    maxHeight: '85%',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 14,
  },
  modalTitle: { fontSize: 16, fontWeight: '800', color: SKY.navy },
  modalSub: { fontSize: 12, color: '#64748B', marginTop: 2 },
  editSiswaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  siswaNama: { fontSize: 13, fontWeight: '700', color: SKY.navy },
  siswaNis: { fontSize: 11, color: '#64748B', marginTop: 1 },
  statusBtnGroup: { flexDirection: 'row', gap: 5 },
  statusOptBtn: {
    width: 30,
    height: 30,
    borderRadius: 8,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  statusOptBtnDefault: {
    backgroundColor: '#F8FAFC',
    borderColor: '#CBD5E1',
  },
  statusOptText: { fontSize: 11, fontWeight: '800' },
  statusOptTextActive: { color: '#fff' },
  statusOptTextDefault: { color: '#475569' },
  saveModalBtn: {
    backgroundColor: SKY.mid,
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: 'center',
    marginTop: 10,
  },
  saveModalBtnText: { color: '#fff', fontSize: 14, fontWeight: '800' },
});