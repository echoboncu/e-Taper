// src/screens/BukuNilaiScreen.js
import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  Platform,
  StatusBar,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Pressable,
  Linking,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../context/AuthContext';

const SKY = {
  light: '#87CEEB',
  mid: '#4FACFE',
  deep: '#00C6FB',
  navy: '#0F4C81',
};

const TOP_PADDING =
  Platform.OS === 'android' ? (StatusBar.currentHeight || 24) + 12 : 52;

const API_BASE = 'https://taper-presensi.my.id/api';
const API_URL = `${API_BASE}/buku_nilai.php`;
const EXPORT_URL = `${API_BASE}/export_nilai.php`;

const QUICK_KATEGORI = [
  'Nilai Harian',
  'Nilai Praktek',
  'Tugas',
  'Ulangan Harian',
  'UTS',
  'UAS',
];

export default function BukuNilaiScreen({ onClose }) {
  const { user } = useAuth();

  // Navigasi step: 'kelas' | 'mapel' | 'kategori' | 'input_nilai' | 'rekap'
  const [step, setStep] = useState('kelas');
  const [selectedKelas, setSelectedKelas] = useState(null);
  const [selectedMapel, setSelectedMapel] = useState(null);
  const [selectedKategori, setSelectedKategori] = useState(null);

  // Data lists
  const [kelasList, setKelasList] = useState([]);
  const [mapelList, setMapelList] = useState([]);
  const [kategoriList, setKategoriList] = useState([]);
  const [siswaList, setSiswaList] = useState([]);

  // Data Rekap Leger
  const [rekapData, setRekapData] = useState({
    mode_hitung: 'rata_rata',
    total_bobot: 0,
    kategori: [],
    siswa: [],
  });
  const [bobotModal, setBobotModal] = useState(false);
  const [bobotDrafts, setBobotDrafts] = useState([]);
  const [savingBobot, setSavingBobot] = useState(false);

  // Form tambah kategori
  const [namaKategori, setNamaKategori] = useState('');
  const [addingKategori, setAddingKategori] = useState(false);

  // Loading & feedback
  const [loading, setLoading] = useState(false);
  const [savingNilai, setSavingNilai] = useState(false);
  const [feedback, setFeedback] = useState(null);

  const showFeedback = (type, message) => {
    setFeedback({ type, message });
    setTimeout(() => setFeedback(null), 3500);
  };

  // Ambil id_guru dari useAuth() atau dari AsyncStorage / localStorage
  const getGuruId = useCallback(async () => {
    if (user?.id_guru) return user.id_guru;
    if (user?.id) return user.id;

    const keys = ['user', 'auth_user', 'userData', 'guru', '@user'];
    for (const k of keys) {
      try {
        const raw =
          Platform.OS === 'web'
            ? window.localStorage.getItem(k)
            : await AsyncStorage.getItem(k);
        if (raw) {
          const parsed = JSON.parse(raw);
          const id =
            parsed?.id_guru ||
            parsed?.id ||
            parsed?.user?.id_guru ||
            parsed?.user?.id;
          if (id) return id;
        }
      } catch (_) {}
    }
    return '';
  }, [user]);

  // ── 1. Load Daftar Kelas (Mengajar & Wali Kelas) ──
  const fetchKelas = useCallback(async () => {
    const guruId = await getGuruId();
    setLoading(true);
    try {
      const res = await fetch(
        `${API_URL}?action=get_kelas&id=${encodeURIComponent(
          guruId
        )}&id_guru=${encodeURIComponent(guruId)}`,
        {
          headers: {
            Accept: 'application/json',
            Authorization: `Bearer ${user?.token || ''}`,
          },
        }
      );
      const json = await res.json();
      if (json.success) {
        setKelasList(json.data || []);
      } else {
        showFeedback('error', json.message || 'Gagal memuat daftar kelas.');
      }
    } catch (e) {
      showFeedback('error', 'Tidak dapat terhubung ke server.');
    } finally {
      setLoading(false);
    }
  }, [getGuruId, user?.token]);

  useEffect(() => {
    fetchKelas();
  }, [fetchKelas]);

  // ── 2. Load Mata Pelajaran yang Diajar Guru pada Kelas Terpilih ──
  const fetchMapel = async (kelas) => {
    const guruId = await getGuruId();
    const kelasId = kelas?.id_kelas || kelas?.id_mkelas || '';

    setLoading(true);
    try {
      const res = await fetch(
        `${API_URL}?action=get_mapel&id=${encodeURIComponent(
          guruId
        )}&id_guru=${encodeURIComponent(guruId)}&id_kelas=${encodeURIComponent(
          kelasId
        )}`,
        {
          headers: {
            Accept: 'application/json',
            Authorization: `Bearer ${user?.token || ''}`,
          },
        }
      );
      const json = await res.json();
      if (json.success) {
        const list = json.data || [];
        if (list.length === 0 && kelas?.is_wali) {
          setMapelList([
            {
              id_mapel: 0,
              kode_mapel: 'WALI',
              nama_mapel: 'Penilaian Umum / Wali Kelas',
            },
          ]);
        } else {
          setMapelList(list);
        }
      } else {
        showFeedback('error', json.message || 'Gagal memuat mata pelajaran.');
      }
    } catch (e) {
      showFeedback('error', 'Tidak dapat terhubung ke server.');
    } finally {
      setLoading(false);
    }
  };

  const handleSelectKelas = (kelas) => {
    setSelectedKelas(kelas);
    setSelectedMapel(null);
    setStep('mapel');
    fetchMapel(kelas);
  };

  // ── 3. Load Kategori Nilai per Kelas & Mata Pelajaran ──
  const fetchKategori = async (kelas, mapel) => {
    const guruId = await getGuruId();
    const kelasId = kelas?.id_kelas || kelas?.id_mkelas || '';
    const mapelId = mapel?.id_mapel ?? 0;

    setLoading(true);
    try {
      const res = await fetch(
        `${API_URL}?action=get_kategori&id=${encodeURIComponent(
          guruId
        )}&id_guru=${encodeURIComponent(guruId)}&id_kelas=${encodeURIComponent(
          kelasId
        )}&id_mapel=${encodeURIComponent(mapelId)}`,
        {
          headers: {
            Accept: 'application/json',
            Authorization: `Bearer ${user?.token || ''}`,
          },
        }
      );
      const json = await res.json();
      if (json.success) {
        setKategoriList(json.data || []);
      } else {
        showFeedback('error', json.message || 'Gagal memuat kategori nilai.');
      }
    } catch (e) {
      showFeedback('error', 'Tidak dapat terhubung ke server.');
    } finally {
      setLoading(false);
    }
  };

  const handleSelectMapel = (mapel) => {
    setSelectedMapel(mapel);
    setNamaKategori('');
    setStep('kategori');
    fetchKategori(selectedKelas, mapel);
  };

  // ── Tambah Kategori Nilai Baru ──
  const handleAddKategori = async () => {
    const trimmed = namaKategori.trim();
    if (!trimmed) {
      showFeedback('error', 'Masukkan nama kategori nilai terlebih dahulu.');
      return;
    }

    const guruId = await getGuruId();
    const kelasId = selectedKelas?.id_kelas || selectedKelas?.id_mkelas;
    const mapelId = selectedMapel?.id_mapel ?? 0;

    setAddingKategori(true);
    try {
      const res = await fetch(`${API_URL}?id=${encodeURIComponent(guruId)}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          Authorization: `Bearer ${user?.token || ''}`,
        },
        body: JSON.stringify({
          action: 'add_kategori',
          id: guruId,
          id_guru: guruId,
          id_kelas: kelasId,
          id_mapel: mapelId,
          nama_kategori: trimmed,
        }),
      });
      const json = await res.json();
      if (json.success) {
        setNamaKategori('');
        showFeedback('success', 'Kategori nilai berhasil ditambahkan.');
        fetchKategori(selectedKelas, selectedMapel);
      } else {
        showFeedback('error', json.message || 'Gagal menambah kategori.');
      }
    } catch (e) {
      showFeedback('error', 'Tidak dapat terhubung ke server.');
    } finally {
      setAddingKategori(false);
    }
  };

  // ── Hapus Kategori Nilai ──
  const handleDeleteKategori = (kat) => {
    const doDelete = async () => {
      const guruId = await getGuruId();
      try {
        const res = await fetch(`${API_URL}?id=${encodeURIComponent(guruId)}`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
            Authorization: `Bearer ${user?.token || ''}`,
          },
          body: JSON.stringify({
            action: 'delete_kategori',
            id: guruId,
            id_guru: guruId,
            id_kategori: kat.id_kategori,
          }),
        });
        const json = await res.json();
        if (json.success) {
          showFeedback('success', 'Kategori dihapus.');
          fetchKategori(selectedKelas, selectedMapel);
        } else {
          showFeedback('error', json.message || 'Gagal menghapus kategori.');
        }
      } catch (e) {
        showFeedback('error', 'Tidak dapat terhubung ke server.');
      }
    };

    if (Platform.OS === 'web') {
      // eslint-disable-next-line no-alert
      if (
        window.confirm(
          `Hapus kategori "${kat.nama_kategori}" beserta seluruh nilainya?`
        )
      ) {
        doDelete();
      }
    } else {
      Alert.alert(
        'Hapus Kategori',
        `Hapus kategori "${kat.nama_kategori}" beserta seluruh nilainya?`,
        [
          { text: 'Batal', style: 'cancel' },
          { text: 'Hapus', style: 'destructive', onPress: doDelete },
        ]
      );
    }
  };

  // ── 4. Load Daftar Siswa + Form Input Nilai ──
  const handleSelectKategori = async (kat) => {
    const guruId = await getGuruId();
    const kelasId = selectedKelas?.id_kelas || selectedKelas?.id_mkelas || '';
    setSelectedKategori(kat);
    setStep('input_nilai');
    setLoading(true);
    try {
      const res = await fetch(
        `${API_URL}?action=get_siswa_nilai&id=${encodeURIComponent(
          guruId
        )}&id_guru=${encodeURIComponent(guruId)}&id_kelas=${encodeURIComponent(
          kelasId
        )}&id_kategori=${encodeURIComponent(kat.id_kategori)}`,
        {
          headers: {
            Accept: 'application/json',
            Authorization: `Bearer ${user?.token || ''}`,
          },
        }
      );
      const json = await res.json();
      if (json.success) {
        setSiswaList(json.data || []);
      } else {
        showFeedback('error', json.message || 'Gagal memuat daftar siswa.');
      }
    } catch (e) {
      showFeedback('error', 'Tidak dapat terhubung ke server.');
    } finally {
      setLoading(false);
    }
  };

  const handleChangeNilai = (idSiswa, text) => {
    const cleaned = text.replace(/[^0-9.]/g, '');
    if (cleaned !== '' && parseFloat(cleaned) > 100) return;

    setSiswaList((prev) =>
      prev.map((s) => (s.id_siswa === idSiswa ? { ...s, nilai: cleaned } : s))
    );
  };

  const handleSaveAllNilai = async () => {
    const guruId = await getGuruId();
    setSavingNilai(true);
    try {
      const res = await fetch(`${API_URL}?id=${encodeURIComponent(guruId)}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          Authorization: `Bearer ${user?.token || ''}`,
        },
        body: JSON.stringify({
          action: 'save_nilai',
          id: guruId,
          id_guru: guruId,
          id_kategori: selectedKategori.id_kategori,
          items: siswaList.map((s) => ({
            id_siswa: s.id_siswa,
            nilai: s.nilai,
            keterangan: s.keterangan || '',
          })),
        }),
      });
      const json = await res.json();
      if (json.success) {
        showFeedback('success', json.message || 'Nilai berhasil disimpan.');
      } else {
        showFeedback('error', json.message || 'Gagal menyimpan nilai.');
      }
    } catch (e) {
      showFeedback('error', 'Tidak dapat terhubung ke server.');
    } finally {
      setSavingNilai(false);
    }
  };

  // ── 5. Load Rekap Nilai & Nilai Akhir Otomatis (Leger Kelas) ──
  const fetchRekap = async () => {
    const guruId = await getGuruId();
    const kelasId = selectedKelas?.id_kelas || selectedKelas?.id_mkelas || '';
    const mapelId = selectedMapel?.id_mapel ?? 0;

    setStep('rekap');
    setLoading(true);
    try {
      const res = await fetch(
        `${API_URL}?action=get_rekap&id=${encodeURIComponent(
          guruId
        )}&id_guru=${encodeURIComponent(guruId)}&id_kelas=${encodeURIComponent(
          kelasId
        )}&id_mapel=${encodeURIComponent(mapelId)}`,
        {
          headers: {
            Accept: 'application/json',
            Authorization: `Bearer ${user?.token || ''}`,
          },
        }
      );
      const json = await res.json();
      if (json.success && json.data) {
        setRekapData(json.data);
      } else {
        showFeedback('error', json.message || 'Gagal memuat rekap leger.');
      }
    } catch (e) {
      showFeedback('error', 'Tidak dapat terhubung ke server.');
    } finally {
      setLoading(false);
    }
  };

  // Buka Modal Atur Bobot (%)
  const openBobotModal = () => {
    setBobotDrafts(
      (rekapData.kategori || []).map((k) => ({
        id_kategori: k.id_kategori,
        nama_kategori: k.nama_kategori,
        bobot: k.bobot > 0 ? String(k.bobot) : '',
      }))
    );
    setBobotModal(true);
  };

  const handleSaveBobot = async () => {
    const guruId = await getGuruId();
    setSavingBobot(true);
    try {
      const res = await fetch(`${API_URL}?id=${encodeURIComponent(guruId)}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          Authorization: `Bearer ${user?.token || ''}`,
        },
        body: JSON.stringify({
          action: 'save_bobot',
          id: guruId,
          id_guru: guruId,
          items: bobotDrafts.map((b) => ({
            id_kategori: b.id_kategori,
            bobot: parseFloat(b.bobot) || 0,
          })),
        }),
      });
      const json = await res.json();
      if (json.success) {
        setBobotModal(false);
        showFeedback('success', 'Bobot nilai diperbarui.');
        fetchRekap();
      } else {
        showFeedback('error', json.message || 'Gagal menyimpan bobot.');
      }
    } catch (e) {
      showFeedback('error', 'Tidak dapat terhubung ke server.');
    } finally {
      setSavingBobot(false);
    }
  };

  // Export Excel (.xls) atau PDF (Cetak / Save PDF)
  const handleExport = async (format) => {
    const guruId = await getGuruId();
    const kelasId = selectedKelas?.id_kelas || selectedKelas?.id_mkelas || '';
    const mapelId = selectedMapel?.id_mapel ?? 0;

    const url = `${EXPORT_URL}?format=${format}&id=${encodeURIComponent(
      guruId
    )}&id_guru=${encodeURIComponent(guruId)}&id_kelas=${encodeURIComponent(
      kelasId
    )}&id_mapel=${encodeURIComponent(mapelId)}&token=${encodeURIComponent(
      user?.token || ''
    )}`;

    if (Platform.OS === 'web') {
      window.open(url, '_blank');
    } else {
      Linking.openURL(url).catch(() =>
        showFeedback('error', 'Gagal membuka tautan unduhan.')
      );
    }
  };

  // Tombol Back bertingkat
  const handleBack = () => {
    setFeedback(null);
    if (step === 'input_nilai' || step === 'rekap') {
      setStep('kategori');
      fetchKategori(selectedKelas, selectedMapel);
    } else if (step === 'kategori') {
      setStep('mapel');
      setSelectedMapel(null);
      fetchMapel(selectedKelas);
    } else if (step === 'mapel') {
      setStep('kelas');
      setSelectedKelas(null);
      setSelectedMapel(null);
    } else if (typeof onClose === 'function') {
      onClose();
    }
  };

  const headerTitle =
    step === 'kelas'
      ? 'Buku Nilai - Pilih Kelas'
      : step === 'mapel'
      ? `Kelas ${selectedKelas?.nama_kelas || ''}`
      : step === 'kategori'
      ? selectedMapel?.nama_mapel || 'Kategori Nilai'
      : step === 'rekap'
      ? `Leger Nilai • ${selectedKelas?.nama_kelas || ''}`
      : selectedKategori?.nama_kategori || 'Input Nilai';

  const headerSubtitle =
    step === 'kelas'
      ? 'Kelas yang Anda ajar & perwalian'
      : step === 'mapel'
      ? 'Pilih mata pelajaran yang Anda ajarkan'
      : step === 'kategori'
      ? `Kelas ${selectedKelas?.nama_kelas || ''} • Tambah / pilih kategori`
      : step === 'rekap'
      ? `${selectedMapel?.nama_mapel || ''} • ${
          rekapData.mode_hitung === 'bobot'
            ? `Bobot (${rekapData.total_bobot}%)`
            : 'Rata-Rata Otomatis'
        }`
      : `Kelas ${selectedKelas?.nama_kelas || ''} • ${
          selectedMapel?.nama_mapel || ''
        }`;

  const totalDraftBobot = bobotDrafts.reduce(
    (acc, cur) => acc + (parseFloat(cur.bobot) || 0),
    0
  );

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      {/* ── Header ── */}
      <LinearGradient
        colors={[SKY.mid, SKY.deep]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.header}
      >
        <View style={styles.headerRow}>
          <TouchableOpacity style={styles.backBtn} onPress={handleBack}>
            <Ionicons name="arrow-back" size={22} color="#fff" />
          </TouchableOpacity>
          <View style={{ flex: 1 }}>
            <Text style={styles.headerTitle} numberOfLines={1}>
              {headerTitle}
            </Text>
            <Text style={styles.headerSub} numberOfLines={1}>
              {headerSubtitle}
            </Text>
          </View>
        </View>
      </LinearGradient>

      {/* ── Feedback Banner ── */}
      {feedback && (
        <View
          style={[
            styles.feedbackBox,
            feedback.type === 'success'
              ? styles.feedbackSuccess
              : styles.feedbackError,
          ]}
        >
          <Ionicons
            name={
              feedback.type === 'success' ? 'checkmark-circle' : 'alert-circle'
            }
            size={18}
            color={feedback.type === 'success' ? '#15803D' : '#B91C1C'}
          />
          <Text
            style={[
              styles.feedbackText,
              { color: feedback.type === 'success' ? '#15803D' : '#B91C1C' },
            ]}
          >
            {feedback.message}
          </Text>
        </View>
      )}

      {loading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color={SKY.mid} />
          <Text style={styles.loadingText}>Memuat data...</Text>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* ═══════════════════════════════════════════════════════ */}
          {/* TAHAP 1: PILIH KELAS (MENGAJAR & WALI KELAS)            */}
          {/* ═══════════════════════════════════════════════════════ */}
          {step === 'kelas' && (
            <View>
              {kelasList.length === 0 ? (
                <View style={styles.emptyCard}>
                  <Ionicons name="school-outline" size={48} color="#B0BEC5" />
                  <Text style={styles.emptyTitle}>Belum Ada Kelas</Text>
                  <Text style={styles.emptyDesc}>
                    Anda belum terdaftar sebagai pengajar maupun wali kelas.
                  </Text>
                </View>
              ) : (
                kelasList.map((k) => (
                  <TouchableOpacity
                    key={k.id_kelas}
                    style={styles.kelasCard}
                    activeOpacity={0.75}
                    onPress={() => handleSelectKelas(k)}
                  >
                    <View style={styles.kelasIcon}>
                      <Ionicons name="school" size={22} color={SKY.mid} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.kelasName}>{k.nama_kelas}</Text>
                      <View style={styles.badgeRow}>
                        {k.is_wali && (
                          <View style={[styles.badge, styles.badgeWali]}>
                            <Text style={styles.badgeWaliText}>Wali Kelas</Text>
                          </View>
                        )}
                        {k.is_mengajar && (
                          <View style={[styles.badge, styles.badgeAjar]}>
                            <Text style={styles.badgeAjarText}>Mengajar</Text>
                          </View>
                        )}
                      </View>
                      {k.mapel?.length > 0 && (
                        <Text style={styles.mapelText} numberOfLines={1}>
                          Mapel: {k.mapel.map((m) => m.nama_mapel).join(', ')}
                        </Text>
                      )}
                    </View>
                    <Ionicons
                      name="chevron-forward"
                      size={20}
                      color="#94A3B8"
                    />
                  </TouchableOpacity>
                ))
              )}
            </View>
          )}

          {/* ═══════════════════════════════════════════════════════ */}
          {/* TAHAP 2: PILIH MATA PELAJARAN YANG DIAJARKAN            */}
          {/* ═══════════════════════════════════════════════════════ */}
          {step === 'mapel' && (
            <View>
              <Text style={styles.sectionLabel}>
                Mata Pelajaran Anda di Kelas {selectedKelas?.nama_kelas || ''} (
                {mapelList.length})
              </Text>

              {mapelList.length === 0 ? (
                <View style={styles.emptyCard}>
                  <Ionicons name="book-outline" size={46} color="#B0BEC5" />
                  <Text style={styles.emptyTitle}>
                    Belum Ada Mata Pelajaran
                  </Text>
                  <Text style={styles.emptyDesc}>
                    Tidak ditemukan jadwal mata pelajaran Anda pada kelas ini.
                  </Text>
                </View>
              ) : (
                mapelList.map((m) => (
                  <TouchableOpacity
                    key={m.id_mapel}
                    style={styles.kelasCard}
                    activeOpacity={0.75}
                    onPress={() => handleSelectMapel(m)}
                  >
                    <View style={styles.mapelIcon}>
                      <Ionicons name="book" size={22} color="#0284C7" />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.kelasName}>{m.nama_mapel}</Text>
                      {m.kode_mapel ? (
                        <Text style={styles.mapelSub}>
                          Kode: {m.kode_mapel}
                        </Text>
                      ) : (
                        <Text style={styles.mapelSub}>
                          Klik untuk kelola kategori penilaian
                        </Text>
                      )}
                    </View>
                    <Ionicons
                      name="chevron-forward"
                      size={20}
                      color="#94A3B8"
                    />
                  </TouchableOpacity>
                ))
              )}
            </View>
          )}

          {/* ═══════════════════════════════════════════════════════ */}
          {/* TAHAP 3: FORM TAMBAH KATEGORI & TOMBOL REKAP LEGER      */}
          {/* ═══════════════════════════════════════════════════════ */}
          {step === 'kategori' && (
            <View>
              {/* Banner Pintasan Rekap Leger & Export */}
              {kategoriList.length > 0 && (
                <TouchableOpacity
                  style={styles.rekapBanner}
                  activeOpacity={0.85}
                  onPress={fetchRekap}
                >
                  <View style={styles.rekapBannerIcon}>
                    <Ionicons name="grid" size={22} color="#fff" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.rekapBannerTitle}>
                      Rekap Nilai & Nilai Akhir (Leger Kelas)
                    </Text>
                    <Text style={styles.rekapBannerSub}>
                      Lihat tabel nilai akhir otomatis, atur bobot & export
                      Excel/PDF
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={20} color="#fff" />
                </TouchableOpacity>
              )}

              {/* Form Tambah Kategori */}
              <View style={styles.card}>
                <Text style={styles.cardTitle}>Tambah Kategori Nilai</Text>
                <View style={styles.addRow}>
                  <TextInput
                    style={styles.textInput}
                    placeholder="Contoh: Nilai Harian 1, Praktek..."
                    placeholderTextColor="#94A3B8"
                    value={namaKategori}
                    onChangeText={setNamaKategori}
                  />
                  <TouchableOpacity
                    style={styles.addBtn}
                    activeOpacity={0.85}
                    onPress={handleAddKategori}
                    disabled={addingKategori}
                  >
                    {addingKategori ? (
                      <ActivityIndicator color="#fff" size="small" />
                    ) : (
                      <>
                        <Ionicons name="add" size={20} color="#fff" />
                        <Text style={styles.addBtnText}>Tambah</Text>
                      </>
                    )}
                  </TouchableOpacity>
                </View>

                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  style={{ marginTop: 10 }}
                >
                  {QUICK_KATEGORI.map((q) => (
                    <TouchableOpacity
                      key={q}
                      style={styles.chip}
                      onPress={() => setNamaKategori(q)}
                    >
                      <Text style={styles.chipText}>+ {q}</Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              </View>

              <Text style={styles.sectionLabel}>
                Daftar Kategori Penilaian ({kategoriList.length})
              </Text>

              {kategoriList.length === 0 ? (
                <View style={styles.emptyCard}>
                  <Ionicons
                    name="document-text-outline"
                    size={44}
                    color="#B0BEC5"
                  />
                  <Text style={styles.emptyTitle}>Belum Ada Kategori</Text>
                  <Text style={styles.emptyDesc}>
                    Tambahkan kategori nilai di atas, lalu klik kategori untuk
                    mengisi nilai siswa.
                  </Text>
                </View>
              ) : (
                kategoriList.map((kat) => (
                  <TouchableOpacity
                    key={kat.id_kategori}
                    style={styles.katCard}
                    activeOpacity={0.75}
                    onPress={() => handleSelectKategori(kat)}
                  >
                    <View style={styles.katIcon}>
                      <Ionicons
                        name="create-outline"
                        size={20}
                        color={SKY.navy}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.katName}>{kat.nama_kategori}</Text>
                      <Text style={styles.katMeta}>
                        {kat.jumlah_dinilai} siswa dinilai
                        {kat.rata_rata !== null
                          ? ` • Rata-rata: ${kat.rata_rata}`
                          : ''}
                      </Text>
                    </View>
                    <TouchableOpacity
                      style={styles.delKatBtn}
                      onPress={() => handleDeleteKategori(kat)}
                    >
                      <Ionicons
                        name="trash-outline"
                        size={18}
                        color="#EF4444"
                      />
                    </TouchableOpacity>
                    <Ionicons
                      name="chevron-forward"
                      size={20}
                      color="#94A3B8"
                    />
                  </TouchableOpacity>
                ))
              )}
            </View>
          )}

          {/* ═══════════════════════════════════════════════════════ */}
          {/* TAHAP 4: DAFTAR SISWA & FORM INPUT NILAI                */}
          {/* ═══════════════════════════════════════════════════════ */}
          {step === 'input_nilai' && (
            <View>
              <View style={styles.card}>
                <View style={styles.siswaHeaderRow}>
                  <Text style={styles.cardTitle}>
                    Daftar Siswa ({siswaList.length})
                  </Text>
                  <Text style={styles.hintText}>Isi angka 0 - 100</Text>
                </View>

                {siswaList.length === 0 ? (
                  <Text style={styles.emptyDesc}>
                    Belum ada data siswa di kelas ini.
                  </Text>
                ) : (
                  siswaList.map((siswa, idx) => (
                    <View key={siswa.id_siswa} style={styles.siswaRow}>
                      <View style={styles.noCircle}>
                        <Text style={styles.noText}>{idx + 1}</Text>
                      </View>
                      <View style={{ flex: 1, paddingRight: 10 }}>
                        <Text style={styles.siswaName}>{siswa.nama_siswa}</Text>
                        {siswa.nis ? (
                          <Text style={styles.siswaNis}>NIS: {siswa.nis}</Text>
                        ) : null}
                      </View>
                      <TextInput
                        style={styles.nilaiInput}
                        placeholder="0"
                        placeholderTextColor="#CBD5E1"
                        keyboardType="numeric"
                        maxLength={5}
                        value={siswa.nilai}
                        onChangeText={(val) =>
                          handleChangeNilai(siswa.id_siswa, val)
                        }
                      />
                    </View>
                  ))
                )}
              </View>

              {siswaList.length > 0 && (
                <TouchableOpacity
                  style={styles.saveAllWrap}
                  activeOpacity={0.85}
                  onPress={handleSaveAllNilai}
                  disabled={savingNilai}
                >
                  <LinearGradient
                    colors={[SKY.mid, SKY.deep]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={styles.saveAllBtn}
                  >
                    {savingNilai ? (
                      <ActivityIndicator color="#fff" />
                    ) : (
                      <>
                        <Ionicons
                          name="checkmark-done"
                          size={20}
                          color="#fff"
                        />
                        <Text style={styles.saveAllText}>
                          Simpan Semua Nilai
                        </Text>
                      </>
                    )}
                  </LinearGradient>
                </TouchableOpacity>
              )}
            </View>
          )}

          {/* ═══════════════════════════════════════════════════════ */}
          {/* TAHAP 5: REKAP LEGER KELAS, BOBOT (%) & EXPORT EXCEL/PDF */}
          {/* ═══════════════════════════════════════════════════════ */}
          {step === 'rekap' && (
            <View>
              {/* Toolbar Aksi: Atur Bobot, Export Excel, Export PDF */}
              <View style={styles.actionToolbar}>
                <TouchableOpacity
                  style={[styles.toolBtn, { backgroundColor: '#EFF6FF' }]}
                  onPress={openBobotModal}
                >
                  <Ionicons
                    name="options-outline"
                    size={16}
                    color={SKY.navy}
                  />
                  <Text style={[styles.toolBtnText, { color: SKY.navy }]}>
                    Bobot (%)
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.toolBtn, { backgroundColor: '#DCFCE7' }]}
                  onPress={() => handleExport('excel')}
                >
                  <Ionicons
                    name="document-text-outline"
                    size={16}
                    color="#15803D"
                  />
                  <Text style={[styles.toolBtnText, { color: '#15803D' }]}>
                    Excel
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.toolBtn, { backgroundColor: '#FEE2E2' }]}
                  onPress={() => handleExport('pdf')}
                >
                  <Ionicons name="print-outline" size={16} color="#B91C1C" />
                  <Text style={[styles.toolBtnText, { color: '#B91C1C' }]}>
                    PDF / Cetak
                  </Text>
                </TouchableOpacity>
              </View>

              {/* Tabel Leger Kelas (Scroll Horizontal) */}
              <View style={styles.legerCard}>
                <ScrollView horizontal showsHorizontalScrollIndicator={true}>
                  <View>
                    {/* Header Tabel */}
                    <View style={styles.legerHeaderRow}>
                      <Text style={[styles.thCell, { width: 36 }]}>No</Text>
                      <Text
                        style={[
                          styles.thCell,
                          { width: 150, textAlign: 'left' },
                        ]}
                      >
                        Nama Siswa
                      </Text>
                      {(rekapData.kategori || []).map((k) => (
                        <View
                          key={k.id_kategori}
                          style={[styles.thBox, { width: 84 }]}
                        >
                          <Text style={styles.thText} numberOfLines={2}>
                            {k.nama_kategori}
                          </Text>
                          {rekapData.mode_hitung === 'bobot' && (
                            <Text style={styles.thBobot}>{k.bobot}%</Text>
                          )}
                        </View>
                      ))}
                      <Text
                        style={[
                          styles.thCell,
                          { width: 76, backgroundColor: '#DBEAFE' },
                        ]}
                      >
                        Akhir
                      </Text>
                      <Text
                        style={[
                          styles.thCell,
                          { width: 58, backgroundColor: '#DBEAFE' },
                        ]}
                      >
                        Grade
                      </Text>
                    </View>

                    {/* Baris Siswa */}
                    {(rekapData.siswa || []).map((s, idx) => {
                      const isRemedial =
                        s.nilai_akhir !== null && s.nilai_akhir < 75;
                      return (
                        <View
                          key={s.id_siswa}
                          style={[
                            styles.legerDataRow,
                            idx % 2 === 1 && { backgroundColor: '#F8FAFC' },
                          ]}
                        >
                          <Text style={[styles.tdCell, { width: 36 }]}>
                            {idx + 1}
                          </Text>
                          <Text
                            style={[
                              styles.tdCell,
                              {
                                width: 150,
                                textAlign: 'left',
                                fontWeight: '600',
                              },
                            ]}
                            numberOfLines={1}
                          >
                            {s.nama_siswa}
                          </Text>
                          {(rekapData.kategori || []).map((k) => {
                            const val =
                              s.nilai_map?.[String(k.id_kategori)] ?? '-';
                            return (
                              <Text
                                key={k.id_kategori}
                                style={[styles.tdCell, { width: 84 }]}
                              >
                                {val}
                              </Text>
                            );
                          })}
                          <Text
                            style={[
                              styles.tdCell,
                              {
                                width: 76,
                                fontWeight: '800',
                                color: isRemedial ? '#DC2626' : SKY.navy,
                              },
                            ]}
                          >
                            {s.nilai_akhir !== null ? s.nilai_akhir : '-'}
                          </Text>
                          <Text
                            style={[
                              styles.tdCell,
                              {
                                width: 58,
                                fontWeight: '800',
                                color: isRemedial ? '#DC2626' : '#15803D',
                              },
                            ]}
                          >
                            {s.predikat}
                          </Text>
                        </View>
                      );
                    })}
                  </View>
                </ScrollView>
              </View>
            </View>
          )}
        </ScrollView>
      )}

      {/* ── Modal Atur Bobot Persentase Kategori ── */}
      <Modal
        visible={bobotModal}
        transparent
        animationType="fade"
        onRequestClose={() => setBobotModal(false)}
      >
        <Pressable
          style={styles.modalOverlay}
          onPress={() => setBobotModal(false)}
        >
          <Pressable style={styles.modalCard} onPress={() => {}}>
            <Text style={styles.modalTitle}>Atur Bobot Nilai (%)</Text>
            <Text style={styles.modalSub}>
              Kosongkan semua (0%) jika ingin menggunakan rata-rata biasa.
            </Text>

            <ScrollView style={{ maxHeight: 280 }}>
              {bobotDrafts.map((item, idx) => (
                <View key={item.id_kategori} style={styles.bobotRow}>
                  <Text style={styles.bobotName} numberOfLines={1}>
                    {item.nama_kategori}
                  </Text>
                  <View style={styles.bobotInputWrap}>
                    <TextInput
                      style={styles.bobotInput}
                      keyboardType="numeric"
                      placeholder="0"
                      maxLength={5}
                      value={item.bobot}
                      onChangeText={(txt) => {
                        const clean = txt.replace(/[^0-9.]/g, '');
                        setBobotDrafts((prev) =>
                          prev.map((d, i) =>
                            i === idx ? { ...d, bobot: clean } : d
                          )
                        );
                      }}
                    />
                    <Text style={styles.bobotPct}>%</Text>
                  </View>
                </View>
              ))}
            </ScrollView>

            <View style={styles.bobotTotalBar}>
              <Text style={styles.bobotTotalLabel}>Total Bobot:</Text>
              <Text
                style={[
                  styles.bobotTotalVal,
                  {
                    color:
                      totalDraftBobot === 100 || totalDraftBobot === 0
                        ? '#15803D'
                        : '#D97706',
                  },
                ]}
              >
                {totalDraftBobot}%
              </Text>
            </View>

            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.modalCancel}
                onPress={() => setBobotModal(false)}
              >
                <Text style={styles.modalCancelText}>Batal</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.modalSave}
                onPress={handleSaveBobot}
                disabled={savingBobot}
              >
                {savingBobot ? (
                  <ActivityIndicator color="#fff" size="small" />
                ) : (
                  <Text style={styles.modalSaveText}>Simpan Bobot</Text>
                )}
              </TouchableOpacity>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#F5FBFF' },
  scrollContent: { padding: 16, paddingBottom: 100 },
  header: {
    paddingTop: TOP_PADDING,
    paddingBottom: 20,
    paddingHorizontal: 16,
    borderBottomLeftRadius: 26,
    borderBottomRightRadius: 26,
  },
  headerRow: { flexDirection: 'row', alignItems: 'center' },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255,255,255,0.2)',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  headerTitle: { color: '#fff', fontSize: 18, fontWeight: '800' },
  headerSub: { color: 'rgba(255,255,255,0.9)', fontSize: 12, marginTop: 2 },
  feedbackBox: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 16,
    marginTop: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderLeftWidth: 3,
  },
  feedbackSuccess: { backgroundColor: '#DCFCE7', borderLeftColor: '#22C55E' },
  feedbackError: { backgroundColor: '#FEE2E2', borderLeftColor: '#EF4444' },
  feedbackText: { flex: 1, marginLeft: 8, fontSize: 13, fontWeight: '600' },
  centerBox: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  loadingText: { marginTop: 10, color: '#64748B', fontSize: 13 },
  card: {
    backgroundColor: '#fff',
    borderRadius: 18,
    padding: 16,
    marginBottom: 14,
    shadowColor: SKY.mid,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 2,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: SKY.navy,
    marginBottom: 10,
  },
  kelasCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 18,
    padding: 16,
    marginBottom: 12,
    elevation: 2,
  },
  kelasIcon: {
    width: 46,
    height: 46,
    borderRadius: 14,
    backgroundColor: '#EAF7FF',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 14,
  },
  mapelIcon: {
    width: 46,
    height: 46,
    borderRadius: 14,
    backgroundColor: '#E0F2FE',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 14,
  },
  kelasName: { fontSize: 16, fontWeight: '800', color: SKY.navy },
  mapelSub: { fontSize: 12, color: '#64748B', marginTop: 3 },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 4, gap: 6 },
  badge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6 },
  badgeWali: { backgroundColor: '#FEF3C7' },
  badgeWaliText: { fontSize: 11, fontWeight: '700', color: '#B45309' },
  badgeAjar: { backgroundColor: '#E0F2FE' },
  badgeAjarText: { fontSize: 11, fontWeight: '700', color: '#0369A1' },
  mapelText: { fontSize: 12, color: '#64748B', marginTop: 4 },

  /* Banner Rekap Leger */
  rekapBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: SKY.navy,
    borderRadius: 16,
    padding: 14,
    marginBottom: 14,
  },
  rekapBannerIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.18)',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  rekapBannerTitle: { color: '#fff', fontSize: 14, fontWeight: '800' },
  rekapBannerSub: {
    color: 'rgba(255,255,255,0.85)',
    fontSize: 11,
    marginTop: 2,
  },

  addRow: { flexDirection: 'row', alignItems: 'center' },
  textInput: {
    flex: 1,
    height: 46,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingHorizontal: 12,
    fontSize: 14,
    color: SKY.navy,
    marginRight: 8,
  },
  addBtn: {
    height: 46,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: SKY.mid,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  addBtnText: { color: '#fff', fontWeight: '700', fontSize: 13, marginLeft: 4 },
  chip: {
    backgroundColor: '#EAF7FF',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 20,
    marginRight: 8,
  },
  chipText: { fontSize: 12, fontWeight: '600', color: SKY.navy },
  sectionLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: '#64748B',
    marginBottom: 10,
    marginLeft: 4,
  },
  katCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 14,
    marginBottom: 10,
    elevation: 2,
  },
  katIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#EAF7FF',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  katName: { fontSize: 15, fontWeight: '700', color: SKY.navy },
  katMeta: { fontSize: 12, color: '#64748B', marginTop: 2 },
  delKatBtn: { padding: 8, marginRight: 4 },
  siswaHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  hintText: { fontSize: 12, color: '#64748B', fontWeight: '600' },
  siswaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  noCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#EAF7FF',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
  },
  noText: { fontSize: 12, fontWeight: '700', color: SKY.navy },
  siswaName: { fontSize: 14, fontWeight: '600', color: SKY.navy },
  siswaNis: { fontSize: 11, color: '#94A3B8', marginTop: 1 },
  nilaiInput: {
    width: 72,
    height: 42,
    backgroundColor: '#F8FAFC',
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    textAlign: 'center',
    fontSize: 15,
    fontWeight: '800',
    color: SKY.navy,
  },
  saveAllWrap: { borderRadius: 14, overflow: 'hidden', marginTop: 4 },
  saveAllBtn: {
    height: 50,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
  },
  saveAllText: { color: '#fff', fontSize: 15, fontWeight: '800', marginLeft: 8 },

  /* Leger & Toolbar */
  actionToolbar: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  toolBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderRadius: 12,
    gap: 5,
  },
  toolBtnText: { fontSize: 12, fontWeight: '700' },
  legerCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    overflow: 'hidden',
    elevation: 2,
  },
  legerHeaderRow: {
    flexDirection: 'row',
    backgroundColor: '#E0F2FE',
    borderBottomWidth: 1,
    borderBottomColor: '#BAE6FD',
    alignItems: 'center',
  },
  thCell: {
    paddingVertical: 10,
    paddingHorizontal: 8,
    fontSize: 12,
    fontWeight: '800',
    color: SKY.navy,
    textAlign: 'center',
  },
  thBox: {
    paddingVertical: 8,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  thText: {
    fontSize: 11,
    fontWeight: '800',
    color: SKY.navy,
    textAlign: 'center',
  },
  thBobot: { fontSize: 10, fontWeight: '700', color: '#0369A1', marginTop: 1 },
  legerDataRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    alignItems: 'center',
  },
  tdCell: {
    paddingVertical: 10,
    paddingHorizontal: 8,
    fontSize: 12,
    color: '#334155',
    textAlign: 'center',
  },

  /* Modal Bobot */
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    paddingHorizontal: 22,
  },
  modalCard: { backgroundColor: '#fff', borderRadius: 20, padding: 18 },
  modalTitle: { fontSize: 17, fontWeight: '800', color: SKY.navy },
  modalSub: { fontSize: 12, color: '#64748B', marginTop: 4, marginBottom: 12 },
  bobotRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  bobotName: { flex: 1, fontSize: 13, fontWeight: '600', color: SKY.navy },
  bobotInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 8,
    height: 38,
  },
  bobotInput: {
    width: 48,
    textAlign: 'center',
    fontSize: 14,
    fontWeight: '700',
    color: SKY.navy,
  },
  bobotPct: { fontSize: 13, fontWeight: '700', color: '#64748B' },
  bobotTotalBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  bobotTotalLabel: { fontSize: 13, fontWeight: '700', color: SKY.navy },
  bobotTotalVal: { fontSize: 14, fontWeight: '800' },
  modalActions: { flexDirection: 'row', marginTop: 16, gap: 10 },
  modalCancel: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalCancelText: { fontSize: 13, fontWeight: '700', color: '#64748B' },
  modalSave: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    backgroundColor: SKY.mid,
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalSaveText: { fontSize: 13, fontWeight: '700', color: '#fff' },

  emptyCard: {
    backgroundColor: '#fff',
    borderRadius: 18,
    padding: 28,
    alignItems: 'center',
  },
  emptyTitle: { fontSize: 15, fontWeight: '700', color: SKY.navy, marginTop: 10 },
  emptyDesc: {
    fontSize: 13,
    color: '#64748B',
    textAlign: 'center',
    marginTop: 4,
    lineHeight: 18,
  },
});