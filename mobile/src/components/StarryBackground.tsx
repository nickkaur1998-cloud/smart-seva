import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useMemo, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Image,
  Platform,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';

type Star = {
  id: number;
  x: number;
  y: number;
  size: number;
  color: string;
  baseOpacity: number;
  depth: number;
  bright: boolean;
  phase: number;
};

const starColors = ['#ffffff', '#ffe7a1', '#b8d8ff', '#ffd6aa'];

export function StarryBackground({ templeBackdrop = false }: { templeBackdrop?: boolean }) {
  const { width, height } = useWindowDimensions();
  const [reduceMotion, setReduceMotion] = useState(false);
  const stars = useMemo(() => createStars(width, height), [width, height]);

  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled().then(
      (enabled) => {
        if (active) setReduceMotion(enabled);
      },
      () => {
        if (active) setReduceMotion(true);
      },
    );
    const subscription = AccessibilityInfo.addEventListener(
      'reduceMotionChanged',
      setReduceMotion,
    );
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {templeBackdrop ? (
        <Image
          source={{ uri: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/7/75/Golden_Temple_%28Harmandir_Sahib%29_at_night%2C_Amritsar%2C_Punjab%2C_India_%282017%29_1.jpg/1280px-Golden_Temple_%28Harmandir_Sahib%29_at_night%2C_Amritsar%2C_Punjab%2C_India_%282017%29_1.jpg' }}
          resizeMode="cover"
          style={styles.templePhoto}
        />
      ) : null}
      <LinearGradient
        colors={templeBackdrop ? ['rgba(3,10,29,0.10)', 'rgba(8,15,36,0.28)', 'rgba(7,19,38,0.92)', '#071326'] : ['#030a1d', '#080f24', '#030611']}
        end={{ x: 0.9, y: 1 }}
        start={{ x: 0.1, y: 0 }}
        style={StyleSheet.absoluteFill}
      />
      {templeBackdrop ? (
        <>
          <Image
            source={{ uri: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/7/75/Golden_Temple_%28Harmandir_Sahib%29_at_night%2C_Amritsar%2C_Punjab%2C_India_%282017%29_1.jpg/1280px-Golden_Temple_%28Harmandir_Sahib%29_at_night%2C_Amritsar%2C_Punjab%2C_India_%282017%29_1.jpg' }}
            resizeMode="cover"
            style={styles.templeFooterPhoto}
          />
          <LinearGradient
            colors={['rgba(7,19,38,0.02)', 'rgba(7,19,38,0.30)', 'rgba(7,19,38,0.70)']}
            locations={[0, 0.48, 1]}
            start={{ x: 0.5, y: 0 }}
            end={{ x: 0.5, y: 1 }}
            style={styles.templeFooterShade}
          />
        </>
      ) : null}
      {templeBackdrop ? (
        <Text style={styles.photoCredit}>Photo: Manpreet Singh Dhillon · Wikimedia Commons · CC BY-SA 4.0 · creativecommons.org/licenses/by-sa/4.0</Text>
      ) : null}
      
      {stars.map((star) => (
        <SkyStar key={star.id} reduceMotion={reduceMotion} star={star} />
      ))}
      
      
    </View>
  );
}

function createStars(width: number, height: number): Star[] {
  let seed = Math.max(1, Math.round(width * 17 + height * 31));
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  return Array.from(
    { length: 28 },
    (_, id) => {
      const depth = random() < 0.6 ? 0 : random() < 0.6 ? 1 : 2;
      const bright = random() < 0.08 * (depth + 1);
      return {
        id,
        x: random(),
        y: random() * 0.58,
        size: 0.8 + random() * 0.8,
        color: starColors[Math.floor(random() * starColors.length)],
        baseOpacity: 0.22 + random() * 0.3,
        depth,
        bright,
        phase: random(),
      };
    },
  );
}

function SkyStar({ star, reduceMotion }: { star: Star; reduceMotion: boolean }) {
  const [opacity] = useState(() => new Animated.Value(star.baseOpacity));
  const [drift] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (reduceMotion) {
      opacity.setValue(star.baseOpacity);
      drift.setValue(0);
      return;
    }

    const twinkle = Animated.loop(
      Animated.sequence([
        Animated.delay(star.phase * 1800),
        Animated.timing(opacity, {
          toValue: star.bright ? 0.98 : 0.85,
          duration: 900 + star.phase * 1400,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: Platform.OS !== 'web',
        }),
        Animated.timing(opacity, {
          toValue: star.baseOpacity,
          duration: 1000 + star.phase * 1800,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: Platform.OS !== 'web',
        }),
      ]),
    );
    const falling = Animated.loop(
      Animated.sequence([
        Animated.timing(drift, {
          toValue: 12 + star.depth * 8,
          duration: 11000 + star.phase * 9000,
          easing: Easing.linear,
          useNativeDriver: Platform.OS !== 'web',
        }),
        Animated.timing(drift, {
          toValue: 0,
          duration: 1,
          useNativeDriver: Platform.OS !== 'web',
        }),
      ]),
    );
    twinkle.start();
    falling.start();
    return () => {
      twinkle.stop();
      falling.stop();
    };
  }, [drift, opacity, reduceMotion, star]);

  return (
    <Animated.View
      style={[
        styles.star,
        {
          left: `${star.x * 100}%`,
          top: `${star.y * 100}%`,
          width: star.size,
          height: star.size,
          borderRadius: star.size,
          backgroundColor: star.color,
          opacity,
          transform: [{ translateY: drift }],
          shadowColor: star.color,
          shadowOpacity: star.bright ? 0.8 : 0,
          shadowRadius: star.bright ? 7 : 0,
        },
      ]}
    />
  );
}

function ShootingStar({
  height,
  index,
  width,
}: {
  height: number;
  index: number;
  width: number;
}) {
  const [progress] = useState(() => new Animated.Value(0));

  useEffect(() => {
    const animation = Animated.loop(
      Animated.sequence([
        Animated.delay(6500 + index * 9300),
        Animated.timing(progress, {
          toValue: 1,
          duration: 1200,
          easing: Easing.out(Easing.quad),
          useNativeDriver: Platform.OS !== 'web',
        }),
        Animated.timing(progress, {
          toValue: 0,
          duration: 1,
          useNativeDriver: Platform.OS !== 'web',
        }),
      ]),
    );
    animation.start();
    return () => animation.stop();
  }, [index, progress]);

  const translateX = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [-170, width + 210],
  });
  const translateY = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [-45, Math.min(height * 0.48, 390)],
  });
  const opacity = progress.interpolate({
    inputRange: [0, 0.08, 0.68, 1],
    outputRange: [0, 1, 0.8, 0],
  });

  return (
    <Animated.View
      style={[
        styles.shootingStar,
        {
          top: `${12 + index * 21}%`,
          opacity,
          transform: [{ translateX }, { translateY }, { rotate: '24deg' }],
        },
      ]}
    >
      <LinearGradient
        colors={['rgba(255,246,220,0.95)', 'rgba(255,231,161,0.55)', 'transparent']}
        end={{ x: 1, y: 0.5 }}
        start={{ x: 0, y: 0.5 }}
        style={styles.shootingTrail}
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  templePhoto: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    width: '100%',
    height: '37%',
    opacity: 0.78,
  },
  templeFooterPhoto: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    width: '100%',
    height: '27%',
    opacity: 0.62,
  },
  templeFooterShade: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    width: '100%',
    height: '27%',
  },
  photoCredit: {
    position: 'absolute',
    bottom: 3,
    right: 6,
    zIndex: 2,
    color: 'rgba(224,231,242,0.48)',
    fontSize: 6,
  },
  nebula: {
    position: 'absolute',
    width: 250,
    height: 250,
    borderRadius: 125,
    opacity: 0.08,
  },
  nebulaTop: {
    top: '8%',
    left: '-34%',
    backgroundColor: '#c4d9ff',
  },
  nebulaBottom: {
    right: '-35%',
    bottom: '5%',
    backgroundColor: '#d7a83e',
  },
  star: {
    position: 'absolute',
    shadowOffset: { width: 0, height: 0 },
  },
  shootingStar: {
    position: 'absolute',
    left: 0,
    width: 170,
    height: 2,
  },
  shootingTrail: {
    flex: 1,
    borderRadius: 2,
  },
  constellation: {
    position: 'absolute',
    color: 'rgba(255,231,161,0.09)',
    fontSize: 84,
    textShadowColor: 'rgba(215,168,62,0.14)',
    textShadowRadius: 14,
  },
  constellationOne: {
    top: '13%',
    left: '7%',
  },
  constellationTwo: {
    top: '39%',
    right: '7%',
    fontSize: 65,
  },
  constellationThree: {
    bottom: '8%',
    left: '40%',
    fontSize: 56,
  },
});
