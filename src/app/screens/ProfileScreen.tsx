// src/screens/ProfileScreen.js
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';

import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { LinearGradient } from 'expo-linear-gradient';
import { useAuth } from '../context/AuthContext';
import BukuNilaiScreen from './BukuNilaiScreen';

// ── Palet ──
const SKY = {
  light: '#87CEEB',
  mid: '#4FACFE',
  deep: '#00C6FB',
  navy: '#0F4C81',
};

const TOP_PADDING =
  Platform.OS === 'android' ? (StatusBar.currentHeight || 24) + 12 : 56;

const IMG_BASE_BY_ROLE = {
  guru: 'https://taper-presensi.my.id/assets/img/guru',
  siswa: 'https://taper-presensi.my.id/assets/img/siswa',
  kepsek: 'https://taper-presensi.my.id/assets/img/user',
};
const API_BASE = 'https://taper-presensi.my.id/api';

// ── Helper menyusun URL foto profil dari data user ──
function resolveUserPhotoUrl(user, cacheKey = '') {
  if (!user) return null;

  const rawFoto =
    user.foto || user.photo || user.gambar || user.avatar || user.image || '';

  if (!rawFoto || typeof rawFoto !== 'string') return null;
  const trimmed = rawFoto.trim();
  if (!trimmed || trimmed === 'null' || trimmed === 'undefined') return null;

  const baseDir = IMG_BASE_BY_ROLE[user.role] || IMG_BASE_BY_ROLE.guru;

  let fullUrl = trimmed;
  if (
    !trimmed.startsWith('http://') &&
    !trimmed.startsWith('https://') &&
    !trimmed.startsWith('file://') &&
    !trimmed.startsWith('data:')
  ) {
    const cleanName = trimmed.replace(/^\/+/, '');
    fullUrl = `${baseDir}/${cleanName}`;
  }

  if (cacheKey && fullUrl.startsWith('http')) {
    const sep = fullUrl.includes('?') ? '&' : '?';
    return `${fullUrl}${sep}v=${cacheKey}`;
  }

  return fullUrl;
}

