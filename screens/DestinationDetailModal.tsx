import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  Image,
  StyleSheet,
  Modal,
  TouchableOpacity,
  ScrollView,
  Dimensions,
  StatusBar,
  Platform,
  ActivityIndicator,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { BlurView } from "expo-blur";
import { DestinationDetail } from "@/types/database";
import { DestinationServices } from "@/services/destinationService";
import { destinationImageSource } from "@/utils/destinationImageSource";

const { width, height } = Dimensions.get("window");
const IMAGE_HEIGHT = height * 0.52;

interface Props {
  destinationId: string | null;
  visible: boolean;
  onClose: () => void;
}

const MetaPill = ({ label, value }: { label: string; value: string }) => (
  <View style={styles.pillWrapper}>
    <BlurView intensity={60} tint="light" style={styles.pill}>
      <Text style={styles.pillLabel}>{label}</Text>
      <Text style={styles.pillValue}>{value}</Text>
    </BlurView>
  </View>
);

const DestinationDetailModal = ({ destinationId, visible, onClose }: Props) => {
  const [destination, setDestination] = useState<DestinationDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!destinationId || !visible) return;

    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);
      try {
        const detail = await DestinationServices.fetchDetail(destinationId!);
        if (!cancelled) setDestination(detail);
      } catch (err: any) {
        if (!cancelled) setError(err.message ?? "Failed to load destination");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [destinationId, visible]);

  // Clear stale data when modal closes so the next open starts fresh visually
  useEffect(() => {
    if (!visible) {
      setDestination(null);
      setError(null);
    }
  }, [visible]);

  const renderContent = () => {
    if (loading) {
      return (
        <View style={styles.centeredState}>
          <ActivityIndicator size="large" color="#1877F2" />
          <Text style={styles.loadingText}>Loading destination…</Text>
        </View>
      );
    }

    if (error) {
      return (
        <View style={styles.centeredState}>
          <Text style={styles.errorEmoji}>⚠️</Text>
          <Text style={styles.errorTitle}>Couldn't load this destination</Text>
          <Text style={styles.errorBody}>{error}</Text>
        </View>
      );
    }

    if (!destination) return null;

    const {
      name,
      image_url,
      trip_duration_min,
      trip_duration_max,
      short_description,
      full_description,
      tags,
      region,
      country,
    } = destination;

    const durationLabel = `${trip_duration_min}–${trip_duration_max} days`;
    const locationLabel = region ? `${region}, ${country}` : country;

    return (
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        bounces
      >
        {/* ── Hero image ── */}
        <View style={styles.heroContainer}>
          <Image
            source={
              destinationImageSource(destination.image_url)
            }
            style={styles.heroImage}
            resizeMode="cover"
          />

          <LinearGradient
            colors={["transparent", "rgba(255,255,255,0.72)", "#ffffff"]}
            locations={[0.45, 0.78, 1]}
            style={styles.heroGradient}
          />

          <TouchableOpacity
            style={styles.closeBtn}
            onPress={onClose}
            activeOpacity={0.8}
          >
            <BlurView intensity={55} tint="dark" style={styles.closeBtnBlur}>
              <Text style={styles.closeBtnText}>✕</Text>
            </BlurView>
          </TouchableOpacity>
        </View>

        {/* ── Content ── */}
        <View style={styles.contentCard}>
          <Text style={styles.destinationName}>{name}</Text>

          <View style={styles.metaRow}>
            <MetaPill label="Location" value={locationLabel} />
            <MetaPill label="Ideal trip" value={durationLabel} />
          </View>

          {tags && tags.length > 0 && (
            <View style={styles.tagRow}>
              {tags.map((tag) => (
                <View key={tag} style={styles.tag}>
                  <Text style={styles.tagText}>{tag}</Text>
                </View>
              ))}
            </View>
          )}

          <Text style={styles.shortDesc}>{short_description}</Text>
          <Text style={styles.longDesc}>{full_description}</Text>
        </View>
      </ScrollView>
    );
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <StatusBar
        barStyle="light-content"
        translucent
        backgroundColor="transparent"
      />
      <View style={styles.root}>
        {/* Close button floats above content while loading/error so user can always dismiss */}
        {(loading || error) && (
          <TouchableOpacity
            style={styles.closeBtnAbsolute}
            onPress={onClose}
            activeOpacity={0.8}
          >
            <BlurView intensity={55} tint="dark" style={styles.closeBtnBlur}>
              <Text style={styles.closeBtnText}>✕</Text>
            </BlurView>
          </TouchableOpacity>
        )}
        {renderContent()}
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: "#ffffff",
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingBottom: 48,
  },

  // ── Loading / error states ──
  centeredState: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 32,
    marginTop: Platform.OS === "ios" ? 80 : 60,
  },
  loadingText: {
    marginTop: 14,
    fontSize: 14,
    color: "#64748b",
  },
  errorEmoji: {
    fontSize: 40,
    marginBottom: 12,
  },
  errorTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#0f172a",
    marginBottom: 6,
  },
  errorBody: {
    fontSize: 14,
    color: "#64748b",
    textAlign: "center",
  },

  // Floating close button for loading/error state (no hero image behind it)
  closeBtnAbsolute: {
    position: "absolute",
    top: Platform.OS === "ios" ? 56 : 40,
    left: 18,
    borderRadius: 20,
    overflow: "hidden",
    zIndex: 10,
  },

  // ── Hero ──
  heroContainer: {
    width,
    height: IMAGE_HEIGHT,
  },
  heroImage: {
    width: "100%",
    height: "100%",
  },
  heroGradient: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    height: IMAGE_HEIGHT * 0.55,
  },
  closeBtn: {
    position: "absolute",
    top: Platform.OS === "ios" ? 56 : 40,
    left: 18,
    borderRadius: 20,
    overflow: "hidden",
  },
  closeBtnBlur: {
    width: 38,
    height: 38,
    alignItems: "center",
    justifyContent: "center",
  },
  closeBtnText: {
    color: "#fff",
    fontSize: 15,
    fontWeight: "600",
  },

  // ── Content ──
  contentCard: {
    marginTop: -24,
    paddingHorizontal: 22,
    paddingTop: 4,
    backgroundColor: "#ffffff",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
  },
  destinationName: {
    fontSize: 30,
    fontWeight: "800",
    color: "#0f172a",
    letterSpacing: -0.5,
    marginBottom: 14,
  },

  // Meta pills
  metaRow: {
    flexDirection: "row",
    gap: 10,
    marginBottom: 14,
  },
  pillWrapper: {
    borderRadius: 14,
    overflow: "hidden",
  },
  pill: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    flexDirection: "column",
    alignItems: "flex-start",
    minWidth: 120,
    backgroundColor: "rgba(240,244,248,0.6)",
  },
  pillLabel: {
    fontSize: 11,
    fontWeight: "600",
    color: "#64748b",
    letterSpacing: 0.3,
    marginBottom: 2,
  },
  pillValue: {
    fontSize: 15,
    fontWeight: "700",
    color: "#0f172a",
  },

  // Tags
  tagRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 16,
  },
  tag: {
    backgroundColor: "#e0f2fe",
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  tagText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#0369a1",
  },

  // Descriptions
  shortDesc: {
    fontSize: 15,
    fontWeight: "600",
    color: "#1e293b",
    lineHeight: 22,
    marginBottom: 10,
  },
  longDesc: {
    fontSize: 14,
    color: "#475569",
    lineHeight: 22,
    marginBottom: 28,
  },
});

export default DestinationDetailModal;
