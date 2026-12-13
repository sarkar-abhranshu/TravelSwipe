import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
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
import { useIsFocused } from "expo-router";
import GhostGesture from "@/components/GhostGesture";
import DestinationDetailModal from "./DestinationDetailModal";
import SidePanel from "./SidePanel";
import { useAuth } from "@/context/AuthContext";
import { useDestinations } from "@/hooks/useDestinations";
import { saveSelectedSpot } from "@/services/selectedSpotsService";
import { DestinationCard } from "@/types/database";
import { destinationImageSource } from "@/utils/destinationImageSource";

const { width, height } = Dimensions.get("window");

// ── Swipe thresholds ──────────────────────────────────────────────────────────
const SWIPE_THRESHOLD = width * 0.3;
const ROTATION_FACTOR = 10;
const TEST_SWIPE_TAGS = __DEV__ && process.env.EXPO_PUBLIC_TEST_SWIPE_TAGS === "1";

// ── Card dimensions ───────────────────────────────────────────────────────────
const CARD_WIDTH = width - 32;
const CARD_HEIGHT = height * 0.72;

// ─────────────────────────────────────────────────────────────────────────────

interface DestinationCardProps {
  destination: DestinationCard;
  pan: Animated.ValueXY;
  isTop: boolean;
  stackIndex: number;
  showGesture: boolean;
  panHandlers: ReturnType<typeof PanResponder.create>["panHandlers"];
}

