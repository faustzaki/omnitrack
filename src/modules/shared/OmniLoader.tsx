// src/modules/shared/OmniLoader.tsx
import React, { useEffect } from 'react';
import { View, StyleSheet, Modal } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withRepeat,
  withTiming,
  withSequence,
  Easing,
} from 'react-native-reanimated';
import theme from '../../constants/theme';
import { OmniTrackLogo, OmniTrackTypo } from './BrandAssets';

interface OmniLoaderProps {
  visible: boolean;
}

export const OmniLoader = ({ visible }: OmniLoaderProps) => {
  const scale = useSharedValue(1);
  const rotation = useSharedValue(0);
  const textOpacity = useSharedValue(0.3);
  const borderRotation = useSharedValue(0);

  useEffect(() => {
    if (visible) {
      scale.value = withRepeat(
        withSequence(
          withTiming(1.25, { duration: 200, easing: Easing.bezier(0.25, 0.1, 0.25, 1) }), // Mengaum (Membesar cepat)
          withTiming(1.2, { duration: 50, easing: Easing.linear }), // Getar 1
          withTiming(1.25, { duration: 50, easing: Easing.linear }), // Getar 2
          withTiming(1.2, { duration: 50, easing: Easing.linear }), // Getar 3
          withTiming(1, { duration: 800, easing: Easing.ease }) // Kembali normal
        ),
        -1,
        false
      );

      rotation.value = 0; // Tidak perlu berputar untuk animasi mengaum

      textOpacity.value = withRepeat(
        withSequence(
          withTiming(1, { duration: 1000, easing: Easing.ease }),
          withTiming(0.3, { duration: 1000, easing: Easing.ease })
        ),
        -1,
        true
      );

      borderRotation.value = withRepeat(
        withTiming(360, { duration: 4000, easing: Easing.linear }),
        -1,
        false
      );
    } else {
      scale.value = 1;
      rotation.value = 0;
      textOpacity.value = 0.3;
      borderRotation.value = 0;
    }
  }, [visible]);

  const animatedIconStyle = useAnimatedStyle(() => {
    return {
      transform: [
        { scale: scale.value },
        { rotate: `${rotation.value}deg` },
      ],
    };
  });

  const animatedTextStyle = useAnimatedStyle(() => {
    return {
      opacity: textOpacity.value,
    };
  });

  const animatedBorderStyle = useAnimatedStyle(() => {
    return {
      transform: [{ rotate: `${borderRotation.value}deg` }],
    };
  });

  return (
    <Modal visible={visible} transparent={false} animationType="fade">
      <View style={styles.container}>
        
        {/* Card with rotating border */}
        <View style={styles.cardWrapper}>
          {/* Rotating border background */}
          <View style={styles.borderWrapper}>
            <Animated.View style={[styles.rotatingGradient, animatedBorderStyle]}>
              <LinearGradient
                colors={[theme.colors.GRAY, 'transparent', theme.colors.GRAY, 'transparent']}
                style={StyleSheet.absoluteFillObject}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
              />
            </Animated.View>
          </View>

          {/* Main Content Card */}
          <View style={styles.contentWrapper}>
            <View style={styles.cardContent}>
              {/* Animated Logo Icon */}
              <Animated.View style={[styles.iconWrapper, animatedIconStyle]}>
                <OmniTrackLogo width={48} height={50} />
              </Animated.View>

              {/* Animated Logo Text */}
              <View style={styles.textWrapper}>
                <OmniTrackTypo width={120} height={20} />
              </View>

              {/* Loading Subtitle */}
              <Animated.Text style={[styles.loadingText, animatedTextStyle]}>
                Loading...
              </Animated.Text>
            </View>
          </View>
        </View>

      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#000000', // Solid black
  },
  cardWrapper: {
    width: 260,
    borderRadius: 24,
    shadowColor: theme.colors.GRAY,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.4,
    shadowRadius: 16,
    elevation: 8,
    position: 'relative',
    overflow: 'hidden',
  },
  borderWrapper: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 24,
    overflow: 'hidden',
  },
  rotatingGradient: {
    width: '150%',
    height: '150%',
    top: '-25%',
    left: '-25%',
  },
  contentWrapper: {
    margin: 2, // Border thickness
    borderRadius: 22,
    overflow: 'hidden',
    backgroundColor: '#050505', // Solid background
  },
  cardContent: {
    padding: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconWrapper: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: 'rgba(68, 138, 255, 0.1)',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(68, 138, 255, 0.3)',
    marginBottom: 20,
  },
  textWrapper: {
    flexDirection: 'row',
    marginBottom: 10,
  },
  textOmni: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#FFFFFF',
  },
  textTrack: {
    fontSize: 28,
    fontWeight: 'bold',
    color: theme.colors.GRAY,
  },
  loadingText: {
    fontSize: 14,
    color: theme.colors.TEXT_SECONDARY,
    letterSpacing: 2,
  },
});
