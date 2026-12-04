// src/screens/KepsekKehadiranSiswaScreen.tsx
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useAuth } from '../context/AuthContext';

const SKY = {
  light: '#87CEEB',
  mid: '#4FACFE',
  deep: '#00C6FB',
  navy: '#0F4C81',
};
const TOP_PADDING =
  Platform.OS === 'android' ? (StatusBar.currentHeight || 24) + 14 : 56;
const API_BASE = 'https://taper-presensi.my.id/api';

const STATUS_META: Record<
  string,
  { label: string; bg: string; color: string }
> = {
  A: { label: 'Alpa', bg: '#FEE2E2', color: '#DC2626' },
  I: { label: 'Izin', bg: '#DBEAFE', color: '#1D4ED8' },
  S: { label: 'Sakit', bg: '#FEF3C7', color: '#B45309' },
  T: { label: 'Terlambat', bg: '#FFEDD5', color: '#C2410C' },
};

export default function KepsekKehadiranSiswaScreen() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<any>(null);
  const [searchKelas, setSearchKelas] = useState('');

  // State Modal Detail Siswa A / I / S per Kelas
  const [selectedKelas, setSelectedKelas] = useState<any>(null);
  const [filterStatus, setFilterStatus] = useState<'ALL' | 'A' | 'I' | 'S'>(
    'ALL'
  );

  // State Modal Form Catatan Khusus Kepsek
  const [noteModalVisible, setNoteModalVisible] = useState(false);
  const [selectedSiswa, setSelectedSiswa] = useState<any>(null);
  const [catatanText, setCatatanText] = useState('');
  const [kategoriCatatan, setKategoriCatatan] = useState<
    'PEMBINAAN' | 'PERINGATAN'
  >('PERINGATAN');
  const [savingNote, setSavingNote] = useState(false);

  // Buka modal catatan untuk siswa yang diklik
  const handleOpenCatatan = (siswa: any) => {
    setSelectedSiswa(siswa);
    setCatatanText(siswa.catatan_kepsek || '');
    setKategoriCatatan(
      siswa.kategori_catatan === 'PEMBINAAN' ? 'PEMBINAAN' : 'PERINGATAN'
    );
    setNoteModalVisible(true);
  };

  // Simpan catatan ke tabel catatan_disiplin melalui API
  const handleSaveCatatan = async () => {
    if (!selectedSiswa) return;
    setSavingNote(true);
    try {
      const res = await fetch(`${API_BASE}/kepsek_catatan_siswa.php`, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          Authorization: `Bearer ${user?.token || ''}`,
        },
        body: JSON.stringify({
          id_siswa: selectedSiswa.id_siswa,
          id_kelas: selectedKelas?.id_kelas || 0,
          tanggal: data?.tanggal || undefined,
          kategori: kategoriCatatan,
          judul: `Catatan Ketidakhadiran (${
            STATUS_META[selectedSiswa.status]?.label || selectedSiswa.status
          })`,
          catatan_kepsek: catatanText.trim(),
        }),
      });

      const json = await res.json();
      if (json.success) {
        const cleanNote = catatanText.trim();
        const updateList = (list: any[]) =>
          (list || []).map((s: any) =>
            s.id_siswa === selectedSiswa.id_siswa
              ? {
                  ...s,
                  catatan_kepsek: cleanNote,
                  kategori_catatan: kategoriCatatan,
                }
              : s
          );

        setSelectedKelas((prev: any) =>
          prev
            ? { ...prev, siswa_tidak_hadir: updateList(prev.siswa_tidak_hadir) }
            : prev
        );
        setData((prevData: any) =>
          prevData
            ? {
                ...prevData,
                rekap_siswa_per_kelas: (
                  prevData.rekap_siswa_per_kelas || []
                ).map((k: any) =>
                  k.id_kelas === selectedKelas?.id_kelas
                    ? {
                        ...k,
                        siswa_tidak_hadir: updateList(k.siswa_tidak_hadir),
                      }
                    : k
                ),
              }
            : prevData
        );

        setNoteModalVisible(false);
        Alert.alert(
          'Berhasil',
          cleanNote
            ? 'Catatan berhasil disimpan ke Catatan Disiplin siswa.'
            : 'Catatan kepala sekolah berhasil dihapus.'
        );
      } else {
        Alert.alert('Gagal', json.message || 'Tidak dapat menyimpan catatan.');
      }
    } catch (_) {
      Alert.alert('Error', 'Terjadi kesalahan koneksi ke server.');
    } finally {
      setSavingNote(false);
    }
  };

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/kepsek_dashboard.php`, {
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${user?.token || ''}`,
        },
      });
      const json = await res.json();
      if (json.success && json.data) setData(json.data);
    } catch (_) {
    } finally {
      setLoading(false);
    }
  }, [user?.token]);

  useFocusEffect(
    useCallback(() => {
      fetchData();
    }, [fetchData])
  );

  const rekapSiswa = data?.rekap_siswa || {};
  const listKelas = useMemo(() => {
    const raw = Array.isArray(data?.rekap_siswa_per_kelas)
      ? data.rekap_siswa_per_kelas
      : [];
    const q = searchKelas.trim().toLowerCase();
    if (!q) return raw;
    return raw.filter((k: any) =>
      (k.nama_kelas || '').toLowerCase().includes(q)
    );
  }, [data?.rekap_siswa_per_kelas, searchKelas]);

  // Filter daftar siswa tidak hadir di kelas yang dipilih
  const detailSiswaList = useMemo(() => {
    const raw = Array.isArray(selectedKelas?.siswa_tidak_hadir)
      ? selectedKelas.siswa_tidak_hadir
      : [];
    if (filterStatus === 'ALL') {
      return raw.filter((s: any) => ['A', 'I', 'S'].includes(s.status));
    }
    return raw.filter((s: any) => s.status === filterStatus);
  }, [selectedKelas, filterStatus]);

  return (
    <View style={styles.root}>
      <StatusBar
        translucent
        backgroundColor="transparent"
        barStyle="light-content"
      />
      <LinearGradient
        colors={[SKY.mid, SKY.deep, SKY.light]}
        style={styles.header}
      >
        <Text style={styles.headerTitle}>Kehadiran Siswa</Text>
        <Text style={styles.headerSub}>
          Total {rekapSiswa.total_siswa ?? 0} Siswa • Hadir{' '}
          {rekapSiswa.persen_hadir ?? 0}%
        </Text>
      </LinearGradient>

      <View style={styles.body}>
        <View style={styles.searchBox}>
          <Ionicons name="search" size={16} color="#64748B" />
          <TextInput
            style={styles.searchInput}
            placeholder="Cari nama kelas..."
            placeholderTextColor="#94A3B8"
            value={searchKelas}
            onChangeText={setSearchKelas}
          />
        </View>

        {loading && !data ? (
          <ActivityIndicator color={SKY.mid} style={{ marginTop: 30 }} />
        ) : (
          <FlatList
            data={listKelas}
            keyExtractor={(item, idx) => String(item.id_kelas || idx)}
            contentContainerStyle={{ paddingBottom: 100 }}
            showsVerticalScrollIndicator={false}
            ListEmptyComponent={
              <Text style={styles.emptyText}>
                Data kehadiran per kelas belum tersedia.
              </Text>
            }
            renderItem={({ item: k }) => {
              const jmlAbsen =
                Number(k.A ?? 0) + Number(k.I ?? 0) + Number(k.S ?? 0);

              return (
                <TouchableOpacity
                  activeOpacity={0.82}
                  onPress={() => {
                    setFilterStatus('ALL');
                    setSelectedKelas(k);
                  }}
                  style={styles.kelasCard}
                >
                  <View style={styles.kelasTop}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.kelasTitle}>
                        Kelas {k.nama_kelas}
                      </Text>
                      <Text style={styles.kelasSubHint}>
                        {jmlAbsen > 0
                          ? `Ketuk untuk lihat ${jmlAbsen} siswa tidak hadir (A/I/S)`
                          : 'Semua siswa hadir hari ini'}
                      </Text>
                    </View>

                    <View style={styles.kelasRightMeta}>
                      <Text style={styles.kelasMeta}>
                        {k.total_siswa} Siswa • {k.persen_hadir}%
                      </Text>
                      <Ionicons
                        name="chevron-forward"
                        size={16}
                        color={SKY.mid}
                      />
                    </View>
                  </View>

                  <View style={styles.badgeRow}>
                    {[
                      { c: 'H', v: k.H, bg: '#DCFCE7', col: '#15803D' },
                      { c: 'T', v: k.T, bg: '#FFEDD5', col: '#C2410C' },
                      { c: 'I', v: k.I, bg: '#DBEAFE', col: '#1D4ED8' },
                      { c: 'S', v: k.S, bg: '#FEF3C7', col: '#B45309' },
                      { c: 'A', v: k.A, bg: '#FEE2E2', col: '#DC2626' },
                    ].map((b) => (
                      <View
                        key={b.c}
                        style={[styles.miniBadge, { backgroundColor: b.bg }]}
                      >
                        <Text style={[styles.miniBadgeText, { color: b.col }]}>
                          {b.c}: {b.v ?? 0}
                        </Text>
                      </View>
                    ))}
                  </View>
                </TouchableOpacity>
              );
            }}
          />
        )}
      </View>

      {/* ── MODAL DETAIL SISWA A / I / S ── */}
      <Modal
        visible={!!selectedKelas}
        animationType="slide"
        transparent
        onRequestClose={() => setSelectedKelas(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.modalTitle}>
                  Detail Ketidakhadiran • Kelas {selectedKelas?.nama_kelas}
                </Text>
                <Text style={styles.modalSub}>
                  Alpa: {selectedKelas?.A ?? 0} • Izin:{' '}
                  {selectedKelas?.I ?? 0} • Sakit: {selectedKelas?.S ?? 0}
                </Text>
              </View>
              <Pressable onPress={() => setSelectedKelas(null)}>
                <Ionicons name="close" size={24} color={SKY.navy} />
              </Pressable>
            </View>

            {/* Tab Filter A / I / S */}
            <View style={styles.filterRow}>
              {(
                [
                  { key: 'ALL', label: 'Semua (A/I/S)' },
                  { key: 'A', label: `Alpa (${selectedKelas?.A ?? 0})` },
                  { key: 'I', label: `Izin (${selectedKelas?.I ?? 0})` },
                  { key: 'S', label: `Sakit (${selectedKelas?.S ?? 0})` },
                ] as const
              ).map((tab) => {
                const active = filterStatus === tab.key;
                return (
                  <TouchableOpacity
                    key={tab.key}
                    onPress={() => setFilterStatus(tab.key)}
                    style={[
                      styles.filterChip,
                      active && styles.filterChipActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.filterChipText,
                        active && styles.filterChipTextActive,
                      ]}
                    >
                      {tab.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <FlatList
              data={detailSiswaList}
              keyExtractor={(item, idx) => String(item.id_siswa || idx)}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{ paddingBottom: 20 }}
              ListEmptyComponent={
                <View style={styles.emptyDetailBox}>
                  <Ionicons
                    name="checkmark-circle-outline"
                    size={38}
                    color="#16A34A"
                  />
                  <Text style={styles.emptyDetailTitle}>
                    Tidak Ada Siswa Tidak Hadir
                  </Text>
                  <Text style={styles.emptyDetailSub}>
                    Tidak ditemukan catatan siswa A, I, atau S pada filter ini.
                  </Text>
                </View>
              }
              renderItem={({ item, index }) => {
                const meta = STATUS_META[item.status] || {
                  label: item.status,
                  bg: '#F1F5F9',
                  color: '#475569',
                };
                const hasNote = Boolean(item.catatan_kepsek?.trim());

                return (
                  <TouchableOpacity
                    activeOpacity={0.75}
                    onPress={() => handleOpenCatatan(item)}
                    style={styles.siswaCard}
                  >
                    <View style={styles.siswaRowTop}>
                      <View style={{ flex: 1, marginRight: 10 }}>
                        <Text style={styles.siswaNama}>
                          {index + 1}. {item.nama_siswa}
                        </Text>
                        <Text style={styles.siswaNis}>
                          NIS: {item.nis || '-'}
                        </Text>
                      </View>
                      <View
                        style={[
                          styles.statusBadge,
                          { backgroundColor: meta.bg },
                        ]}
                      >
                        <Text
                          style={[
                            styles.statusBadgeText,
                            { color: meta.color },
                          ]}
                        >
                          {meta.label}
                        </Text>
                      </View>
                    </View>

                    {/* Preview Catatan Kepsek jika sudah diisi */}
                    {hasNote && (
                      <View style={styles.notePreviewBox}>
                        <Text style={styles.notePreviewLabel}>
                          Catatan Kepsek ({item.kategori_catatan || 'PERINGATAN'}):
                        </Text>
                        <Text style={styles.notePreviewText}>
                          {item.catatan_kepsek}
                        </Text>
                      </View>
                    )}

                    {/* Tombol Aksi */}
                    <View style={styles.noteActionBtn}>
                      <Ionicons
                        name={hasNote ? 'create-outline' : 'add-circle-outline'}
                        size={15}
                        color={SKY.mid}
                      />
                      <Text style={styles.noteActionText}>
                        {hasNote
                          ? 'Ubah Catatan Disiplin'
                          : 'Beri Catatan Disiplin'}
                      </Text>
                    </View>
                  </TouchableOpacity>
                );
              }}
            />
          </View>
        </View>
      </Modal>

      {/* ── MODAL FORM CATATAN DISIPLIN KEPSEK ── */}
      <Modal
        visible={noteModalVisible}
        animationType="fade"
        transparent
        onRequestClose={() => setNoteModalVisible(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.noteModalOverlay}
        >
          <View style={styles.noteModalBox}>
            <View style={styles.noteModalHeader}>
              <Text style={styles.noteModalTitle}>
                Catatan Disiplin Kepala Sekolah
              </Text>
              <Pressable onPress={() => setNoteModalVisible(false)}>
                <Ionicons name="close" size={22} color="#64748B" />
              </Pressable>
            </View>

            {selectedSiswa && (
              <Text style={styles.noteModalSub}>
                {selectedSiswa.nama_siswa} • Status:{' '}
                {STATUS_META[selectedSiswa.status]?.label ||
                  selectedSiswa.status}
              </Text>
            )}

            {/* Pilihan Kategori Catatan */}
            <View style={styles.katRow}>
              {(
                [
                  { key: 'PERINGATAN', label: 'Peringatan', color: '#DC2626', bg: '#FEE2E2' },
                  { key: 'PEMBINAAN', label: 'Pembinaan', color: '#1D4ED8', bg: '#DBEAFE' },
                ] as const
              ).map((kat) => {
                const isSelected = kategoriCatatan === kat.key;
                return (
                  <TouchableOpacity
                    key={kat.key}
                    onPress={() => setKategoriCatatan(kat.key)}
                    style={[
                      styles.katChip,
                      isSelected && {
                        backgroundColor: kat.bg,
                        borderColor: kat.color,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.katChipText,
                        isSelected && { color: kat.color },
                      ]}
                    >
                      {kat.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <TextInput
              style={styles.noteInput}
              placeholder="Tulis catatan atau instruksi untuk wali kelas..."
              placeholderTextColor="#94A3B8"
              multiline
              numberOfLines={4}
              textAlignVertical="top"
              value={catatanText}
              onChangeText={setCatatanText}
            />

            <View style={styles.noteModalActions}>
              <TouchableOpacity
                style={styles.noteBtnCancel}
                onPress={() => setNoteModalVisible(false)}
                disabled={savingNote}
              >
                <Text style={styles.noteBtnCancelText}>Batal</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.noteBtnSave}
                onPress={handleSaveCatatan}
                disabled={savingNote}
              >
                {savingNote ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <Text style={styles.noteBtnSaveText}>Simpan Catatan</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#F5FBFF' },
  header: {
    paddingTop: TOP_PADDING,
    paddingHorizontal: 22,
    paddingBottom: 22,
    borderBottomLeftRadius: 26,
    borderBottomRightRadius: 26,
  },
  headerTitle: { color: '#fff', fontSize: 22, fontWeight: '800' },
  headerSub: { color: 'rgba(255,255,255,0.9)', fontSize: 12, marginTop: 4 },
  body: { flex: 1, paddingHorizontal: 18, paddingTop: 14 },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 14,
    paddingHorizontal: 12,
    height: 44,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#E2EFFA',
  },
  searchInput: { flex: 1, marginLeft: 8, fontSize: 13, color: SKY.navy },
  kelasCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 14,
    marginBottom: 10,
    elevation: 2,
    shadowColor: SKY.mid,
    shadowOpacity: 0.08,
    shadowRadius: 6,
  },
  kelasTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  kelasTitle: { fontSize: 15, fontWeight: '800', color: SKY.navy },
  kelasSubHint: { fontSize: 10, color: '#64748B', marginTop: 2 },
  kelasRightMeta: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  kelasMeta: { fontSize: 11, fontWeight: '700', color: SKY.mid },
  badgeRow: { flexDirection: 'row', gap: 6 },
  miniBadge: {
    flex: 1,
    paddingVertical: 6,
    borderRadius: 8,
    alignItems: 'center',
  },
  miniBadgeText: { fontSize: 11, fontWeight: '800' },
  emptyText: {
    textAlign: 'center',
    color: '#64748B',
    marginTop: 30,
    fontSize: 13,
  },

  /* Modal Styles */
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
    marginBottom: 12,
  },
  modalTitle: { fontSize: 16, fontWeight: '800', color: SKY.navy },
  modalSub: { fontSize: 12, color: '#64748B', marginTop: 2 },
  filterRow: { flexDirection: 'row', gap: 6, marginBottom: 14 },
  filterChip: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
  },
  filterChipActive: { backgroundColor: SKY.mid },
  filterChipText: { fontSize: 11, fontWeight: '700', color: '#475569' },
  filterChipTextActive: { color: '#fff' },

  /* Item Siswa & Catatan */
  siswaCard: {
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  siswaRowTop: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  siswaNama: { fontSize: 13, fontWeight: '700', color: SKY.navy },
  siswaNis: { fontSize: 11, color: '#64748B', marginTop: 2 },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  statusBadgeText: { fontSize: 11, fontWeight: '800' },
  notePreviewBox: {
    marginTop: 8,
    backgroundColor: '#F0F9FF',
    borderLeftWidth: 3,
    borderLeftColor: SKY.mid,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 6,
  },
  notePreviewLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: SKY.navy,
    marginBottom: 2,
  },
  notePreviewText: {
    fontSize: 12,
    color: '#334155',
    lineHeight: 17,
  },
  noteActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    marginTop: 8,
    paddingVertical: 5,
    paddingHorizontal: 9,
    borderRadius: 7,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 4,
  },
  noteActionText: {
    fontSize: 11,
    fontWeight: '700',
    color: SKY.mid,
  },

  /* Modal Form Input Catatan */
  noteModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.6)',
    justifyContent: 'center',
    padding: 20,
  },
  noteModalBox: {
    backgroundColor: '#fff',
    borderRadius: 18,
    padding: 18,
  },
  noteModalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  noteModalTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: SKY.navy,
  },
  noteModalSub: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 4,
    marginBottom: 12,
  },
  katRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  katChip: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
  },
  katChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#64748B',
  },
  noteInput: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    padding: 12,
    fontSize: 13,
    color: SKY.navy,
    minHeight: 96,
  },
  noteModalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 14,
  },
  noteBtnCancel: {
    paddingVertical: 9,
    paddingHorizontal: 14,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
  },
  noteBtnCancelText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
  },
  noteBtnSave: {
    paddingVertical: 9,
    paddingHorizontal: 16,
    borderRadius: 10,
    backgroundColor: SKY.mid,
    minWidth: 110,
    alignItems: 'center',
  },
  noteBtnSaveText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#fff',
  },

  emptyDetailBox: { alignItems: 'center', paddingVertical: 30 },
  emptyDetailTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: SKY.navy,
    marginTop: 8,
  },
  emptyDetailSub: {
    fontSize: 12,
    color: '#64748B',
    textAlign: 'center',
    marginTop: 4,
  },
});