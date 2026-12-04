// src/screens/LoginScreen.js
import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  StatusBar,
  Platform,
  KeyboardAvoidingView,
  ScrollView,
  ActivityIndicator,
} from 'react-native';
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
  Platform.OS === 'android' ? (StatusBar.currentHeight || 24) + 12 : 30;

const LEVEL_LIST = [
  {
    key: 'guru',
    label: 'Guru',
    icon: 'school',
    desc: 'Presensi & jadwal mengajar',
    idLabel: 'Username',
    idPlaceholder: 'Masukkan username guru',
    idIcon: 'person-outline',
    keyboardType: 'default',
    autoCapitalize: 'none',
  },
  {
    key: 'siswa',
    label: 'Siswa',
    icon: 'people',
    desc: 'Lihat rekap kehadiran',
    idLabel: 'NIS / NISN',
    idPlaceholder: 'Masukkan NIS atau NISN',
    idIcon: 'id-card-outline',
    keyboardType: 'numeric',
    autoCapitalize: 'none',
  },
  {
    key: 'kepsek',
    label: 'Kepala Sekolah',
    icon: 'ribbon',
    desc: 'Monitoring seluruh kelas',
    idLabel: 'Username',
    idPlaceholder: 'Masukkan username kepala sekolah',
    idIcon: 'person-outline',
    keyboardType: 'default',
    autoCapitalize: 'none',
  },
];

const DEMO_ACCOUNTS = {
  guru: { id: 'ahmad.pratama', password: '123456' },
  siswa: { id: '2210001', password: '123456' },
  kepsek: { id: 'budi.wijaya', password: '123456' },
};

