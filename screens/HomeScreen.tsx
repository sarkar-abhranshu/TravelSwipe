import React, { useRef, useState, useCallback } from "react";
import {
  View,
  Text,
  Image,
  StyleSheet,
  Dimensions,
  Animated,
  PanResponder,
  StatusBar,
  Platform,
  TouchableOpacity,
  ActivityIndicator,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import DestinationDetailModal from "./DestinationDetailModal";
import SidePanel from "./SidePanel";
import { useAuth } from "@/context/AuthContext";
import { useDestinations } from "@/hooks/useDestinations";
import { DestinationCard } from "@/types/database";
import { destinationImageSource } from "@/utils/destinationImageSource";

const { width, height } = Dimensions.get("window");

// ── Swipe thresholds ──────────────────────────────────────────────────────────
const SWIPE_THRESHOLD = width * 0.3;
const ROTATION_FACTOR = 10;

// ── Card dimensions ───────────────────────────────────────────────────────────
const CARD_WIDTH = width - 32;
const CARD_HEIGHT = height * 0.72;

// ─────────────────────────────────────────────────────────────────────────────

interface DestinationCardProps {
  destination: DestinationCard;
  pan: Animated.ValueXY;
  isTop: boolean;
  stackIndex: number;
  panHandlers: any;
}

const DestinationCardView = ({
  destination,
  pan,
  isTop,
  stackIndex,
  panHandlers,
}: DestinationCardProps) => {
  const rotate = pan.x.interpolate({
    inputRange: [-width / 2, 0, width / 2],
    outputRange: [`-${ROTATION_FACTOR}deg`, "0deg", `${ROTATION_FACTOR}deg`],
    extrapolate: "clamp",
  });

  const behindScale = 1 - stackIndex * 0.04;
  const behindTranslateY = stackIndex * 10;

  const cardStyle = isTop
    ? [
        styles.card,
        {
          transform: [{ translateX: pan.x }, { translateY: pan.y }, { rotate }],
          zIndex: 10,
        },
      ]
    : [
        styles.card,
        {
          transform: [{ scale: behindScale }, { translateY: behindTranslateY }],
          zIndex: 10 - stackIndex,
        },
      ];

  const durationLabel = `${destination.trip_duration_min}–${destination.trip_duration_max} days`;
  const distanceLabel =
    destination.latitude !== null && destination.longitude !== null
      ? "" // distance from user computed separately if needed
      : "";

  return (
    <Animated.View style={cardStyle} {...(isTop ? panHandlers : {})}>
      <Image
        source={
          destinationImageSource(destination.image_url)
        }
        style={styles.cardImage}
        resizeMode="cover"
        pointerEvents="none"
      />

      <View style={styles.scrim} pointerEvents="none">
        <LinearGradient
          colors={["transparent", "rgba(0,0,0,0.25)", "rgba(0,0,0,0.78)"]}
          locations={[0, 0.45, 1]}
          style={StyleSheet.absoluteFill}
        />
        <View style={styles.cardBody}>
          <Text style={styles.cardName}>{destination.name}</Text>

          <View style={styles.metaRow}>
            <View style={styles.metaItem}>
              <Text style={styles.metaLabel}>Ideal Trip</Text>
              <Text style={styles.metaValue}>{durationLabel}</Text>
            </View>
            {destination.tags.length > 0 && (
              <>
                <View style={styles.metaSep} />
                <View style={styles.metaItem}>
                  <Text style={styles.metaLabel}>Vibe</Text>
                  <Text style={styles.metaValue} numberOfLines={1}>
                    {destination.tags.slice(0, 2).join(" · ")}
                  </Text>
                </View>
              </>
            )}
          </View>

          <Text style={styles.shortDesc} numberOfLines={2}>
            {destination.short_description}
          </Text>
        </View>
      </View>
    </Animated.View>
  );
};

// ─────────────────────────────────────────────────────────────────────────────

const HomeScreen = () => {
  const { user, profile } = useAuth();

  const [currentIndex, setCurrentIndex] = useState(0);
  // id of the card to show in the detail modal; null = closed
  const [modalCardId, setModalCardId] = useState<string | null>(null);
  const [panelVisible, setPanelVisible] = useState(false);

  // Mutable ref so the PanResponder closure always reads the latest index
  const currentIndexRef = useRef(0);
  const pan = useRef(new Animated.ValueXY()).current;

  // Keep ref and state in sync
  const advanceIndex = useCallback(() => {
    const next = currentIndexRef.current + 1;
    currentIndexRef.current = next;
    setCurrentIndex(next);
  }, []);

  // ── Fetch hook ─────────────────────────────────────────────────────────────
  // Profile preferences aren't loaded yet on first render; pass null and the
  // hook will still fetch (without scoring). Scoring kicks in on subsequent
  // batches once profile?.preferences is available.
  const { cards, loadingInitial, loadingMore, error } = useDestinations({
    preferences: profile?.preferences ?? null,
    currentIndex,
  });

  // ── PanResponder ───────────────────────────────────────────────────────────
  // Built once — reads currentIndexRef and calls advanceIndex (both stable).
  const openModalRef = useRef<() => void>(() => {});

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onStartShouldSetPanResponderCapture: () => true,
      onMoveShouldSetPanResponder: (_e, gs) =>
        Math.abs(gs.dx) > 5 || Math.abs(gs.dy) > 5,
      onMoveShouldSetPanResponderCapture: (_e, gs) =>
        Math.abs(gs.dx) > 5 || Math.abs(gs.dy) > 5,
      onPanResponderTerminationRequest: () => false,

      onPanResponderMove: Animated.event([null, { dx: pan.x, dy: pan.y }], {
        useNativeDriver: false,
      }),

      onPanResponderRelease: (_e, gs) => {
        const { dx, dy } = gs;

        // Tiny movement = tap → open detail modal
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) {
          pan.setValue({ x: 0, y: 0 });
          openModalRef.current();
          return;
        }

        if (Math.abs(dx) > SWIPE_THRESHOLD) {
          Animated.timing(pan, {
            toValue: { x: dx > 0 ? width * 1.5 : -width * 1.5, y: dy },
            duration: 220,
            useNativeDriver: false,
          }).start(() => {
            pan.setValue({ x: 0, y: 0 });
            advanceIndex();
          });
        } else {
          Animated.spring(pan, {
            toValue: { x: 0, y: 0 },
            useNativeDriver: false,
            friction: 6,
          }).start();
        }
      },
    }),
  ).current;

  // ── Derived state ──────────────────────────────────────────────────────────
  const displayName =
    profile?.username || user?.user_metadata?.name || "Traveller";
  const avatarInitial = displayName[0]?.toUpperCase() ?? "T";

  const visibleCards = cards.slice(currentIndex, currentIndex + 3);
  const topCard = visibleCards[0] ?? null;

  // Keep openModalRef pointing at the current top card
  openModalRef.current = () => {
    if (topCard) setModalCardId(topCard.id);
  };

  // ── Render ─────────────────────────────────────────────────────────────────
  const renderDeck = () => {
    // Initial load
    if (loadingInitial) {
      return (
        <View style={styles.centeredState}>
          <ActivityIndicator size="large" color="#1877F2" />
          <Text style={styles.loadingText}>Finding destinations for you…</Text>
        </View>
      );
    }

    // Fetch error
    if (error) {
      return (
        <View style={styles.centeredState}>
          <Text style={styles.emptyEmoji}>⚠️</Text>
          <Text style={styles.emptyTitle}>Something went wrong</Text>
          <Text style={styles.emptyBody}>{error}</Text>
        </View>
      );
    }

    // Deck exhausted — no more cards AND fetch finished
    const deckExhausted = currentIndex >= cards.length && !loadingMore;
    if (deckExhausted) {
      return (
        <View style={styles.centeredState}>
          <Text style={styles.emptyEmoji}>🌍</Text>
          <Text style={styles.emptyTitle}>You've seen everything!</Text>
          <Text style={styles.emptyBody}>
            Check back soon for new destinations.
          </Text>
        </View>
      );
    }

    // Between batches: user has swiped through all loaded cards but next batch
    // is still in flight (loadingMore = true)
    if (currentIndex >= cards.length && loadingMore) {
      return (
        <View style={styles.centeredState}>
          <ActivityIndicator size="large" color="#1877F2" />
          <Text style={styles.loadingText}>Loading more destinations…</Text>
        </View>
      );
    }

    // Normal card deck
    return [...visibleCards].reverse().map((dest, reversedIdx) => {
      const stackIndex = visibleCards.length - 1 - reversedIdx;
      const isTop = stackIndex === 0;
      return (
        <DestinationCardView
          key={dest.id}
          destination={dest}
          isTop={isTop}
          stackIndex={stackIndex}
          pan={isTop ? pan : new Animated.ValueXY()}
          panHandlers={panResponder.panHandlers}
        />
      );
    });
  };

  return (
    <View style={styles.root}>
      <StatusBar barStyle="dark-content" />

      {/* ── Header ── */}
      <View style={styles.header}>
        <View>
          <Text style={styles.greeting}>
            Hello, {displayName.split(" ")[0]} 👋
          </Text>
          <Text style={styles.subGreeting}>Where to next?</Text>
        </View>
        <TouchableOpacity
          style={styles.avatar}
          onPress={() => setPanelVisible(true)}
          activeOpacity={0.8}
        >
          <Text style={styles.avatarText}>{avatarInitial}</Text>
        </TouchableOpacity>
      </View>

      {/* ── Card deck ── */}
      <View style={styles.deckContainer}>{renderDeck()}</View>

      {/* ── Swipe hint — only show when cards are live ── */}
      {!loadingInitial && topCard && (
        <View style={styles.hintRow}>
          <Text style={styles.hint}>← swipe to skip · tap to explore →</Text>
          {loadingMore && (
            <Text style={styles.fetchingMore}>· fetching more…</Text>
          )}
        </View>
      )}

      {/* ── Detail Modal ── */}
      <DestinationDetailModal
        destinationId={modalCardId}
        visible={!!modalCardId}
        onClose={() => setModalCardId(null)}
      />

      {/* ── Side Panel ── */}
      <SidePanel
        visible={panelVisible}
        onClose={() => setPanelVisible(false)}
      />
    </View>
  );
};

