import { useState, useEffect, useRef, useCallback } from "react";
import { DestinationCard, Preferences } from "@/types/database";
import { DestinationServices } from "@/services/destinationService";
import { scoreDestination } from "@/utils/tagScoring";

const BATCH_SIZE = 3;
const LOOKAHEAD = 2;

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
): DestinationCard[] {
  if (!prefs) return batch;

  const userLat = prefs.location_when_in_use_permission
    ? prefs.location?.latitude ?? null
    : null;
  const userLon = prefs.location_when_in_use_permission
    ? prefs.location?.longitude ?? null
    : null;

  return [...batch].sort(
    (a, b) =>
      scoreDestination(b, prefs, userLat, userLon) -
      scoreDestination(a, prefs, userLat, userLon),
  );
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

        const sorted = scoreAndSort(data, preferences);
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
    // Only re-run on mount. Preferences changing after mount doesn't re-fetch —
    // it would reset the deck. The scoring on the already-loaded cards won't
    // change retroactively, which is fine: scoring applies to each incoming batch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── Lookahead trigger ──────────────────────────────────────────────────────
  // Fires fetchMore whenever the user is within LOOKAHEAD cards of the end of
  // the loaded buffer.
  const fetchMore = useCallback(async () => {
    if (isFetchingRef.current || !hasMore) return;
    isFetchingRef.current = true;
    setLoadingMore(true);

    try {
      const { data, hasMore: more } = await DestinationServices.fetchBatch(
        BATCH_SIZE,
        offsetRef.current,
      );

      const sorted = scoreAndSort(data, preferences);
      setCards((prev) => [...prev, ...sorted]);
      offsetRef.current += data.length;
      setHasMore(more);
    } catch (err: any) {
      setError(err.message ?? "Failed to load more destinations");
    } finally {
      setLoadingMore(false);
      isFetchingRef.current = false;
    }
  }, [hasMore, preferences]);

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