const DestinationCardView = ({
  destination,
  pan,
  isTop,
  stackIndex,
  showGesture,
  panHandlers,
}: DestinationCardProps) => {
  const rotate = pan.x.interpolate({
    inputRange: [-width / 2, 0, width / 2],
    outputRange: [`-${ROTATION_FACTOR}deg`, "0deg", `${ROTATION_FACTOR}deg`],
    extrapolate: "clamp",
  });
  const likeOpacity = pan.x.interpolate({
    inputRange: [0, SWIPE_THRESHOLD],
    outputRange: [0, 1],
    extrapolate: "clamp",
  });
  const skipOpacity = pan.x.interpolate({
    inputRange: [-SWIPE_THRESHOLD, 0],
    outputRange: [1, 0],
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

  return (
    <Animated.View
      style={cardStyle}
      pointerEvents={isTop ? "auto" : "none"}
      {...(isTop ? panHandlers : {})}
    >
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

      {isTop && (
        <View style={StyleSheet.absoluteFill} pointerEvents="none" aria-hidden>
          <Animated.Text
            style={[styles.swipeLabel, styles.likeLabel, { opacity: likeOpacity }]}
          >
            LIKE
          </Animated.Text>
          <Animated.Text
            style={[styles.swipeLabel, styles.skipLabel, { opacity: skipOpacity }]}
          >
            SKIP
          </Animated.Text>
        </View>
      )}
      {showGesture && <GhostGesture deck="destinations" />}
    </Animated.View>
  );
};

// ─────────────────────────────────────────────────────────────────────────────

const HomeScreen = () => {
  const { user, profile, addPreferredTags } = useAuth();
  const userId: string = user.id;
  const isFocused = useIsFocused();
  const preferences = profile?.preferences ?? null;

  const [currentIndex, setCurrentIndex] = useState(0);
  // id of the card to show in the detail modal; null = closed
  const [modalCardId, setModalCardId] = useState<string | null>(null);
  const [panelVisible, setPanelVisible] = useState(false);
  const [showGesture, setShowGesture] = useState(true);
  const [unsavedTags, setUnsavedTags] = useState<string[]>([]);
  const [spotSaveFailed, setSpotSaveFailed] = useState(false);

  const [pan] = useState(() => new Animated.ValueXY());
  const topCardRef = useRef<DestinationCard | null>(null);
  const swipedCardId = useRef<string | null>(null);
  const lastLoggedTags = useRef<string[] | null>(null);

  const { cards, loadingInitial, loadingMore, error } = useDestinations({
    preferences,
    currentIndex,
  });
  const visibleCards = cards.slice(currentIndex, currentIndex + 3);
  const topCard = visibleCards[0] ?? null;

  useEffect(() => {
    if (TEST_SWIPE_TAGS && preferences && lastLoggedTags.current === null) {
      lastLoggedTags.current = preferences.preferred_tags ?? [];
      console.log(`[swipe-tags] Initial preferred tags: ${JSON.stringify(lastLoggedTags.current)}`);
    }
  }, [preferences]);

  const saveTags = useCallback(async (tags: string[]) => {
    try {
      const preferredTags = await addPreferredTags(tags);
      if (TEST_SWIPE_TAGS) {
        lastLoggedTags.current = preferredTags ?? lastLoggedTags.current ?? [];
        console.log(`[swipe-tags] Preferred tags after right swipe: ${JSON.stringify(lastLoggedTags.current)}`);
      }
    } catch (error) {
      console.warn("Failed to save liked destination tags:", error);
      setUnsavedTags((current) => [...new Set([...current, ...tags])]);
    }
  }, [addPreferredTags]);
  const saveTagsRef = useRef(saveTags);

  useLayoutEffect(() => {
    saveTagsRef.current = saveTags;
  }, [saveTags]);

  useLayoutEffect(() => {
    topCardRef.current = topCard;
    pan.setValue({ x: 0, y: 0 });
  }, [pan, topCard]);

  const panResponder = useMemo(() => {
    const resetCard = () => {
      Animated.spring(pan, {
        toValue: { x: 0, y: 0 },
        useNativeDriver: false,
        friction: 6,
      }).start();
    };

    return PanResponder.create({
      onStartShouldSetPanResponder: () =>
        topCardRef.current !== null && swipedCardId.current !== topCardRef.current.id,
      onPanResponderGrant: () => {
        pan.stopAnimation();
        setShowGesture(false);
      },
      onPanResponderTerminationRequest: () => false,
      onPanResponderTerminate: resetCard,

      onPanResponderMove: Animated.event([null, { dx: pan.x, dy: pan.y }], {
        useNativeDriver: false,
      }),

      onPanResponderRelease: (_e, gs) => {
        const card = topCardRef.current;
        if (!card || swipedCardId.current === card.id) return;

        const { dx, dy } = gs;

        // Tiny movement = tap → open detail modal
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) {
          pan.setValue({ x: 0, y: 0 });
          setModalCardId(card.id);
          return;
        }

        if (Math.abs(dx) <= SWIPE_THRESHOLD || Math.abs(dx) <= Math.abs(dy)) {
          resetCard();
          return;
        }

        const liked = dx > 0;
        swipedCardId.current = card.id;
        setSpotSaveFailed(false);
        Animated.timing(pan, {
          toValue: { x: liked ? width * 1.5 : -width * 1.5, y: dy },
          duration: 220,
          useNativeDriver: false,
        }).start(async ({ finished }) => {
          if (!finished) {
            swipedCardId.current = null;
            pan.setValue({ x: 0, y: 0 });
            return;
          }

          if (liked) {
            try {
              await saveSelectedSpot(userId, card);
            } catch {
              setSpotSaveFailed(true);
              pan.setValue({ x: 0, y: 0 });
              swipedCardId.current = null;
              return;
            }
            void saveTagsRef.current(card.tags);
          }
          setCurrentIndex((index) => index + 1);
        });
      },
    });
  }, [pan, userId]);

  // ── Derived state ──────────────────────────────────────────────────────────
  const displayName =
    profile?.username || user?.user_metadata?.name || "Traveller";
  const avatarInitial = displayName[0]?.toUpperCase() ?? "T";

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
          showGesture={isTop && isFocused && !panelVisible && showGesture}
          pan={pan}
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

      {spotSaveFailed ? (
        <View style={styles.hintRow}>
          <Text style={styles.saveError} accessibilityLiveRegion="polite">
            Couldn’t save this spot. Swipe right to retry.
          </Text>
        </View>
      ) : unsavedTags.length > 0 ? (
        <View style={styles.hintRow}>
          <Text style={styles.saveError} accessibilityLiveRegion="polite">
            Couldn’t save liked tags.
          </Text>
          <TouchableOpacity
            accessibilityRole="button"
            hitSlop={10}
            onPress={() => {
              setUnsavedTags((current) =>
                current.filter((tag) => !unsavedTags.includes(tag)),
              );
              void saveTags(unsavedTags);
            }}
          >
            <Text style={styles.retryButton}>Retry</Text>
          </TouchableOpacity>
        </View>
      ) : !loadingInitial && topCard ? (
        <View style={styles.hintRow}>
          <Text style={styles.hint}>← Skip · Tap for details · Like →</Text>
          {loadingMore && (
            <Text style={styles.fetchingMore}>· fetching more…</Text>
          )}
        </View>
      ) : null}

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
  swipeLabel: {
    position: "absolute",
    top: 24,
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderWidth: 2,
    borderRadius: 8,
    backgroundColor: "rgba(15,23,42,0.8)",
    fontSize: 22,
    fontWeight: "800",
  },
  likeLabel: {
    left: 20,
    color: "#86efac",
    borderColor: "#86efac",
  },
  skipLabel: {
    right: 20,
    color: "#fca5a5",
    borderColor: "#fca5a5",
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
  saveError: {
    fontSize: 12,
    color: "#b91c1c",
  },
  retryButton: {
    fontSize: 12,
    fontWeight: "700",
    color: "#1d4ed8",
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
