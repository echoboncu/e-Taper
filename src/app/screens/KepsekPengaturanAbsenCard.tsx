// src/components/KepsekPengaturanAbsenCard.tsx
import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  Alert,
  ActivityIndicator,
  Image,
  Modal,
} from 'react-native';
import * as Location from 'expo-location';
import { Ionicons } from '@expo/vector-icons';

const SKY = {
  mid: '#4FACFE',
  deep: '#00C6FB',
  navy: '#0F4C81',
};

const API_BASE = 'https://taper-presensi.my.id/api';

export default function KepsekPengaturanAbsenCard({ user }: { user: any }) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [gettingGps, setGettingGps] = useState(false);

  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');
  const [radiusMeter, setRadiusMeter] = useState('50');
  const [jamMasuk, setJamMasuk] = useState('07:30');
  const [jamPulang, setJamPulang] = useState('13:00');
  const [qrToken, setQrToken] = useState('');
  const [qrModalVisible, setQrModalVisible] = useState(false);

  const fetchPengaturan = useCallback(async () => {
    setLoading(true);
    try {
      const uid = user?.id || user?.id_kepsek || '';
      const res = await fetch(
        `${API_BASE}/absen_guru.php?action=get_pengaturan&id=${encodeURIComponent(uid)}`,
        {
          headers: {
            Accept: 'application/json',
            Authorization: `Bearer ${user?.token || ''}`,
          },
        }
      );
      const json = await res.json();
      if (json.success && json.data) {
        setLatitude(String(json.data.latitude ?? ''));
        setLongitude(String(json.data.longitude ?? ''));
        setRadiusMeter(String(json.data.radius_meter ?? '50'));
        setJamMasuk(String(json.data.jam_masuk_batas ?? '07:30'));
        setJamPulang(String(json.data.jam_pulang_minimal ?? '13:00'));
        setQrToken(String(json.data.qr_token ?? ''));
      }
    } catch (_) {
      // Abaikan jika gagal memuat awal
    } finally {
      setLoading(false);
    }
  }, [user?.id, user?.id_kepsek, user?.token]);

  useEffect(() => {
    fetchPengaturan();
  }, [fetchPengaturan]);

  // Ambil koordinat GPS HP saat ini
  const handleAmbilGpsSaatIni = async () => {
    setGettingGps(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert(
          'Izin Lokasi Ditolak',
          'Aktifkan izin GPS pada perangkat untuk mengambil titik koordinat sekolah.'
        );
        return;
      }

      const loc = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });

      setLatitude(loc.coords.latitude.toFixed(7));
      setLongitude(loc.coords.longitude.toFixed(7));

      Alert.alert(
        'Koordinat Didapatkan',
        `Titik lokasi saat ini berhasil diambil (Akurasi ±${Math.round(
          loc.coords.accuracy || 5
        )}m). Tekan "Simpan Pengaturan" untuk menerapkan.`
      );
    } catch (err: any) {
      Alert.alert('Gagal Membaca GPS', err?.message || 'Pastikan GPS aktif.');
    } finally {
      setGettingGps(false);
    }
  };

  // Generate token QR acak baru
  const handleAcakQrToken = () => {
    const rand = Math.random().toString(36).substring(2, 8).toUpperCase();
    const tgl = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    setQrToken(`QR-SEKOLAH-${tgl}-${rand}`);
  };

  // Simpan perubahan ke database
  const handleSimpan = async () => {
    const latNum = parseFloat(latitude);
    const lngNum = parseFloat(longitude);
    const radNum = parseInt(radiusMeter, 10);

    if (isNaN(latNum) || isNaN(lngNum)) {
      Alert.alert('Validasi', 'Latitude dan Longitude harus berupa angka koordinat valid.');
      return;
    }
    if (isNaN(radNum) || radNum < 10 || radNum > 5000) {
      Alert.alert('Validasi', 'Batas radius harus antara 10 hingga 5000 meter.');
      return;
    }

    setSaving(true);
    try {
      const uid = user?.id || user?.id_kepsek || '';
      const res = await fetch(
        `${API_BASE}/absen_guru.php?id=${encodeURIComponent(uid)}`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
            Authorization: `Bearer ${user?.token || ''}`,
          },
          body: JSON.stringify({
            action: 'update_pengaturan',
            latitude: latNum,
            longitude: lngNum,
            radius_meter: radNum,
            jam_masuk_batas: jamMasuk.trim(),
            jam_pulang_minimal: jamPulang.trim(),
            qr_token: qrToken.trim(),
          }),
        }
      );

      const json = await res.json();
      if (json.success) {
        Alert.alert('Berhasil', json.message || 'Pengaturan berhasil disimpan.');
      } else {
        Alert.alert('Gagal', json.message || 'Tidak dapat menyimpan pengaturan.');
      }
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Gagal menghubungi server.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.card}>
        <ActivityIndicator color={SKY.mid} />
      </View>
    );
  }

  const qrImageUrl = `https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(
    qrToken || 'SEKOLAH'
  )}`;

  return (
    <View style={styles.card}>
      {/* Header */}
      <View style={styles.headerRow}>
        <View style={styles.iconBox}>
          <Ionicons name="location" size={20} color="#fff" />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Pengaturan Titik GPS & Radius</Text>
          <Text style={styles.sub}>
            Atur koordinat pusat presensi guru & batas jarak scan QR
          </Text>
        </View>
      </View>

      {/* Tombol Ambil Lokasi GPS HP Saat Ini */}
      <TouchableOpacity
        style={styles.gpsBtn}
        activeOpacity={0.85}
        onPress={handleAmbilGpsSaatIni}
        disabled={gettingGps}
      >
        {gettingGps ? (
          <ActivityIndicator color={SKY.navy} size="small" />
        ) : (
          <Ionicons name="navigate" size={18} color={SKY.navy} />
        )}
        <Text style={styles.gpsBtnText}>
          {gettingGps
            ? 'Mendeteksi Titik Koordinat HP...'
            : 'Gunakan Lokasi GPS Saya Saat Ini'}
        </Text>
      </TouchableOpacity>

      {/* Input Latitude & Longitude */}
      <View style={styles.row2}>
        <View style={styles.col}>
          <Text style={styles.label}>Latitude</Text>
          <TextInput
            style={styles.input}
            value={latitude}
            onChangeText={setLatitude}
            keyboardType="numeric"
            placeholder="-0.507067"
            placeholderTextColor="#94A3B8"
          />
        </View>
        <View style={styles.col}>
          <Text style={styles.label}>Longitude</Text>
          <TextInput
            style={styles.input}
            value={longitude}
            onChangeText={setLongitude}
            keyboardType="numeric"
            placeholder="101.447779"
            placeholderTextColor="#94A3B8"
          />
        </View>
      </View>

      {/* Input Batas Radius & Preset Cepat */}
      <Text style={styles.label}>Batas Radius Geofencing (Meter)</Text>
      <View style={styles.radiusRow}>
        <TextInput
          style={[styles.input, { flex: 1, marginBottom: 0 }]}
          value={radiusMeter}
          onChangeText={setRadiusMeter}
          keyboardType="number-pad"
          placeholder="50"
          placeholderTextColor="#94A3B8"
        />
        {['30', '50', '100', '200'].map((preset) => (
          <TouchableOpacity
            key={preset}
            onPress={() => setRadiusMeter(preset)}
            style={[
              styles.presetPill,
              radiusMeter === preset && styles.presetPillActive,
            ]}
          >
            <Text
              style={[
                styles.presetText,
                radiusMeter === preset && { color: '#fff' },
              ]}
            >
              {preset}m
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Jam Batas Masuk & Minimal Pulang */}
      <View style={[styles.row2, { marginTop: 12 }]}>
        <View style={styles.col}>
          <Text style={styles.label}>Batas Jam Masuk</Text>
          <TextInput
            style={styles.input}
            value={jamMasuk}
            onChangeText={setJamMasuk}
            placeholder="07:30"
            placeholderTextColor="#94A3B8"
          />
        </View>
        <View style={styles.col}>
          <Text style={styles.label}>Minimal Jam Pulang</Text>
          <TextInput
            style={styles.input}
            value={jamPulang}
            onChangeText={setJamPulang}
            placeholder="13:00"
            placeholderTextColor="#94A3B8"
          />
        </View>
      </View>

      {/* Token QR Code Sekolah */}
      <Text style={styles.label}>Kode QR Presensi Sekolah</Text>
      <View style={styles.qrRow}>
        <TextInput
          style={[styles.input, { flex: 1, marginBottom: 0 }]}
          value={qrToken}
          onChangeText={setQrToken}
          placeholder="Token QR Sekolah"
          placeholderTextColor="#94A3B8"
        />
        <TouchableOpacity onPress={handleAcakQrToken} style={styles.iconActionBtn}>
          <Ionicons name="refresh" size={18} color={SKY.navy} />
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => setQrModalVisible(true)}
          style={[styles.iconActionBtn, { backgroundColor: '#E0F2FE' }]}
        >
          <Ionicons name="qr-code" size={18} color={SKY.mid} />
        </TouchableOpacity>
      </View>

      {/* Tombol Simpan */}
      <TouchableOpacity
        style={styles.saveBtn}
        activeOpacity={0.85}
        onPress={handleSimpan}
        disabled={saving}
      >
        {saving ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <>
            <Ionicons name="checkmark-circle" size={18} color="#fff" />
            <Text style={styles.saveBtnText}>Simpan Pengaturan Lokasi</Text>
          </>
        )}
      </TouchableOpacity>

      {/* Modal Tampilkan QR Code Sekolah */}
      <Modal
        visible={qrModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setQrModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.qrModalCard}>
            <Text style={styles.qrModalTitle}>QR Code Presensi Guru</Text>
            <Text style={styles.qrModalSub}>
              Pastikan Anda menekan "Simpan Pengaturan Lokasi" setelah mengubah kode QR
            </Text>
            <Image source={{ uri: qrImageUrl }} style={styles.qrImage} />
            <Text style={styles.qrCodeLabel}>{qrToken}</Text>
            <TouchableOpacity
              style={styles.closeModalBtn}
              onPress={() => setQrModalVisible(false)}
            >
              <Text style={styles.closeModalText}>Tutup</Text>
            </TouchableOpacity>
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
    borderLeftColor: SKY.mid,
  },
  headerRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 14 },
  iconBox: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: SKY.mid,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
  },
  title: { fontSize: 15, fontWeight: '800', color: SKY.navy },
  sub: { fontSize: 11, color: '#64748B', marginTop: 2 },
  gpsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#E0F2FE',
    borderWidth: 1,
    borderColor: '#7DD3FC',
    borderRadius: 12,
    paddingVertical: 11,
    marginBottom: 14,
    gap: 8,
  },
  gpsBtnText: { fontSize: 13, fontWeight: '800', color: SKY.navy },
  row2: { flexDirection: 'row', gap: 10 },
  col: { flex: 1 },
  label: {
    fontSize: 11,
    fontWeight: '700',
    color: '#475569',
    marginBottom: 5,
  },
  input: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    paddingHorizontal: 11,
    height: 40,
    fontSize: 13,
    fontWeight: '600',
    color: SKY.navy,
    marginBottom: 10,
  },
  radiusRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  presetPill: {
    paddingHorizontal: 10,
    height: 40,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
    justifyContent: 'center',
    alignItems: 'center',
  },
  presetPillActive: { backgroundColor: SKY.mid },
  presetText: { fontSize: 11, fontWeight: '800', color: SKY.navy },
  qrRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 14 },
  iconActionBtn: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
    justifyContent: 'center',
    alignItems: 'center',
  },
  saveBtn: {
    flexDirection: 'row',
    backgroundColor: SKY.mid,
    paddingVertical: 13,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
  },
  saveBtnText: { color: '#fff', fontSize: 13, fontWeight: '800' },

  /* Modal QR */
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.6)',
    justifyContent: 'center',
    paddingHorizontal: 28,
  },
  qrModalCard: {
    backgroundColor: '#fff',
    borderRadius: 22,
    padding: 22,
    alignItems: 'center',
  },
  qrModalTitle: { fontSize: 16, fontWeight: '800', color: SKY.navy },
  qrModalSub: {
    fontSize: 11,
    color: '#64748B',
    textAlign: 'center',
    marginTop: 4,
    marginBottom: 16,
  },
  qrImage: { width: 210, height: 210, borderRadius: 12 },
  qrCodeLabel: {
    fontSize: 12,
    fontWeight: '800',
    color: SKY.navy,
    marginTop: 12,
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  closeModalBtn: {
    marginTop: 16,
    backgroundColor: SKY.mid,
    paddingHorizontal: 24,
    paddingVertical: 10,
    borderRadius: 12,
  },
  closeModalText: { color: '#fff', fontWeight: '700', fontSize: 13 },
});