// src/screens/WelcomeScreen.js
import AsyncStorage from '@react-native-async-storage/async-storage';
import { LinearGradient } from 'expo-linear-gradient';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Image,
  Platform,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';

const SPLASH_BG = '#0B4F9F';
const STORAGE_KEY = '@epresensi_user';
const LOGO_TAPER = require('../../../assets/images/logo_taper.png');

export default function WelcomeScreen({ navigation }) {
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const scaleAnim = useRef(new Animated.Value(0.45)).current;
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const textSlideAnim = useRef(new Animated.Value(24)).current;

  const haloScale = useRef(new Animated.Value(0.85)).current;
  const haloOpacity = useRef(new Animated.Value(0.65)).current;

  const shimmerX = useRef(new Animated.Value(-160)).current;
  const progressAnim = useRef(new Animated.Value(0)).current;

  const [namaUser, setNamaUser] = useState(null);

  useEffect(() => {
    if (Platform.OS !== 'web') {
      SplashScreen.hideAsync().catch(() => { });
    }

    (async () => {
      try {
        const saved = await AsyncStorage.getItem(STORAGE_KEY);
        if (saved) {
          const u = JSON.parse(saved);
          if (u?.nama) setNamaUser(u.nama);
        }
      } catch (e) { }
    })();

    // 1. Animasi progress bar 3 detik penuh
    Animated.timing(progressAnim, {
      toValue: 1,
      duration: 3000,
      easing: Easing.linear,
      useNativeDriver: false,
    }).start();

    // 2. Animasi masuk logo & teks
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 600,
        useNativeDriver: Platform.OS !== 'web',
      }),
      Animated.spring(scaleAnim, {
        toValue: 1,
        friction: 5,
        tension: 45,
        useNativeDriver: Platform.OS !== 'web',
      }),
      Animated.timing(textSlideAnim, {
        toValue: 0,
        duration: 600,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: Platform.OS !== 'web',
      }),
    ]).start(() => {
      Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, {
            toValue: 1.06,
            duration: 600,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: Platform.OS !== 'web',
          }),
          Animated.timing(pulseAnim, {
            toValue: 1,
            duration: 600,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: Platform.OS !== 'web',
          }),
        ])
      ).start();

      Animated.loop(
        Animated.parallel([
          Animated.timing(haloScale, {
            toValue: 1.45,
            duration: 1400,
            easing: Easing.out(Easing.quad),
            useNativeDriver: Platform.OS !== 'web',
          }),
          Animated.timing(haloOpacity, {
            toValue: 0,
            duration: 1400,
            easing: Easing.out(Easing.quad),
            useNativeDriver: Platform.OS !== 'web',
          }),
        ])
      ).start();

      Animated.loop(
        Animated.sequence([
          Animated.timing(shimmerX, {
            toValue: 220,
            duration: 1200,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: Platform.OS !== 'web',
          }),
          Animated.delay(300),
          Animated.timing(shimmerX, {
            toValue: -160,
            duration: 0,
            useNativeDriver: Platform.OS !== 'web',
          }),
        ])
      ).start();
    });

    // 3. Tahan tepat 3 detik (3000 ms), lalu pindah ke Login
    const timer = setTimeout(() => {
      navigation.replace('Login');
    }, 3000);

    return () => clearTimeout(timer);
  }, [
    navigation,
    fadeAnim,
    scaleAnim,
    pulseAnim,
    textSlideAnim,
    haloScale,
    haloOpacity,
    shimmerX,
    progressAnim,
  ]);

  const greeting = namaUser
    ? `Selamat Datang, ${namaUser}`
    : 'Selamat Datang';

  const progressWidth = progressAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0%', '100%'],
  });

  return (
    <View style={styles.container}>
      <StatusBar
        translucent
        backgroundColor={SPLASH_BG}
        barStyle="light-content"
      />

      <View style={styles.content}>
        <View style={styles.logoStage}>
          <Animated.View
            style={[
              styles.haloRing,
              {
                opacity: haloOpacity,
                transform: [{ scale: haloScale }],
              },
            ]}
          />

          <Animated.View
            style={[
              styles.logoGlassCard,
              {
                opacity: fadeAnim,
                transform: [{ scale: Animated.multiply(scaleAnim, pulseAnim) }],
              },
            ]}
          >
            <View style={styles.logoInnerCircle}>
              <Image
                source={LOGO_TAPER}
                style={styles.logoImage}
                resizeMode="contain"
              />
            </View>
          </Animated.View>
        </View>

        <Animated.View
          style={[
            styles.textBlock,
            {
              opacity: fadeAnim,
              transform: [{ translateY: textSlideAnim }],
            },
          ]}
        >
          <View style={styles.brandWrap}>
            <View style={styles.brandPill}>
              <Text style={styles.brandPrefix}>e-</Text>
              <Text style={styles.brandMain}>Taper</Text>

              <Animated.View
                pointerEvents="none"
                style={[
                  styles.shimmerOverlay,
                  { transform: [{ translateX: shimmerX }, { rotate: '20deg' }] },
                ]}
              >
                <LinearGradient
                  colors={[
                    'rgba(255,255,255,0)',
                    'rgba(255,255,255,0.45)',
                    'rgba(255,255,255,0)',
                  ]}
                  start={{ x: 0, y: 0.5 }}
                  end={{ x: 1, y: 0.5 }}
                  style={styles.shimmerGradient}
                />
              </Animated.View>
            </View>
          </View>

          <Text style={styles.greeting}>{greeting}</Text>
          <Text style={styles.subtitle}>
            Absen, penilaian, rekapitulasi lebih mudah & akurat
          </Text>
        </Animated.View>
      </View>

      <View style={styles.footerWrap}>
        <View style={styles.progressTrack}>
          <Animated.View
            style={[styles.progressFill, { width: progressWidth }]}
          />
        </View>
        <Text style={styles.footer}>Versi 1.0.0 by Eko Saputra</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: SPLASH_BG,
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
  },
  content: {
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  logoStage: {
    width: 168,
    height: 168,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 22,
  },
  haloRing: {
    position: 'absolute',
    width: 146,
    height: 146,
    borderRadius: 73,
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.55)',
    backgroundColor: 'transparent',
  },
  logoGlassCard: {
    width: 144,
    height: 144,
    borderRadius: 72,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.45)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  logoInnerCircle: {
    width: 122,
    height: 122,
    borderRadius: 61,
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 14,
  },
  logoImage: {
    width: 84,
    height: 84,
  },
  textBlock: {
    alignItems: 'center',
  },
  brandWrap: {
    borderRadius: 22,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.35)',
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
  },
  brandPill: {
    flexDirection: 'row',
    alignItems: 'baseline',
    paddingHorizontal: 26,
    paddingVertical: 8,
    overflow: 'hidden',
  },
  brandPrefix: {
    color: '#FFE066',
    fontSize: 32,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  brandMain: {
    color: '#FFFFFF',
    fontSize: 34,
    fontWeight: '900',
    letterSpacing: 1,
  },
  shimmerOverlay: {
    position: 'absolute',
    top: -20,
    bottom: -20,
    width: 65,
  },
  shimmerGradient: {
    flex: 1,
  },
  greeting: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '700',
    marginTop: 16,
    textAlign: 'center',
  },
  subtitle: {
    color: 'rgba(255, 255, 255, 0.9)',
    fontSize: 12.5,
    fontWeight: '500',
    marginTop: 6,
    textAlign: 'center',
    lineHeight: 18,
  },
  footerWrap: {
    position: 'absolute',
    bottom: 36,
    alignItems: 'center',
    width: '100%',
  },
  progressTrack: {
    width: 140,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
    overflow: 'hidden',
    marginBottom: 12,
  },
  progressFill: {
    height: '100%',
    backgroundColor: '#FFE066',
    borderRadius: 2,
  },
  footer: {
    color: 'rgba(255, 255, 255, 0.85)',
    fontSize: 12,
    fontWeight: '600',
  },
});