// ─────────────────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: "#f0f4f8",
  },

  // Header
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingTop: Platform.OS === "ios" ? 60 : 44,
    paddingHorizontal: 20,
    paddingBottom: 10,
  },
  greeting: {
    fontSize: 20,
    fontWeight: "700",
    color: "#0f172a",
  },
  subGreeting: {
    fontSize: 13,
    color: "#64748b",
    marginTop: 2,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "#1877F2",
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: {
    color: "#fff",
    fontSize: 18,
    fontWeight: "700",
  },

  // Deck
  deckContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 4,
  },

  // Card
  card: {
    position: "absolute",
    width: CARD_WIDTH,
    height: CARD_HEIGHT,
    borderRadius: 24,
    overflow: "hidden",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.22,
    shadowRadius: 20,
    elevation: 10,
  },
  cardImage: {
    width: "100%",
    height: "100%",
  },
  scrim: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    height: CARD_HEIGHT * 0.48,
    justifyContent: "flex-end",
  },
  cardBody: {
    paddingHorizontal: 20,
    paddingBottom: 24,
  },
  cardName: {
    fontSize: 28,
    fontWeight: "800",
    color: "#ffffff",
    letterSpacing: -0.5,
    marginBottom: 10,
    textShadowColor: "rgba(0,0,0,0.3)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 4,
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 10,
  },
  metaItem: {
    flex: 1,
  },
  metaSep: {
    width: 1,
    height: 28,
    backgroundColor: "rgba(255,255,255,0.35)",
    marginHorizontal: 14,
  },
  metaLabel: {
    fontSize: 11,
    fontWeight: "600",
    color: "rgba(255,255,255,0.7)",
    letterSpacing: 0.4,
    marginBottom: 2,
  },
  metaValue: {
    fontSize: 14,
    fontWeight: "700",
    color: "#ffffff",
  },
  shortDesc: {
    fontSize: 13,
    color: "rgba(255,255,255,0.85)",
    lineHeight: 19,
  },

  // Hint row
  hintRow: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 6,
    paddingBottom: Platform.OS === "ios" ? 36 : 24,
  },
  hint: {
    fontSize: 12,
    color: "#94a3b8",
  },
  fetchingMore: {
    fontSize: 12,
    color: "#1877F2",
  },

  // Loading / empty / error states
  centeredState: {
    alignItems: "center",
    padding: 32,
  },
  loadingText: {
    marginTop: 14,
    fontSize: 14,
    color: "#64748b",
  },
  emptyEmoji: {
    fontSize: 48,
    marginBottom: 12,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: "700",
    color: "#0f172a",
    marginBottom: 8,
  },
  emptyBody: {
    fontSize: 14,
    color: "#64748b",
    textAlign: "center",
  },
});

export default HomeScreen;
