import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useEffect, useState } from "react";
import {
  AccessibilityInfo,
  Animated,
  Easing,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";

type GestureStep = {
  gesture: "double-tap" | "left" | "right";
  label: string;
};

const demonstrations: Record<"vibes" | "destinations", GestureStep[]> = {
  vibes: [
    { gesture: "double-tap", label: "Double-tap to select" },
    { gesture: "left", label: "Swipe left for the next vibe" },
    { gesture: "right", label: "Swipe right for the previous vibe" },
  ],
  destinations: [
    { gesture: "left", label: "Swipe left to skip" },
    { gesture: "right", label: "Swipe right to like" },
  ],
};

export default function GhostGesture({ deck }: { deck: keyof typeof demonstrations }) {
  const [motionAllowed, setMotionAllowed] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);
  const [progress] = useState(() => new Animated.Value(0));
  const { width } = useWindowDimensions();
  const step = demonstrations[deck][stepIndex];

  useEffect(() => {
    let active = true;
    let preferenceChanged = false;
    const subscription = AccessibilityInfo.addEventListener("reduceMotionChanged", (reduceMotion) => {
      preferenceChanged = true;
      setMotionAllowed(!reduceMotion);
    });
    AccessibilityInfo.isReduceMotionEnabled().then((reduceMotion) => {
      if (active && !preferenceChanged) setMotionAllowed(!reduceMotion);
    }).catch(() => {});
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);

  useEffect(() => {
    if (!motionAllowed || !step) return;

    progress.setValue(0);
    const animation = Animated.timing(progress, {
      toValue: 1,
      delay: stepIndex === 0 ? 450 : 100,
      duration: 1700,
      easing: Easing.linear,
      useNativeDriver: true,
      isInteraction: false,
    });
    animation.start(({ finished }) => {
      if (finished) setStepIndex(stepIndex + 1);
    });
    return () => animation.stop();
  }, [motionAllowed, progress, step, stepIndex]);

  if (!motionAllowed || !step) return null;

  const isTap = step.gesture === "double-tap";
  const travel = Math.min(width * 0.2, 95) * (step.gesture === "left" ? -1 : 1);
  const opacity = progress.interpolate({
    inputRange: [0, 0.14, 0.82, 1],
    outputRange: [0, 1, 1, 0],
  });
  const translateX = progress.interpolate({
    inputRange: [0, 0.23, 0.67, 1],
    outputRange: isTap ? [0, 0, 0, 0] : [-travel, -travel, travel, travel],
  });
  const pressScale = progress.interpolate({
    inputRange: [0, 0.29, 0.36, 0.46, 0.54, 0.64, 1],
    outputRange: isTap ? [1, 1, 0.83, 1, 0.83, 1, 1] : [1, 0.88, 0.88, 0.88, 0.88, 1, 1],
  });

  return (
    <Animated.View
      pointerEvents="none"
      aria-hidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.overlay, { opacity }]}
    >
      <Animated.View style={[styles.touch, { transform: [{ translateX }, { scale: pressScale }] }]}>
        <View style={styles.contact} />
        <MaterialCommunityIcons name="hand-pointing-up" size={48} color="rgba(255,255,255,0.88)" style={styles.hand} />
      </Animated.View>
      <Text style={styles.label}>{step.label}</Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFill,
    justifyContent: "center",
    alignItems: "center",
    gap: 12,
  },
  touch: {
    width: 54,
    height: 64,
    alignItems: "center",
    justifyContent: "flex-end",
  },
  contact: {
    position: "absolute",
    top: 3,
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 2,
    borderColor: "rgba(255,255,255,0.8)",
    backgroundColor: "rgba(15,23,42,0.45)",
  },
  hand: {
    textShadowColor: "rgba(15,23,42,0.85)",
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 6,
  },
  label: {
    backgroundColor: "rgba(15,23,42,0.84)",
    color: "#fff",
    fontSize: 14,
    fontWeight: "600",
    textAlign: "center",
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 16,
    overflow: "hidden",
    marginHorizontal: 16,
  },
});