export default function LoginScreen({ navigation }) {
  const { login } = useAuth();

  const [level, setLevel] = useState('guru');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);

  // ✅ Error per field: { identifier: string, password: string }
  const [errors, setErrors] = useState({ identifier: '', password: '' });
  // ✅ Pesan sukses
  const [successMsg, setSuccessMsg] = useState('');

  const levelInfo = LEVEL_LIST.find((l) => l.key === level);
  const demo = DEMO_ACCOUNTS[level];

  // Reset saat level berubah
  useEffect(() => {
    setIdentifier('');
    setPassword('');
    setShowPass(false);
    setErrors({ identifier: '', password: '' });
    setSuccessMsg('');
  }, [level]);

  const handleLogin = async () => {
  const trimmedId = identifier.trim();
  const trimmedPass = password.trim();

  // ── Validasi per field ──
  const newErrors = { identifier: '', password: '' };
  let hasError = false;

  if (!trimmedId) {
    newErrors.identifier = `${levelInfo.idLabel} wajib diisi.`;
    hasError = true;
  }
  if (!trimmedPass) {
    newErrors.password = 'Password wajib diisi.';
    hasError = true;
  }

  if (hasError) {
    setErrors(newErrors);
    setSuccessMsg('');
    return;
  }

  setErrors({ identifier: '', password: '' });
  setSuccessMsg('');
  setLoading(true);

  try {
    const result = await Promise.resolve(
      login(trimmedId, trimmedPass, level)
    );

    if (!result.success) {
      const msg = result.message || 'Username/NIS atau password salah.';
      const lowerMsg = msg.toLowerCase();

      // ✅ Deteksi field mana yang error dari pesan server
      const isIdError =
        lowerMsg.includes('tidak ditemukan') ||
        lowerMsg.includes('username') ||
        lowerMsg.includes('nis') ||
        lowerMsg.includes('pengguna');

      const isPassError =
        lowerMsg.includes('password') ||
        lowerMsg.includes('kata sandi') ||
        lowerMsg.includes('sandi');

      let newErr = { identifier: '', password: '' };

      if (isPassError && !isIdError) {
        // Hanya password yang salah → tampil di password saja
        newErr.password = msg;
      } else if (isIdError && !isPassError) {
        // Hanya identifier yang salah → tampil di identifier saja
        newErr.identifier = msg;
      } else {
        // Pesan generik / tidak bisa dipastikan → keduanya
        newErr = { identifier: msg, password: msg };
      }

      setErrors(newErr);
    } else {
      setSuccessMsg(`Login berhasil. Selamat datang, ${levelInfo.label}!`);
    }
  } catch (e) {
    const msg = 'Terjadi kesalahan. Coba lagi.';
    setErrors({ identifier: msg, password: msg });
  } finally {
    setLoading(false);
  }
};

  return (
    <View style={styles.root}>
      <StatusBar
        translucent
        backgroundColor="transparent"
        barStyle="light-content"
      />

      <LinearGradient
        colors={[SKY.mid, SKY.deep]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.header}
      >
        <Text style={styles.headerTitle}>Selamat Datang</Text>
        <Text style={styles.headerSub}>Pilih level dan masuk ke akunmu</Text>
      </LinearGradient>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.formContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.card}>
            {/* ── Pilih level ── */}
            <Text style={styles.cardTitle}>Masuk Sebagai</Text>

            <View style={styles.levelRow}>
              {LEVEL_LIST.map((item) => {
                const active = level === item.key;
                return (
                  <TouchableOpacity
                    key={item.key}
                    style={[styles.levelCard, active && styles.levelCardActive]}
                    activeOpacity={0.8}
                    onPress={() => setLevel(item.key)}
                    disabled={loading}
                  >
                    <View
                      style={[
                        styles.levelIconWrap,
                        active && styles.levelIconWrapActive,
                      ]}
                    >
                      <Ionicons
                        name={item.icon}
                        size={20}
                        color={active ? '#fff' : SKY.mid}
                      />
                    </View>
                    <Text
                      style={[
                        styles.levelLabel,
                        active && styles.levelLabelActive,
                      ]}
                      numberOfLines={1}
                    >
                      {item.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={styles.levelDesc}>{levelInfo.desc}</Text>

            {/* ── Field Identifier ── */}
            <Text style={styles.inputLabel}>{levelInfo.idLabel}</Text>
            <View
              style={[
                styles.inputWrap,
                errors.identifier && styles.inputWrapError,
              ]}
            >
              <Ionicons
                name={levelInfo.idIcon}
                size={18}
                color={errors.identifier ? '#EF4444' : '#8A98A5'}
              />
              <TextInput
                style={styles.input}
                placeholder={levelInfo.idPlaceholder}
                placeholderTextColor="#B0BEC5"
                keyboardType={levelInfo.keyboardType}
                autoCapitalize={levelInfo.autoCapitalize}
                autoCorrect={false}
                value={identifier}
                onChangeText={(text) => {
                  setIdentifier(text);
                  if (errors.identifier) {
                    setErrors((e) => ({ ...e, identifier: '' }));
                  }
                  if (successMsg) setSuccessMsg('');
                }}
                returnKeyType="next"
                editable={!loading}
              />
            </View>

            {/* ✅ Pesan error di bawah input identifier */}
            {errors.identifier ? (
              <View style={styles.errorRow}>
                <Ionicons
                  name="alert-circle"
                  size={14}
                  color="#EF4444"
                />
                <Text style={styles.errorText}>{errors.identifier}</Text>
              </View>
            ) : null}

            {/* ── Field Password ── */}
            <Text style={styles.inputLabel}>Password</Text>
            <View
              style={[
                styles.inputWrap,
                errors.password && styles.inputWrapError,
              ]}
            >
              <Ionicons
                name="lock-closed-outline"
                size={18}
                color={errors.password ? '#EF4444' : '#8A98A5'}
              />
              <TextInput
                style={styles.input}
                placeholder="Masukkan password"
                placeholderTextColor="#B0BEC5"
                secureTextEntry={!showPass}
                autoCorrect={false}
                value={password}
                onChangeText={(text) => {
                  setPassword(text);
                  if (errors.password) {
                    setErrors((e) => ({ ...e, password: '' }));
                  }
                  if (successMsg) setSuccessMsg('');
                }}
                returnKeyType="go"
                onSubmitEditing={handleLogin}
                editable={!loading}
              />
              <TouchableOpacity onPress={() => setShowPass(!showPass)}>
                <Ionicons
                  name={showPass ? 'eye-off-outline' : 'eye-outline'}
                  size={18}
                  color="#8A98A5"
                />
              </TouchableOpacity>
            </View>

            {/* ✅ Pesan error di bawah input password */}
            {errors.password ? (
              <View style={styles.errorRow}>
                <Ionicons
                  name="alert-circle"
                  size={14}
                  color="#EF4444"
                />
                <Text style={styles.errorText}>{errors.password}</Text>
              </View>
            ) : null}

            {/* ✅ Pesan sukses */}
            {successMsg ? (
              <View style={styles.successRow}>
                <Ionicons
                  name="checkmark-circle"
                  size={16}
                  color="#22C55E"
                />
                <Text style={styles.successText}>{successMsg}</Text>
              </View>
            ) : null}

            {/* ── Tombol Login ── */}
            <TouchableOpacity
              style={[styles.loginBtn, loading && styles.loginBtnDisabled]}
              activeOpacity={0.85}
              onPress={handleLogin}
              disabled={loading}
            >
              <LinearGradient
                colors={
                  loading ? ['#B0BEC5', '#90A4AE'] : [SKY.mid, SKY.deep]
                }
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.loginGradient}
              >
                {loading ? (
                  <>
                    <ActivityIndicator color="#fff" size="small" />
                    <Text style={styles.loginText}>Memproses...</Text>
                  </>
                ) : (
                  <>
                    <Ionicons
                      name="log-in-outline"
                      size={20}
                      color="#fff"
                    />
                    <Text style={styles.loginText}>Masuk</Text>
                  </>
                )}
              </LinearGradient>
            </TouchableOpacity>

          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#F5FBFF' },

  header: {
    paddingTop: TOP_PADDING,
    paddingBottom: 30,
    paddingHorizontal: 24,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
    alignItems: 'center',
    marginBottom: 10,
  },
  headerTitle: {
    color: '#fff',
    fontSize: 22,
    fontWeight: '800',
    marginBottom: 4,
  },
  headerSub: { color: 'rgba(255,255,255,0.9)', fontSize: 13 },

  formContent: {
    paddingHorizontal: 20,
    paddingTop: 0,
    paddingBottom: 40,
    flexGrow: 1,
  },
  card: {
    backgroundColor: '#fff',
    borderRadius: 24,
    padding: 20,
    shadowColor: SKY.mid,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.12,
    shadowRadius: 16,
    elevation: 6,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: SKY.navy,
    marginBottom: 14,
    textAlign: 'center',
  },

  levelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  levelCard: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 12,
    marginHorizontal: 4,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#E1E8EE',
    backgroundColor: '#FAFCFE',
  },
  levelCardActive: {
    borderColor: SKY.mid,
    backgroundColor: '#EAF7FF',
  },
  levelIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#EAF7FF',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 6,
  },
  levelIconWrapActive: { backgroundColor: SKY.mid },
  levelLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#6B7A88',
    textAlign: 'center',
  },
  levelLabelActive: { color: SKY.navy },
  levelDesc: {
    fontSize: 11,
    color: '#8A98A5',
    textAlign: 'center',
    marginBottom: 12,
    fontStyle: 'italic',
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
    height: 50,
  },
  inputWrapError: {
    borderColor: '#EF4444',
    backgroundColor: '#FEF2F2',
  },
  input: { flex: 1, marginLeft: 8, fontSize: 14, color: SKY.navy },

  // ✅ Error di bawah input
  errorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 6,
    paddingLeft: 2,
  },
  errorText: {
    flex: 1,
    marginLeft: 4,
    fontSize: 12,
    fontWeight: '600',
    color: '#EF4444',
  },

  // ✅ Sukses
  successRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#DCFCE7',
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 10,
    marginTop: 12,
  },
  successText: {
    flex: 1,
    marginLeft: 6,
    fontSize: 12,
    fontWeight: '600',
    color: '#15803D',
  },

  loginBtn: {
    borderRadius: 14,
    overflow: 'hidden',
    marginTop: 20,
    shadowColor: SKY.mid,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 10,
    elevation: 6,
  },
  loginBtnDisabled: {
    shadowOpacity: 0.1,
    elevation: 0,
  },
  loginGradient: {
    flexDirection: 'row',
    paddingVertical: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loginText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
    marginLeft: 8,
  },

  demoBox: {
    flexDirection: 'row',
    backgroundColor: '#EAF7FF',
    borderRadius: 12,
    padding: 12,
    marginTop: 16,
    borderLeftWidth: 3,
    borderLeftColor: SKY.mid,
  },
  demoTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: SKY.navy,
    marginBottom: 2,
  },
  demoText: { fontSize: 11, color: '#3B5B73' },
});