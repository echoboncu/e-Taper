// src/context/AuthContext.js
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { Platform } from 'react-native';

const AuthContext = createContext(null);

const STORAGE_KEYS = ['user', 'auth_user', 'userData', 'guru', '@user'];
const EAS_PROJECT_ID = '15921c8f-134f-4f14-8c16-e5de772be13c';

// Konfigurasi agar notifikasi tetap muncul saat aplikasi terbuka (foreground)
if (Platform.OS !== 'web' && typeof Notifications.setNotificationHandler === 'function') {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowAlert: true,
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: true,
    }),
  });
}

// Fungsi mengambil Expo Push Token dan mengirimkannya ke backend
async function syncStudentPushToken(userData) {
  try {
    if (Platform.OS === 'web') return;
    if (!userData || !userData.token) return;

    const normalizedRole = String(userData.role || userData.level || 'guru').toLowerCase();
    if (!['siswa', 'guru', 'walikelas', 'wali_kelas', 'kepsek'].includes(normalizedRole)) {
      return;
    }

    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'Notifikasi Akademik',
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#4FACFE',
      });
    }

    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;
    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }

    if (finalStatus !== 'granted') {
      console.log('[PushToken] Izin notifikasi tidak diberikan oleh pengguna.');
      return;
    }

    const projectId =
      Constants?.expoConfig?.extra?.eas?.projectId ??
      Constants?.easConfig?.projectId ??
      EAS_PROJECT_ID;

    const tokenData = await Notifications.getExpoPushTokenAsync({ projectId });
    const expoPushToken = tokenData?.data;
    if (!expoPushToken) return;

    console.log('[PushToken] Berhasil mendapatkan token:', expoPushToken);

    const primaryId =
      normalizedRole === 'siswa'
        ? Number(userData.id_siswa || userData.id || 0)
        : Number(userData.id_guru || userData.id_user || userData.id || 0);

    if (!primaryId) return;

    const response = await fetch('https://taper-presensi.my.id/api/siswa_portal.php', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${userData.token}`,
        'User-Agent': 'Mozilla/5.0',
      },
      body: JSON.stringify({
        action: 'save_push_token',
        user_id: primaryId,
        id_siswa: normalizedRole === 'siswa' ? primaryId : 0,
        role: normalizedRole,
        expo_token: expoPushToken,
      }),
    });

    const resultText = await response.text();
    console.log('[PushToken] Respon server:', response.status, resultText);
  } catch (err) {
    console.log('[PushToken] Gagal sinkronisasi token:', err?.message || err);
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [isAuthReady, setIsAuthReady] = useState(false);

  const clearAllStorage = useCallback(async () => {
    for (const key of STORAGE_KEYS) {
      try {
        if (Platform.OS === 'web') {
          window.localStorage.removeItem(key);
        } else {
          await AsyncStorage.removeItem(key);
        }
      } catch (_) {}
    }
  }, []);

  const logout = useCallback(async () => {
    setUser(null);
    await clearAllStorage();
  }, [clearAllStorage]);

  useEffect(() => {
    const restoreSession = async () => {
      try {
        let foundUser = null;
        for (const key of STORAGE_KEYS) {
          const raw =
            Platform.OS === 'web'
              ? window.localStorage.getItem(key)
              : await AsyncStorage.getItem(key);
          if (raw) {
            const parsed = JSON.parse(raw);
            const uid = parsed?.id || parsed?.id_guru || parsed?.id_siswa || parsed?.id_kepsek;
            if (parsed && uid) {
              foundUser = parsed;
              break;
            }
          }
        }

        if (foundUser) {
          setUser(foundUser);
          syncStudentPushToken(foundUser);
        } else {
          await clearAllStorage();
          setUser(null);
        }
      } catch (_) {
        await clearAllStorage();
        setUser(null);
      } finally {
        setIsAuthReady(true);
      }
    };

    restoreSession();
  }, [clearAllStorage]);

  const login = async (identifier, password, level = 'guru') => {
    try {
      const payload = {
        username: identifier,
        password: password,
        role: level,
        level: level,
      };
      if (level === 'siswa') payload.nis = identifier;
      else payload.nip = identifier;

      const res = await fetch('https://taper-presensi.my.id/api/login.php', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify(payload),
      });

      const raw = await res.text();
      let json;
      try {
        json = JSON.parse(raw);
      } catch (_) {
        return {
          success: false,
          message: 'Respon server tidak valid, silakan coba lagi.',
        };
      }

      if (json.success && json.data) {
        const userData = {
          ...json.data,
          role: json.data.role || level,
        };
        const serialized = JSON.stringify(userData);
        if (Platform.OS === 'web') {
          window.localStorage.setItem('user', serialized);
        } else {
          await AsyncStorage.setItem('user', serialized);
        }
        setUser(userData);

        // Kirim Expo Push Token ke server saat login berhasil
        syncStudentPushToken(userData);

        return { success: true, data: userData };
      }

      return {
        success: false,
        message: json.message || 'Username/NIS atau password salah.',
      };
    } catch (e) {
      return {
        success: false,
        message: 'Tidak dapat terhubung ke server.',
      };
    }
  };

  return (
    <AuthContext.Provider value={{ user, isAuthReady, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
export default function IgnoreRoute() { return null; }