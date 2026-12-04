// src/components/AbsenGuruCard.tsx
import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Pressable,
  Modal,
  Alert,
  ActivityIndicator,
  TextInput,
} from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Location from 'expo-location';
import { Ionicons } from '@expo/vector-icons';

const SKY = {
  mid: '#4FACFE',
  deep: '#00C6FB',
  navy: '#0F4C81',
};

const API_BASE = 'https://taper-presensi.my.id/api';

function hitungJarakMeter(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371000;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

export default function AbsenGuruCard({ user }: { user: any }) {
  const [loading, setLoading] = useState(true);
  const [statusData, setStatusData] = useState<any>(null);
  const [jarakSaatIni, setJarakSaatIni] = useState<number | null>(null);
  const [cekLokasiLoading, setCekLokasiLoading] = useState(false);

  // State Scanner QR
  const [permission, requestPermission] = useCameraPermissions();
  const [scannerVisible, setScannerVisible] = useState(false);
  const [scanned, setScanned] = useState(false);
  const [submittingScan, setSubmittingScan] = useState(false);

  // State Modal Izin / Sakit / Dinas Luar
  const [izinVisible, setIzinVisible] = useState(false);
  const [jenisIzin, setJenisIzin] = useState<'I' | 'S' | 'DL'>('I');
  const [ketIzin, setKetIzin] = useState('');
  const [submittingIzin, setSubmittingIzin] = useState(false);

  const guruId = user?.id_guru || user?.id;

  const cekJarakGPS = useCallback(
    async (latSekolah: number, lngSekolah: number) => {
      setCekLokasiLoading(true);
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== 'granted') return;

        const loc = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.High,
        });
        const jarak = hitungJarakMeter(
          loc.coords.latitude,
          loc.coords.longitude,
          latSekolah,
          lngSekolah
        );
        setJarakSaatIni(jarak);
      } catch (_) {
        // Gagal membaca GPS
      } finally {
        setCekLokasiLoading(false);
      }
    },
    []
  );

  const fetchStatusAbsen = useCallback(async () => {
    if (!guruId) return;
    setLoading(true);
    try {
      const res = await fetch(
        `${API_BASE}/absen_guru.php?action=status&id_guru=${encodeURIComponent(
          guruId
        )}`,
        {
          headers: {
            Accept: 'application/json',
            Authorization: `Bearer ${user?.token || ''}`,
          },
        }
      );
      const json = await res.json();
      if (json.success && json.data) {
        setStatusData(json.data);
        if (json.data.sekolah?.latitude && json.data.sekolah?.longitude) {
          cekJarakGPS(json.data.sekolah.latitude, json.data.sekolah.longitude);
        }
      }
    } catch (_) {
      // Abaikan jika offline
    } finally {
      setLoading(false);
    }
  }, [guruId, user?.token, cekJarakGPS]);

  useEffect(() => {
    fetchStatusAbsen();
  }, [fetchStatusAbsen]);

  // Buka kamera scanner QR
  const handleOpenScanner = async () => {
    if (!permission?.granted) {
      const perm = await requestPermission();
      if (!perm.granted) {
        Alert.alert(
          'Izin Kamera',
          'Aplikasi membutuhkan akses kamera untuk memindai QR Code.'
        );
        return;
      }
    }

    const locPerm = await Location.requestForegroundPermissionsAsync();
    if (locPerm.status !== 'granted') {
      Alert.alert(
        'Izin Lokasi',
        'Aktifkan izin lokasi (GPS) untuk memvalidasi kehadiran di sekolah.'
      );
      return;
    }

    setScanned(false);
    setScannerVisible(true);
  };

  // Proses hasil scan QR + ambil koordinat terbaru
  const handleBarCodeScanned = async ({ data }: { data: string }) => {
    if (scanned || submittingScan) return;
    setScanned(true);
    setSubmittingScan(true);

    try {
      const loc = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });

      const res = await fetch(`${API_BASE}/absen_guru.php`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          Authorization: `Bearer ${user?.token || ''}`,
        },
        body: JSON.stringify({
          action: 'scan_qr',
          id_guru: guruId,
          qr_code: data,
          latitude: loc.coords.latitude,
          longitude: loc.coords.longitude,
          is_mocked: Boolean(loc.mocked),
        }),
      });

      const json = await res.json();
      setScannerVisible(false);

      if (json.success) {
        Alert.alert(
          'Presensi Berhasil',
          json.message || 'Kehadiran berhasil dicatat.'
        );
        await fetchStatusAbsen();
      } else {
        Alert.alert(
          'Presensi Ditolak',
          json.message || 'QR Code atau lokasi tidak sesuai.'
        );
      }
    } catch (err: any) {
      setScannerVisible(false);
      Alert.alert(
        'Error',
        err?.message || 'Gagal menghubungi server presensi.'
      );
    } finally {
      setSubmittingScan(false);
    }
  };

  // Kirim pengajuan Izin / Sakit / Dinas Luar
  const handleSubmitIzin = async () => {
    if (!ketIzin.trim()) {
      Alert.alert('Peringatan', 'Keterangan wajib diisi.');
      return;
    }
    setSubmittingIzin(true);
    try {
      const res = await fetch(`${API_BASE}/absen_guru.php`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          Authorization: `Bearer ${user?.token || ''}`,
        },
        body: JSON.stringify({
          action: 'izin',
          id_guru: guruId,
          status: jenisIzin,
          keterangan: ketIzin.trim(),
        }),
      });
      const json = await res.json();
      if (json.success) {
        setIzinVisible(false);
        setKetIzin('');
        Alert.alert(
          'Berhasil',
          json.message || 'Keterangan berhasil disimpan.'
        );
        await fetchStatusAbsen();
      } else {
        Alert.alert(
          'Gagal',
          json.message || 'Tidak dapat menyimpan keterangan.'
        );
      }
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Terjadi kesalahan koneksi.');
    } finally {
      setSubmittingIzin(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.card}>
        <View style={styles.loadingRow}>
          <ActivityIndicator color={SKY.mid} />
          <Text style={styles.loadingText}>Memuat status presensi guru...</Text>
        </View>
      </View>
    );
  }

  const absen = statusData?.absen_hari_ini || {};
  const sekolah = statusData?.sekolah || {};
  const maxRadius = sekolah.radius_meter ?? 50;
  const dalamRadius = jarakSaatIni !== null && jarakSaatIni <= maxRadius;

  const isSelesai = absen.sudah_masuk && absen.sudah_pulang;
  const isIzin = ['I', 'S', 'DL'].includes(absen.status);

  return (
    <View style={styles.card}>
      {/* Header Kartu */}
      <View style={styles.headerRow}>
        <View style={styles.titleWrap}>
          <View style={styles.iconBox}>
            <Ionicons name="qr-code-outline" size={20} color="#fff" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.cardTitle}>Presensi Harian Guru</Text>
            <Text style={styles.cardSub}>
              {statusData?.tanggal || 'Hari Ini'} • Maks Radius {maxRadius}m
            </Text>
          </View>
        </View>

        <TouchableOpacity
          onPress={() =>
            sekolah.latitude &&
            sekolah.longitude &&
            cekJarakGPS(sekolah.latitude, sekolah.longitude)
          }
          style={styles.refreshBtn}
        >
          <Ionicons name="locate" size={16} color={SKY.mid} />
        </TouchableOpacity>
      </View>

      {/* Indikator Jarak GPS */}
      <View
        style={[
          styles.gpsBanner,
          {
            backgroundColor:
              jarakSaatIni === null
                ? '#F1F5F9'
                : dalamRadius
                ? '#DCFCE7'
                : '#FEE2E2',
          },
        ]}
      >
        <Ionicons
          name={dalamRadius ? 'checkmark-circle' : 'location'}
          size={15}
          color={
            jarakSaatIni === null
              ? '#64748B'
              : dalamRadius
              ? '#15803D'
              : '#DC2626'
          }
        />
        <Text
          style={[
            styles.gpsText,
            {
              color:
                jarakSaatIni === null
                  ? '#64748B'
                  : dalamRadius
                  ? '#15803D'
                  : '#DC2626',
            },
          ]}
        >
          {cekLokasiLoading
            ? 'Mendeteksi titik koordinat GPS...'
            : jarakSaatIni === null
            ? 'Koordinat GPS belum terdeteksi'
            : dalamRadius
            ? `Dalam Area Sekolah (${jarakSaatIni}m dari titik pusat)`
            : `Di Luar Area Sekolah (${jarakSaatIni}m • Batas ${maxRadius}m)`}
        </Text>
      </View>

      {/* Kotak Jam Masuk & Jam Pulang */}
      <View style={styles.timeRow}>
        <View style={styles.timeBox}>
          <Text style={styles.timeLabel}>Jam Masuk</Text>
          <Text style={styles.timeVal}>{absen.jam_masuk || '-'}</Text>
          <Text style={styles.timeNote}>
            {absen.status === 'T'
              ? 'Terlambat'
              : absen.sudah_masuk
              ? 'Tepat Waktu'
              : `Batas ${sekolah.jam_masuk_batas || '07:30'}`}
          </Text>
        </View>

        <View style={styles.timeBox}>
          <Text style={styles.timeLabel}>Jam Pulang</Text>
          <Text style={styles.timeVal}>{absen.jam_pulang || '-'}</Text>
          <Text style={styles.timeNote}>
            {absen.sudah_pulang
              ? 'Selesai'
              : `Min ${sekolah.jam_pulang_minimal || '13:00'}`}
          </Text>
        </View>
      </View>

      {/* Tombol Aksi */}
      {isIzin ? (
        <View style={styles.izinInfoBox}>
          <Text style={styles.izinInfoText}>
            Status Hari Ini: {absen.status} ({absen.keterangan})
          </Text>
        </View>
      ) : (
        <View style={styles.actionRow}>
          <TouchableOpacity
            style={[
              styles.scanBtn,
              isSelesai && { backgroundColor: '#94A3B8' },
            ]}
            activeOpacity={0.85}
            disabled={isSelesai}
            onPress={handleOpenScanner}
          >
            <Ionicons name="scan" size={18} color="#fff" />
            <Text style={styles.scanBtnText}>
              {isSelesai
                ? 'Presensi Hari Ini Selesai'
                : absen.sudah_masuk
                ? 'Scan QR Absen Pulang'
                : 'Scan QR Absen Masuk'}
            </Text>
          </TouchableOpacity>

          {!absen.sudah_masuk && (
            <TouchableOpacity
              style={styles.izinBtn}
              activeOpacity={0.8}
              onPress={() => setIzinVisible(true)}
            >
              <Text style={styles.izinBtnText}>Izin / Sakit</Text>
            </TouchableOpacity>
          )}
        </View>
      )}

      {/* ── MODAL SCANNER QR CODE (Anti Blank Hitam Android) ── */}
      <Modal
        visible={scannerVisible}
        animationType="none"
        transparent={false}
        onRequestClose={() => setScannerVisible(false)}
      >
        <View style={styles.scannerRoot}>
          {scannerVisible && (
            <CameraView
              style={styles.cameraBox}
              facing="back"
              active={scannerVisible}
              barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
              onBarcodeScanned={scanned ? undefined : handleBarCodeScanned}
            />
          )}

          {/* Header Top di atas kamera */}
          <View style={styles.scannerTop}>
            <Text style={styles.scannerTitle}>Scan QR Code Sekolah</Text>
            <TouchableOpacity
              onPress={() => setScannerVisible(false)}
              style={styles.scannerClose}
            >
              <Ionicons name="close" size={24} color="#fff" />
            </TouchableOpacity>
          </View>

          {/* Frame tengah di atas kamera */}
          <View style={styles.scannerOverlay} pointerEvents="none">
            <View style={styles.scanFrame} />
            <Text style={styles.scanHint}>
              {submittingScan
                ? 'Memvalidasi QR Code & Koordinat GPS...'
                : 'Arahkan kamera ke QR Code di ruang guru / piket'}
            </Text>
            {submittingScan && (
              <ActivityIndicator
                size="large"
                color="#fff"
                style={{ marginTop: 12 }}
              />
            )}
          </View>
        </View>
      </Modal>

      {/* ── MODAL PENGAJUAN IZIN / SAKIT / DINAS LUAR ── */}
      <Modal
        visible={izinVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setIzinVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Pengajuan Ketidakhadiran</Text>

            <View style={styles.radioRow}>
              {[
                { code: 'I', label: 'Izin' },
                { code: 'S', label: 'Sakit' },
                { code: 'DL', label: 'Dinas Luar' },
              ].map((opt) => (
                <Pressable
                  key={opt.code}
                  onPress={() => setJenisIzin(opt.code as any)}
                  style={[
                    styles.radioPill,
                    jenisIzin === opt.code && styles.radioPillActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.radioText,
                      jenisIzin === opt.code && { color: '#fff' },
                    ]}
                  >
                    {opt.label}
                  </Text>
                </Pressable>
              ))}
            </View>

            <TextInput
              style={styles.textArea}
              placeholder="Tuliskan alasan / nomor surat tugas..."
              placeholderTextColor="#94A3B8"
              multiline
              numberOfLines={3}
              value={ketIzin}
              onChangeText={setKetIzin}
            />

            <View style={styles.modalFooter}>
              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={() => setIzinVisible(false)}
                disabled={submittingIzin}
              >
                <Text style={styles.cancelBtnText}>Batal</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.submitBtn}
                onPress={handleSubmitIzin}
                disabled={submittingIzin}
              >
                {submittingIzin ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.submitBtnText}>Kirim</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#fff',
    borderRadius: 20,
    padding: 16,
    marginBottom: 20,
    shadowColor: SKY.mid,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 10,
    elevation: 3,
    borderLeftWidth: 4,
    borderLeftColor: SKY.deep,
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
  },
  loadingText: { fontSize: 12, color: '#64748B', marginLeft: 8 },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  titleWrap: { flexDirection: 'row', alignItems: 'center', flex: 1 },
  iconBox: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: SKY.mid,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
  },
  cardTitle: { fontSize: 15, fontWeight: '800', color: SKY.navy },
  cardSub: { fontSize: 11, color: '#64748B', marginTop: 2 },
  refreshBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#EAF7FF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  gpsBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 10,
    marginBottom: 12,
  },
  gpsText: { fontSize: 11, fontWeight: '700', marginLeft: 6, flex: 1 },
  timeRow: { flexDirection: 'row', gap: 10, marginBottom: 12 },
  timeBox: {
    flex: 1,
    backgroundColor: '#F8FBFF',
    borderWidth: 1,
    borderColor: '#E2EFFA',
    borderRadius: 12,
    padding: 10,
    alignItems: 'center',
  },
  timeLabel: { fontSize: 11, color: '#64748B', fontWeight: '600' },
  timeVal: {
    fontSize: 17,
    fontWeight: '800',
    color: SKY.navy,
    marginVertical: 2,
  },
  timeNote: { fontSize: 10, color: '#8A98A5', fontWeight: '600' },
  actionRow: { flexDirection: 'row', gap: 8 },
  scanBtn: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: SKY.mid,
    paddingVertical: 12,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  scanBtnText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '700',
    marginLeft: 6,
  },
  izinBtn: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: '#FEF3C7',
    justifyContent: 'center',
    alignItems: 'center',
  },
  izinBtnText: { color: '#B45309', fontSize: 12, fontWeight: '700' },
  izinInfoBox: {
    backgroundColor: '#FEF3C7',
    padding: 10,
    borderRadius: 10,
    alignItems: 'center',
  },
  izinInfoText: { color: '#B45309', fontSize: 12, fontWeight: '700' },

  /* Scanner */
  scannerRoot: {
    flex: 1,
    backgroundColor: '#000',
  },
  cameraBox: {
    flex: 1,
    width: '100%',
    height: '100%',
  },
  scannerTop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 20,
    paddingTop: 48,
    paddingHorizontal: 20,
    paddingBottom: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
  scannerTitle: { color: '#fff', fontSize: 16, fontWeight: '700' },
  scannerClose: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.2)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  scannerOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 10,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  scanFrame: {
    width: 240,
    height: 240,
    borderWidth: 3,
    borderColor: '#00C6FB',
    borderRadius: 24,
    backgroundColor: 'transparent',
  },
  scanHint: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'center',
    marginTop: 20,
    backgroundColor: 'rgba(0,0,0,0.6)',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 12,
  },

  /* Modal Izin */
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  modalCard: { backgroundColor: '#fff', borderRadius: 20, padding: 20 },
  modalTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: SKY.navy,
    marginBottom: 14,
  },
  radioRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  radioPill: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
  },
  radioPillActive: { backgroundColor: SKY.mid },
  radioText: { fontSize: 12, fontWeight: '700', color: SKY.navy },
  textArea: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    padding: 12,
    fontSize: 13,
    color: SKY.navy,
    minHeight: 80,
    textAlignVertical: 'top',
  },
  modalFooter: { flexDirection: 'row', gap: 10, marginTop: 16 },
  cancelBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    alignItems: 'center',
  },
  cancelBtnText: { color: '#64748B', fontWeight: '700', fontSize: 13 },
  submitBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: SKY.mid,
    alignItems: 'center',
  },
  submitBtnText: { color: '#fff', fontWeight: '700', fontSize: 13 },
});