export default function ProfileScreen() {
  const { user, logout, changePhoto, updateUser } = useAuth();

  // State feedback inline
  const [feedback, setFeedback] = useState(null);

  const [localPhotoUri, setLocalPhotoUri] = useState(null);
  const [serverFotoName, setServerFotoName] = useState(null);
  const [imgError, setImgError] = useState(false);
  const [cacheBuster, setCacheBuster] = useState('');
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  // State modal preview foto profil
  const [previewModal, setPreviewModal] = useState(false);

  // State modal ganti password
  const [passwordModal, setPasswordModal] = useState(false);
  const [oldPass, setOldPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [confirmPass, setConfirmPass] = useState('');
  const [showOld, setShowOld] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [modalError, setModalError] = useState('');
  const [bukuNilaiModal, setBukuNilaiModal] = useState(false);
  const [nilaiSiswaModal, setNilaiSiswaModal] = useState(false);

  // Reset error gambar jika data foto berubah
  useEffect(() => {
    setImgError(false);
  }, [user?.foto, serverFotoName, localPhotoUri]);

  // ── Sinkronkan data foto terbaru dari server saat halaman dibuka / reload ──
  useEffect(() => {
    if (!user?.id) return;
    let isMounted = true;

    (async () => {
      try {
        const res = await fetch(
          `${API_BASE}/get_profile.php?id=${encodeURIComponent(user.id)}&role=${encodeURIComponent(user.role || 'guru')}`,
          {
            headers: {
              Accept: 'application/json',
              Authorization: `Bearer ${user.token || ''}`,
            },
          }
        );
        const json = await res.json();
        if (isMounted && json?.success && json.data?.foto) {
          setServerFotoName(json.data.foto);
          if (typeof updateUser === 'function') {
            updateUser({ ...user, foto: json.data.foto });
          }
        }
      } catch (_) {
        // Gunakan cache lokal jika offline
      }
    })();

    return () => {
      isMounted = false;
    };
  }, [user?.id, user?.role]);

  // URL gambar aktif
  const activePhotoUri = useMemo(() => {
    if (localPhotoUri) return localPhotoUri;
    const effectiveUser = serverFotoName
      ? { ...user, foto: serverFotoName }
      : user;
    return resolveUserPhotoUrl(effectiveUser, cacheBuster);
  }, [localPhotoUri, serverFotoName, user, cacheBuster]);

  // ── Jika user null ──
  if (!user) {
    return (
      <View style={styles.emptyRoot}>
        <Ionicons name="person-circle-outline" size={64} color="#B0BEC5" />
        <Text style={styles.emptyText}>Data user tidak ditemukan</Text>
        <Text style={styles.emptySub}>Silakan login ulang.</Text>
      </View>
    );
  }

  const roleLabel =
    user.role === 'guru'
      ? 'Guru'
      : user.role === 'siswa'
        ? 'Siswa'
        : user.role === 'kepsek'
          ? 'Kepala Sekolah'
          : 'Pengguna';

  const showFeedback = (type, message) => {
    setFeedback({ type, message });
    setTimeout(() => setFeedback(null), 4000);
  };

  // ── Ganti foto profil (hapus lama & simpan baru) ──
  const handlePickImage = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      showFeedback('error', 'Aplikasi butuh izin akses galeri.');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.7,
      base64: true,
    });

    if (result.canceled) return;

    const asset = result.assets[0];
    const uri = asset.uri;
    const prevLocalUri = localPhotoUri;

    if (!asset.base64) {
      showFeedback('error', 'Gagal membaca data gambar dari perangkat.');
      return;
    }

    setPreviewModal(false);
    setLocalPhotoUri(uri);
    setImgError(false);
    setUploadingPhoto(true);

    try {
      const response = await fetch(`${API_BASE}/profile_photo.php`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          Authorization: `Bearer ${user.token || ''}`,
        },
        body: JSON.stringify({
          id: user.id,
          role: user.role || 'guru',
          foto_base64: asset.base64,
        }),
      });

      const rawText = await response.text();
      let res;
      try {
        res = JSON.parse(rawText);
      } catch (parseErr) {
        throw new Error(
          `HTTP ${response.status}: ${rawText.replace(/<[^>]*>/g, '').slice(0, 120)}`
        );
      }

      if (res.success) {
        const newFileName = res.data?.foto || res.foto;
        if (newFileName) {
          setServerFotoName(newFileName);
          if (typeof updateUser === 'function') {
            await updateUser({ ...user, foto: newFileName });
          }
        }
        if (typeof changePhoto === 'function' && newFileName) {
          try {
            await changePhoto(newFileName);
          } catch (_) { }
        }
        setLocalPhotoUri(null);
        setCacheBuster(String(Date.now()));
        showFeedback('success', 'Foto profil berhasil diperbarui.');
      } else {
        setLocalPhotoUri(prevLocalUri);
        showFeedback('error', res.message || 'Gagal mengganti foto profil.');
      }
    } catch (e) {
      setLocalPhotoUri(prevLocalUri);
      showFeedback('error', e?.message || 'Tidak dapat terhubung ke server.');
    } finally {
      setUploadingPhoto(false);
    }
  };

  // ── Ganti password ──
  const closePasswordModal = () => {
    if (saving) return;
    setPasswordModal(false);
    setModalError('');
    setOldPass('');
    setNewPass('');
    setConfirmPass('');
    setShowOld(false);
    setShowNew(false);
    setShowConfirm(false);
  };

  const handleSavePassword = async () => {
    setModalError('');

    if (!oldPass || !newPass || !confirmPass) {
      setModalError('Semua kolom wajib diisi.');
      return;
    }
    if (newPass.length < 6) {
      setModalError('Password baru minimal 6 karakter.');
      return;
    }
    if (newPass !== confirmPass) {
      setModalError('Konfirmasi password tidak cocok.');
      return;
    }
    if (oldPass === newPass) {
      setModalError('Password baru tidak boleh sama dengan password lama.');
      return;
    }

    setSaving(true);
    try {
      const response = await fetch(`${API_BASE}/change_password.php`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          Authorization: `Bearer ${user.token || ''}`,
        },
        body: JSON.stringify({
          id: user.id,
          role: user.role || 'guru',
          old_password: oldPass,
          new_password: newPass,
          confirm_password: confirmPass,
        }),
      });

      const rawText = await response.text();
      let res;
      try {
        res = JSON.parse(rawText);
      } catch (_) {
        throw new Error(
          `HTTP ${response.status}: ${rawText.replace(/<[^>]*>/g, '').slice(0, 120)}`
        );
      }

      if (res?.success) {
        closePasswordModal();
        showFeedback('success', res.message || 'Password berhasil diubah.');
      } else {
        setModalError(res?.message || 'Gagal mengubah password.');
      }
    } catch (e) {
      setModalError(e?.message || 'Tidak dapat terhubung ke server.');
    } finally {
      setSaving(false);
    }
  };

  // ── Logout ──
  const doLogout = async () => {
    try {
      await logout();
    } catch (e) {
      showFeedback('error', 'Gagal logout. Coba lagi.');
    }
  };

  const handleLogout = () => {
    if (Platform.OS === 'web') {
      // eslint-disable-next-line no-alert
      if (window.confirm('Yakin ingin keluar dari akun ini?')) {
        doLogout();
      }
    } else {
      Alert.alert('Logout', 'Yakin ingin keluar dari akun ini?', [
        { text: 'Batal', style: 'cancel' },
        {
          text: 'Logout',
          style: 'destructive',
          onPress: doLogout,
        },
      ]);
    }
  };

  const InfoRow = ({ icon, label, value }) => (
    <View style={styles.infoRow}>
      <View style={styles.infoIcon}>
        <Ionicons name={icon} size={18} color={SKY.mid} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.infoLabel}>{label}</Text>
        <Text style={styles.infoValue}>{value}</Text>
      </View>
    </View>
  );

  const MenuItem = ({ icon, label, onPress, danger }) => (
    <TouchableOpacity
      style={styles.menuItem}
      activeOpacity={0.7}
      onPress={onPress}
    >
      <View
        style={[styles.menuIcon, danger && { backgroundColor: '#FEE2E2' }]}
      >
        <Ionicons
          name={icon}
          size={20}
          color={danger ? '#EF4444' : SKY.mid}
        />
      </View>
      <Text style={[styles.menuLabel, danger && { color: '#EF4444' }]}>
        {label}
      </Text>
      <Ionicons
        name="chevron-forward"
        size={20}
        color={danger ? '#EF4444' : '#B0BEC5'}
      />
    </TouchableOpacity>
  );

  const hasValidPhoto = Boolean(activePhotoUri && !imgError);

  return (
    <View style={styles.root}>
      <StatusBar
        translucent
        backgroundColor="transparent"
        barStyle="light-content"
      />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        bounces={false}
      >
        {/* ── Header Gradasi ── */}
        <LinearGradient
          colors={[SKY.mid, SKY.deep, SKY.light]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.header}
        >
          <View style={styles.avatarSection}>
            <View style={styles.avatarWrap}>
              {/* Klik foto profil untuk membuka preview */}
              <TouchableOpacity
                style={styles.avatarTouch}
                activeOpacity={0.85}
                onPress={() => {
                  if (hasValidPhoto) {
                    setPreviewModal(true);
                  } else {
                    handlePickImage();
                  }
                }}
                disabled={uploadingPhoto}
              >
                {hasValidPhoto ? (
                  <Image
                    source={{ uri: activePhotoUri }}
                    style={styles.avatarImg}
                    onError={() => setImgError(true)}
                  />
                ) : (
                  <View style={styles.avatarPlaceholder}>
                    <Ionicons name="person" size={46} color={SKY.mid} />
                  </View>
                )}

                {/* ✅ Di dalam avatarTouch agar presisi di tengah lingkaran pada Android */}
                {uploadingPhoto && (
                  <View style={styles.avatarLoadingOverlay}>
                    <ActivityIndicator size="small" color="#fff" />
                  </View>
                )}
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.cameraBtn}
                activeOpacity={0.8}
                onPress={handlePickImage}
                disabled={uploadingPhoto}
              >
                <Ionicons name="camera" size={16} color="#fff" />
              </TouchableOpacity>
            </View>
            <Text style={styles.avatarName}>{user.nama || '-'}</Text>
            <Text style={styles.avatarRole}>{roleLabel}</Text>
          </View>
        </LinearGradient>

        {/* ── Feedback inline ── */}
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
                feedback.type === 'success'
                  ? 'checkmark-circle'
                  : 'alert-circle'
              }
              size={18}
              color={feedback.type === 'success' ? '#15803D' : '#B91C1C'}
            />
            <Text
              style={[
                styles.feedbackText,
                {
                  color: feedback.type === 'success' ? '#15803D' : '#B91C1C',
                },
              ]}
            >
              {feedback.message}
            </Text>
          </View>
        )}

        {/* ── Kartu Info ── */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Informasi Akun</Text>
          {(user.role === 'guru' || user.role === 'kepsek') && (
            <InfoRow
              icon="mail-outline"
              label="Email"
              value={user.email || '-'}
            />
          )}
          {user.role === 'siswa' && (
            <InfoRow
              icon="id-card-outline"
              label="Nisn"
              value={user.nis || '-'}
            />
          )}
          <InfoRow icon="person-outline" label="Nama" value={user.nama || '-'} />
          <InfoRow
            icon="shield-checkmark-outline"
            label="Level"
            value={roleLabel}
          />
        </View>

        {user.role === 'guru' && (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Buku Nilai</Text>
            <MenuItem
              icon="people-outline"
              label="Pilih Kelas"
              onPress={() => setBukuNilaiModal(true)}
            />
          </View>
        )}

        {/* {user.role === 'siswa' && (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Akademik & Presensi</Text>
              <MenuItem
                icon="stats-chart-outline"
                label="Lihat Nilai & Riwayat Presensi"
                onPress={() => setNilaiSiswaModal(true)}
              />
            </View>
          )} */}

        {/* ── Menu Pengaturan ── */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Pengaturan</Text>
          <MenuItem
            icon="camera-outline"
            label="Ganti Foto Profil"
            onPress={handlePickImage}
          />
          <MenuItem
            icon="key-outline"
            label="Ganti Password"
            onPress={() => setPasswordModal(true)}
          />
          <MenuItem
            icon="log-out-outline"
            label="Logout"
            danger
            onPress={handleLogout}
          />
        </View>

        <Text style={styles.version}>Versi Aplikasi 1.0.0 @EkoSaputra</Text>
      </ScrollView>

      {/* ── Modal Preview Foto Profil ── */}
      <Modal
        visible={previewModal}
        transparent
        animationType="fade"
        onRequestClose={() => setPreviewModal(false)}
      >
        <View style={styles.previewOverlay}>
          {/* Header Modal Preview */}
          <View style={styles.previewHeader}>
            <TouchableOpacity
              style={styles.previewCloseBtn}
              onPress={() => setPreviewModal(false)}
            >
              <Ionicons name="close" size={24} color="#fff" />
            </TouchableOpacity>
            <Text style={styles.previewTitle} numberOfLines={1}>
              {user.nama || 'Foto Profil'}
            </Text>
            <TouchableOpacity
              style={styles.previewEditBtn}
              onPress={handlePickImage}
            >
              <Ionicons name="camera-outline" size={20} color="#fff" />
              <Text style={styles.previewEditText}>Ganti</Text>
            </TouchableOpacity>
          </View>

          {/* Area Gambar */}
          <Pressable
            style={styles.previewBody}
            onPress={() => setPreviewModal(false)}
          >
            <Pressable onPress={() => { }}>
              {hasValidPhoto ? (
                <Image
                  source={{ uri: activePhotoUri }}
                  style={styles.previewImage}
                  resizeMode="contain"
                />
              ) : null}
            </Pressable>
          </Pressable>
        </View>
      </Modal>

      {/* ── Modal Ganti Password ── */}
      <Modal
        visible={passwordModal}
        transparent
        animationType="fade"
        onRequestClose={closePasswordModal}
      >
        <Pressable style={styles.modalOverlay} onPress={closePasswordModal}>
          <Pressable style={styles.modalCard} onPress={() => { }}>
            <Text style={styles.modalTitle}>Ganti Password</Text>

            {modalError ? (
              <View style={styles.modalErrorBox}>
                <Ionicons name="alert-circle" size={16} color="#B91C1C" />
                <Text style={styles.modalErrorText}>{modalError}</Text>
              </View>
            ) : null}

            <Text style={styles.inputLabel}>Password Lama</Text>
            <View style={styles.inputWrap}>
              <Ionicons
                name="lock-closed-outline"
                size={18}
                color="#8A98A5"
              />
              <TextInput
                style={styles.input}
                placeholder="Masukkan password lama"
                placeholderTextColor="#B0BEC5"
                secureTextEntry={!showOld}
                value={oldPass}
                onChangeText={setOldPass}
              />
              <TouchableOpacity onPress={() => setShowOld(!showOld)}>
                <Ionicons
                  name={showOld ? 'eye-off-outline' : 'eye-outline'}
                  size={18}
                  color="#8A98A5"
                />
              </TouchableOpacity>
            </View>

            <Text style={styles.inputLabel}>Password Baru</Text>
            <View style={styles.inputWrap}>
              <Ionicons
                name="lock-open-outline"
                size={18}
                color="#8A98A5"
              />
              <TextInput
                style={styles.input}
                placeholder="Minimal 6 karakter"
                placeholderTextColor="#B0BEC5"
                secureTextEntry={!showNew}
                value={newPass}
                onChangeText={setNewPass}
              />
              <TouchableOpacity onPress={() => setShowNew(!showNew)}>
                <Ionicons
                  name={showNew ? 'eye-off-outline' : 'eye-outline'}
                  size={18}
                  color="#8A98A5"
                />
              </TouchableOpacity>
            </View>

            <Text style={styles.inputLabel}>Konfirmasi Password Baru</Text>
            <View style={styles.inputWrap}>
              <Ionicons
                name="shield-checkmark-outline"
                size={18}
                color="#8A98A5"
              />
              <TextInput
                style={styles.input}
                placeholder="Ulangi password baru"
                placeholderTextColor="#B0BEC5"
                secureTextEntry={!showConfirm}
                value={confirmPass}
                onChangeText={setConfirmPass}
              />
              <TouchableOpacity
                onPress={() => setShowConfirm(!showConfirm)}
              >
                <Ionicons
                  name={showConfirm ? 'eye-off-outline' : 'eye-outline'}
                  size={18}
                  color="#8A98A5"
                />
              </TouchableOpacity>
            </View>

            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.modalCancel}
                onPress={closePasswordModal}
                disabled={saving}
              >
                <Text style={styles.modalCancelText}>Batal</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.modalSaveWrap}
                activeOpacity={0.85}
                onPress={handleSavePassword}
                disabled={saving}
              >
                <LinearGradient
                  colors={[SKY.mid, SKY.deep]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.modalSave}
                >
                  {saving ? (
                    <ActivityIndicator color="#fff" />
                  ) : (
                    <Text style={styles.modalSaveText}>Simpan</Text>
                  )}
                </LinearGradient>
              </TouchableOpacity>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      <Modal
        visible={bukuNilaiModal}
        animationType="slide"
        onRequestClose={() => setBukuNilaiModal(false)}
      >
        <BukuNilaiScreen onClose={() => setBukuNilaiModal(false)} />
      </Modal>

      {/* <Modal
        visible={nilaiSiswaModal}
        animationType="slide"
        onRequestClose={() => setNilaiSiswaModal(false)}
      >
        <NilaiSiswaScreen onClose={() => setNilaiSiswaModal(false)} />
      </Modal> */}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#F5FBFF' },
  scrollContent: { paddingBottom: 120 },

  emptyRoot: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#F5FBFF',
    paddingHorizontal: 24,
  },
  emptyText: {
    fontSize: 16,
    fontWeight: '700',
    color: SKY.navy,
    marginTop: 12,
  },
  emptySub: {
    fontSize: 13,
    color: '#8A98A5',
    marginTop: 4,
  },

  header: {
    paddingTop: TOP_PADDING,
    paddingBottom: 32,
    paddingHorizontal: 20,
    borderBottomLeftRadius: 32,
    borderBottomRightRadius: 32,
    alignItems: 'center',
  },
  headerTitle: {
    color: '#fff',
    fontSize: 20,
    fontWeight: '800',
    marginBottom: 20,
  },
  avatarSection: { alignItems: 'center' },
  avatarWrap: {
    width: 100,
    height: 100,
    borderRadius: 50,
    borderWidth: 4,
    borderColor: 'rgba(255,255,255,0.5)',
    marginBottom: 12,
    position: 'relative',
  },
  avatarTouch: {
    flex: 1,
    width: '100%',
    height: '100%',
    borderRadius: 46,
    overflow: 'hidden',
  },
  avatarImg: {
    width: '100%',
    height: '100%',
    borderRadius: 46,
    backgroundColor: '#E2E8F0',
  },
  avatarPlaceholder: {
    flex: 1,
    width: '100%',
    height: '100%',
    borderRadius: 46,
    backgroundColor: '#fff',
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarLoadingOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 46,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  cameraBtn: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: SKY.navy,
    borderWidth: 2,
    borderColor: '#fff',
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarName: {
    color: '#fff',
    fontSize: 20,
    fontWeight: '800',
    marginBottom: 2,
    textAlign: 'center',
  },
  avatarRole: {
    color: 'rgba(255,255,255,0.9)',
    fontSize: 13,
  },

  feedbackBox: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 16,
    marginTop: 16,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderLeftWidth: 3,
  },
  feedbackSuccess: {
    backgroundColor: '#DCFCE7',
    borderLeftColor: '#22C55E',
  },
  feedbackError: {
    backgroundColor: '#FEE2E2',
    borderLeftColor: '#EF4444',
  },
  feedbackText: {
    flex: 1,
    marginLeft: 8,
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 18,
  },

  card: {
    backgroundColor: '#fff',
    marginHorizontal: 16,
    marginTop: 16,
    borderRadius: 20,
    padding: 16,
    shadowColor: SKY.mid,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 3,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: SKY.navy,
    marginBottom: 12,
  },

  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F0F4F8',
  },
  infoIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#EAF7FF',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  infoLabel: { fontSize: 11, color: '#8A98A5', marginBottom: 2 },
  infoValue: { fontSize: 14, fontWeight: '600', color: SKY.navy },

  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F0F4F8',
  },
  menuIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#EAF7FF',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  menuLabel: {
    flex: 1,
    fontSize: 14,
    fontWeight: '600',
    color: SKY.navy,
  },

  version: {
    textAlign: 'center',
    fontSize: 12,
    color: '#B0BEC5',
    marginTop: 20,
  },

  /* ── Style Modal Preview Foto ── */
  previewOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.92)',
  },
  previewHeader: {
    paddingTop: TOP_PADDING,
    paddingHorizontal: 16,
    paddingBottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  previewCloseBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.15)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  previewTitle: {
    flex: 1,
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
    textAlign: 'center',
    marginHorizontal: 12,
  },
  previewEditBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.15)',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
  },
  previewEditText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '600',
    marginLeft: 6,
  },
  previewBody: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  previewImage: {
    width: 320,
    height: 320,
    borderRadius: 16,
    backgroundColor: '#1E293B',
  },

  /* ── Style Modal Ganti Password ── */
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  modalCard: {
    backgroundColor: '#fff',
    borderRadius: 22,
    padding: 20,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: SKY.navy,
    marginBottom: 16,
    textAlign: 'center',
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#6B7A88',
    marginBottom: 6,
    marginTop: 8,
  },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F5FBFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E1E8EE',
    paddingHorizontal: 12,
    height: 48,
  },
  input: { flex: 1, marginLeft: 8, fontSize: 14, color: SKY.navy },
  modalActions: { flexDirection: 'row', marginTop: 20 },
  modalCancel: {
    flex: 1,
    height: 48,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#E1E8EE',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 8,
  },
  modalCancelText: { fontSize: 14, fontWeight: '700', color: '#6B7A88' },
  modalSaveWrap: {
    flex: 1,
    borderRadius: 12,
    overflow: 'hidden',
    marginLeft: 8,
  },
  modalSave: { height: 48, justifyContent: 'center', alignItems: 'center' },
  modalSaveText: { fontSize: 14, fontWeight: '700', color: '#fff' },
  modalErrorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FEE2E2',
    borderLeftWidth: 3,
    borderLeftColor: '#EF4444',
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 8,
    marginBottom: 8,
  },
  modalErrorText: {
    flex: 1,
    marginLeft: 6,
    fontSize: 12,
    fontWeight: '600',
    color: '#B91C1C',
  },
});