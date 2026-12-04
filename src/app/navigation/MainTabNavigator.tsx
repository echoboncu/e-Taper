// src/navigation/MainTabNavigator.js
import { Ionicons } from '@expo/vector-icons';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { useNavigation } from '@react-navigation/native';
import Constants from 'expo-constants';
import * as NavigationBar from 'expo-navigation-bar';
import * as Notifications from 'expo-notifications';
import { useCallback, useEffect, useRef } from 'react';
import { AppState, Platform, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../context/AuthContext';
import HomeScreen from '../screens/HomeScreen';
import JadwalScreen from '../screens/JadwalScreen';
import KepsekKbmScreen from '../screens/KepsekKbmScreen';
import KepsekKedisiplinanGuruScreen from '../screens/KepsekKedisiplinanGuruScreen';
import KepsekKehadiranSiswaScreen from '../screens/KepsekKehadiranSiswaScreen';
import KepsekPeringatanDiniScreen from '../screens/KepsekPeringatanDiniScreen';
import NilaiSiswaScreen from '../screens/NilaiSiswaScreen';
import PresensiScreen from '../screens/PresensiScreen';
import ProfileScreen from '../screens/ProfileScreen';
import RekapAbsenScreen from '../screens/RekapAbsenScreen';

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

const Tab = createBottomTabNavigator();
const SKY_MID = '#4FACFE';
const INACTIVE = '#9AA5B1';
const API_BASE = 'https://taper-presensi.my.id/api';

function TabIcon({ name, nameOutline, focused }) {
  return (
    <View style={[styles.iconWrap, focused && styles.iconWrapActive]}>
      <Ionicons
        name={focused ? name : nameOutline}
        size={22}
        color={focused ? '#fff' : INACTIVE}
      />
    </View>
  );
}

export default function MainTabNavigator() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const { user } = useAuth();
  const lastHandledResponseIdRef = useRef(null);

  const rawRole = (user?.role || user?.level || 'guru').toLowerCase();
  const isSiswa = rawRole === 'siswa';
  const isKepsek = rawRole === 'kepsek';
  const normalizedRole = isSiswa ? 'siswa' : isKepsek ? 'kepsek' : 'guru';

  const activeUserId = isSiswa
    ? user?.id_siswa || user?.id
    : user?.id_guru || user?.id;

  const registerDeviceToken = useCallback(async () => {
    if (Platform.OS === 'web' || !activeUserId) return;
    try {
      if (Platform.OS === 'android') {
        await Notifications.setNotificationChannelAsync('default', {
          name: 'Default',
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
      if (finalStatus !== 'granted') return;

      const projectId =
        Constants?.expoConfig?.extra?.eas?.projectId ||
        Constants?.easConfig?.projectId;

      let tokenRes = null;
      if (projectId) {
        try {
          tokenRes = await Notifications.getExpoPushTokenAsync({ projectId });
        } catch (_) {
          tokenRes = await Notifications.getExpoPushTokenAsync();
        }
      } else {
        tokenRes = await Notifications.getExpoPushTokenAsync();
      }

      const expoToken = tokenRes?.data;
      if (!expoToken) return;

      await fetch(`${API_BASE}/siswa_portal.php?action=save_push_token`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          ...(user?.token ? { Authorization: `Bearer ${user.token}` } : {}),
        },
        body: JSON.stringify({
          action: 'save_push_token',
          user_id: Number(activeUserId),
          id_guru: Number(user?.id_guru || user?.id || 0),
          role: normalizedRole,
          expo_token: expoToken,
        }),
      });
    } catch (_) {}
  }, [activeUserId, normalizedRole, user?.id, user?.id_guru, user?.token]);

  useEffect(() => {
    registerDeviceToken();
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        registerDeviceToken();
      }
    });
    return () => sub.remove();
  }, [registerDeviceToken]);

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const hideNavBar = async () => {
      try {
        await NavigationBar.setVisibilityAsync('hidden');
        await NavigationBar.setBehaviorAsync('overlay-swipe');
      } catch (e) {}
    };
    hideNavBar();
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') hideNavBar();
    });
    return () => sub.remove();
  }, []);

  const navigateByNotificationResponse = useCallback(
    (response) => {
      const notif = response?.notification;
      if (!notif) return;

      const responseId = notif?.request?.identifier || '';
      if (responseId && lastHandledResponseIdRef.current === responseId) {
        return;
      }
      if (responseId) {
        lastHandledResponseIdRef.current = responseId;
      }

      const content = notif?.request?.content || {};
      const data = content.data || {};
      const screen = String(data.screen || '');
      const titleLower = String(content.title || '').toLowerCase();
      const targetRole = String(data.target_role || '').toLowerCase();

      // Abaikan jika notifikasi ditujukan untuk role lain
      if (targetRole && targetRole !== normalizedRole) {
        return;
      }

      const ts = Date.now();

      if (isSiswa) {
        if (
          screen === 'SiswaNilai' ||
          screen === 'NilaiSiswa' ||
          titleLower.includes('nilai')
        ) {
          navigation.navigate('Nilai & Absen', {
            targetTab: 'nilai',
            id_kategori: data.id_kategori,
            id_mapel: data.id_mapel,
            refreshTs: ts,
          });
          return;
        }

        if (
          screen === 'SiswaPresensi' ||
          titleLower.includes('presensi') ||
          titleLower.includes('absen')
        ) {
          navigation.navigate('Nilai & Absen', {
            targetTab: 'absen',
            tanggal: data.tanggal,
            refreshTs: ts,
          });
          return;
        }

        if (
          screen === 'SiswaDisiplin' ||
          titleLower.includes('catatan') ||
          titleLower.includes('disiplin') ||
          titleLower.includes('apresiasi') ||
          titleLower.includes('peringatan')
        ) {
          navigation.navigate('Home', {
            focusSection: 'catatan',
            refreshTs: ts,
          });
          return;
        }
      }

      if (normalizedRole === 'guru') {
        if (
          screen === 'CatatanDisiplin' ||
          titleLower.includes('catatan') ||
          titleLower.includes('kepala sekolah')
        ) {
          try {
            navigation.navigate('WaliKelasCatatan', {
              id_siswa: data.id_siswa,
              id_kelas: data.id_kelas,
              refreshTs: ts,
            });
          } catch (e) {
            navigation.navigate('Home', { refreshTs: ts });
          }
        }
      }
    },
    [navigation, isSiswa, normalizedRole]
  );

  useEffect(() => {
    if (Platform.OS === 'web') return;

    // 1. Tangani ketukan banner saat aplikasi dibuka dari kondisi tertutup total (killed state)
    if (typeof Notifications.getLastNotificationResponseAsync === 'function') {
      Notifications.getLastNotificationResponseAsync()
        .then((response) => {
          if (response) {
            setTimeout(() => navigateByNotificationResponse(response), 250);
          }
        })
        .catch(() => {});
    }

    // 2. Tangani ketukan banner saat aplikasi sedang berjalan (foreground / background)
    const respSub =
      typeof Notifications.addNotificationResponseReceivedListener === 'function'
        ? Notifications.addNotificationResponseReceivedListener((response) => {
            setTimeout(() => navigateByNotificationResponse(response), 150);
          })
        : null;

    return () => {
      if (respSub) respSub.remove();
    };
  }, [navigateByNotificationResponse]);

  const bottomInset =
    Platform.OS === 'ios'
      ? Math.max(insets.bottom, 24)
      : Math.max(insets.bottom, 10);
  const tabHeight = (Platform.OS === 'ios' ? 62 : 58) + bottomInset;

  return (
    <Tab.Navigator
      backBehavior="history"
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: SKY_MID,
        tabBarInactiveTintColor: INACTIVE,
        tabBarStyle: [
          styles.tabBar,
          { height: tabHeight, paddingBottom: bottomInset },
        ],
        tabBarLabelStyle: styles.tabLabel,
        tabBarHideOnKeyboard: true,
      }}
    >
      <Tab.Screen
        name="Home"
        component={HomeScreen}
        options={{
          tabBarIcon: ({ focused }) => (
            <TabIcon name="home" nameOutline="home-outline" focused={focused} />
          ),
        }}
      />
      {isSiswa ? (
        <Tab.Screen
          name="Nilai & Absen"
          component={NilaiSiswaScreen}
          options={{
            tabBarLabel: 'Nilai & Absen',
            tabBarIcon: ({ focused }) => (
              <TabIcon
                name="stats-chart"
                nameOutline="stats-chart-outline"
                focused={focused}
              />
            ),
          }}
        />
      ) : isKepsek ? (
        <>
          <Tab.Screen
            name="Kedisiplinan Guru"
            component={KepsekKedisiplinanGuruScreen}
            options={{
              tabBarLabel: 'Guru',
              tabBarIcon: ({ focused }) => (
                <TabIcon
                  name="people"
                  nameOutline="people-outline"
                  focused={focused}
                />
              ),
            }}
          />
          <Tab.Screen
            name="Kehadiran Siswa"
            component={KepsekKehadiranSiswaScreen}
            options={{
              tabBarLabel: 'Siswa',
              tabBarIcon: ({ focused }) => (
                <TabIcon
                  name="school"
                  nameOutline="school-outline"
                  focused={focused}
                />
              ),
            }}
          />
          <Tab.Screen
            name="Monitoring KBM"
            component={KepsekKbmScreen}
            options={{
              tabBarLabel: 'KBM',
              tabBarIcon: ({ focused }) => (
                <TabIcon
                  name="book"
                  nameOutline="book-outline"
                  focused={focused}
                />
              ),
            }}
          />
          <Tab.Screen
            name="Peringatan Dini"
            component={KepsekPeringatanDiniScreen}
            options={{
              tabBarLabel: 'Peringatan',
              tabBarIcon: ({ focused }) => (
                <TabIcon
                  name="warning"
                  nameOutline="warning-outline"
                  focused={focused}
                />
              ),
            }}
          />
        </>
      ) : (
        <>
          <Tab.Screen
            name="Rekap Absen"
            component={RekapAbsenScreen}
            options={{
              tabBarLabel: 'Rekap',
              tabBarIcon: ({ focused }) => (
                <TabIcon
                  name="bar-chart"
                  nameOutline="bar-chart-outline"
                  focused={focused}
                />
              ),
            }}
          />
          <Tab.Screen
            name="Presensi"
            component={PresensiScreen}
            options={{
              tabBarIcon: ({ focused }) => (
                <TabIcon
                  name="location"
                  nameOutline="location-outline"
                  focused={focused}
                />
              ),
            }}
          />
          <Tab.Screen
            name="Jadwal"
            component={JadwalScreen}
            options={{
              tabBarIcon: ({ focused }) => (
                <TabIcon
                  name="calendar"
                  nameOutline="calendar-outline"
                  focused={focused}
                />
              ),
            }}
          />
        </>
      )}
      <Tab.Screen
        name="Profile"
        component={ProfileScreen}
        options={{
          tabBarIcon: ({ focused }) => (
            <TabIcon
              name="person"
              nameOutline="person-outline"
              focused={focused}
            />
          ),
        }}
      />
    </Tab.Navigator>
  );
}

const styles = StyleSheet.create({
  tabBar: {
    backgroundColor: '#fff',
    borderTopWidth: 0,
    elevation: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -3 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    paddingTop: 8,
  },
  tabLabel: { fontSize: 11, fontWeight: '600', marginTop: 2 },
  iconWrap: {
    width: 40,
    height: 32,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  iconWrapActive: { backgroundColor: SKY_MID },
});