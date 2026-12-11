import { useState, useEffect, useLayoutEffect, useRef, useCallback } from "react";
import { DestinationCard, Preferences } from "@/types/database";
import { DestinationServices } from "@/services/destinationService";
import { scoreDestination } from "@/utils/tagScoring";

const BATCH_SIZE = 3;
const LOOKAHEAD = 2;
const TEST_SWIPE_TAGS = __DEV__ && process.env.EXPO_PUBLIC_TEST_SWIPE_TAGS === "1";

interface UseDestinationsOptions {
  preferences: Preferences | null;
  currentIndex: number;
}

interface UseDestinationsReturn {
  cards: DestinationCard[];
  loadingInitial: boolean;
  loadingMore: boolean;
  hasMore: boolean;
  error: string | null;
}

function scoreAndSort(
  batch: DestinationCard[],
  prefs: Preferences | null,
  offset: number,
): DestinationCard[] {
  if (!prefs && !TEST_SWIPE_TAGS) return batch;

  const userLat = prefs?.location_when_in_use_permission
    ? prefs.location?.latitude ?? null
    : null;
  const userLon = prefs?.location_when_in_use_permission
    ? prefs.location?.longitude ?? null
    : null;

  const fetched = batch.map((card) => ({
    card,
    score: prefs ? scoreDestination(card, prefs, userLat, userLon) : null,
  }));
  const ranked = prefs
    ? [...fetched].sort((a, b) => (b.score ?? 0) - (a.score ?? 0))
    : fetched;

  if (TEST_SWIPE_TAGS && fetched.length > 0) {
    const log = {
      offset,
      preferences: prefs
        ? {
            preferredTags: prefs.preferred_tags,
            tripDuration: prefs.trip_duration,
            distancePreference: prefs.fardest ? "far" : "close",
            locationAvailableForScoring: userLat !== null && userLon !== null,
          }
        : null,
      fetched: fetched.map(({ card, score }) => ({
        id: card.id,
        name: card.name,
        tags: card.tags,
        score,
      })),
      deckOrder: ranked.map(({ card }) => ({ id: card.id, name: card.name })),
    };
    const batchNumber = Math.floor(offset / BATCH_SIZE) + 1;
    console.log(`[destination-batch] Batch ${batchNumber}: ${JSON.stringify(log)}`);
  }

  return prefs ? ranked.map(({ card }) => card) : batch;
}

export function useDestinations({
  preferences,
  currentIndex,
}: UseDestinationsOptions): UseDestinationsReturn {
  const [cards, setCards] = useState<DestinationCard[]>([]);
  const [loadingInitial, setLoadingInitial] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Track the DB offset (how many rows we've fetched total)
  const offsetRef = useRef(0);
  // Guard against concurrent fetches
  const isFetchingRef = useRef(false);
  const preferencesRef = useRef(preferences);

  useLayoutEffect(() => {
    preferencesRef.current = preferences;
  }, [preferences]);

  // ── Initial fetch ──────────────────────────────────────────────────────────
  useEffect(() => {
    let cancelled = false;

    async function fetchInitial() {
      if (isFetchingRef.current) return;
      isFetchingRef.current = true;
      setLoadingInitial(true);
      setError(null);

      try {
        const { data, hasMore: more } = await DestinationServices.fetchBatch(
          BATCH_SIZE,
          0,
        );
        if (cancelled) return;

        const sorted = scoreAndSort(data, preferencesRef.current, 0);
        setCards(sorted);
        offsetRef.current = data.length;
        setHasMore(more);
      } catch (err: any) {
        if (!cancelled) setError(err.message ?? "Failed to load destinations");
      } finally {
        if (!cancelled) {
          setLoadingInitial(false);
          isFetchingRef.current = false;
        }
      }
    }

    fetchInitial();
    return () => {
      cancelled = true;
    };
  }, []);

  // ── Lookahead trigger ──────────────────────────────────────────────────────
  // Fires fetchMore whenever the user is within LOOKAHEAD cards of the end of
  // the loaded buffer.
  const fetchMore = useCallback(async () => {
    if (isFetchingRef.current || !hasMore) return;
    isFetchingRef.current = true;
    setLoadingMore(true);
    const offset = offsetRef.current;

    try {
      const { data, hasMore: more } = await DestinationServices.fetchBatch(
        BATCH_SIZE,
        offset,
      );

      // Preferences may have changed during the fetch after a right swipe.
      const sorted = scoreAndSort(data, preferencesRef.current, offset);
      setCards((prev) => [...prev, ...sorted]);
      offsetRef.current += data.length;
      setHasMore(more);
    } catch (err: any) {
      setError(err.message ?? "Failed to load more destinations");
    } finally {
      setLoadingMore(false);
      isFetchingRef.current = false;
    }
  }, [hasMore]);

  useEffect(() => {
    if (loadingInitial) return;

    // currentIndex is 0-based; cards.length is the total loaded count.
    // Trigger when fewer than LOOKAHEAD cards remain after (and including) the
    // current card — i.e. the user is on card (length - LOOKAHEAD) or later.
    const remaining = cards.length - currentIndex;
    if (remaining <= LOOKAHEAD && hasMore && !isFetchingRef.current) {
      fetchMore();
    }
  }, [currentIndex, cards.length, loadingInitial, hasMore, fetchMore]);

  return { cards, loadingInitial, loadingMore, hasMore, error };
}
