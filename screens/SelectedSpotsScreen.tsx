import { useCallback, useState } from "react";
import { useFocusEffect, useRouter } from "expo-router";
import {
  ActivityIndicator,
  FlatList,
  Image,
  Pressable,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { loadSelectedSpots } from "@/services/selectedSpotsService";
import { destinationImageSource } from "@/utils/destinationImageSource";
import DestinationDetailModal from "./DestinationDetailModal";

type Spots = Awaited<ReturnType<typeof loadSelectedSpots>>;
type LoadState =
  | { status: "loading" | "error" }
  | { status: "ready"; spots: Spots };

export default function SelectedSpotsScreen({ userId }: { userId: string }) {
  const router = useRouter();
  const [state, setState] = useState<LoadState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [destinationId, setDestinationId] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      setState({ status: "loading" });
      loadSelectedSpots(userId).then(
        (spots) => {
          if (active) setState({ status: "ready", spots });
        },
        () => {
          if (active) setState({ status: "error" });
        },
      );
      return () => {
        active = false;
      };
    }, [attempt, userId]),
  );

  return (
    <SafeAreaView style={styles.screen}>
      <StatusBar barStyle="dark-content" />
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back to home"
          style={styles.backButton}
          onPress={() => {
            if (router.canGoBack()) router.back();
            else router.replace("/home");
          }}
        >
          <Ionicons name="chevron-back" size={24} color="#0f172a" />
        </Pressable>
        <Text accessibilityRole="header" style={styles.title}>Selected Spots</Text>
      </View>
      {state.status === "ready" ? (
        <FlatList
          data={state.spots}
          keyExtractor={(spot) => spot.id}
          contentContainerStyle={styles.list}
          ListEmptyComponent={
            <View style={styles.centered}>
              <Ionicons name="heart-outline" size={36} color="#1877F2" />
              <Text style={styles.stateTitle}>No selected spots yet</Text>
              <Text style={styles.stateBody}>
                Swipe right on a destination to save it here.
              </Text>
            </View>
          }
          renderItem={({ item }) => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`View ${item.name}`}
              style={styles.spot}
              onPress={() => setDestinationId(item.id)}
            >
              <Image source={destinationImageSource(item.image_url)} style={styles.image} />
              <View style={styles.spotCopy}>
                <Text style={styles.spotName}>{item.name}</Text>
                <Text style={styles.description} numberOfLines={2}>
                  {item.short_description}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color="#64748b" />
            </Pressable>
          )}
        />
      ) : (
        <View style={styles.centered}>
          {state.status === "loading" ? (
            <ActivityIndicator size="large" color="#1877F2" accessibilityLabel="Loading selected spots" />
          ) : (
            <>
              <Text style={styles.stateTitle}>Couldn’t load selected spots</Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => setAttempt((current) => current + 1)}
              >
                <Text style={styles.retry}>Try again</Text>
              </Pressable>
            </>
          )}
        </View>
      )}
      <DestinationDetailModal
        destinationId={destinationId}
        visible={destinationId !== null}
        onClose={() => setDestinationId(null)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#f0f4f8" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  backButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "#fff",
    alignItems: "center",
    justifyContent: "center",
  },
  title: { fontSize: 26, fontWeight: "800", color: "#0f172a" },
  list: { flexGrow: 1, gap: 12, paddingHorizontal: 20, paddingVertical: 12 },
  spot: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 10,
    borderRadius: 16,
    backgroundColor: "#fff",
  },
  image: { height: 72, width: 72, borderRadius: 10, backgroundColor: "#e2e8f0" },
  spotCopy: { flex: 1, gap: 4 },
  spotName: { fontSize: 16, fontWeight: "700", color: "#0f172a" },
  description: { fontSize: 13, lineHeight: 18, color: "#475569" },
  centered: { flex: 1, alignItems: "center", justifyContent: "center", gap: 8, padding: 24 },
  stateTitle: { fontSize: 18, fontWeight: "700", color: "#0f172a", textAlign: "center" },
  stateBody: { fontSize: 14, color: "#475569", textAlign: "center" },
  retry: { padding: 10, color: "#1877F2", fontWeight: "700" },
});
