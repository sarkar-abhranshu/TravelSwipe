import AsyncStorage from "@react-native-async-storage/async-storage";
import type { DestinationCard } from "@/types/database";

type SelectedSpot = Pick<
  DestinationCard,
  "id" | "name" | "image_url" | "short_description"
>;

const storageKey = (userId: string) => `selected-spots:${userId}`;
let writeQueue = Promise.resolve();

async function readSpots(userId: string): Promise<SelectedSpot[]> {
  const stored = await AsyncStorage.getItem(storageKey(userId));
  return stored === null ? [] : JSON.parse(stored);
}

export async function loadSelectedSpots(userId: string) {
  await writeQueue;
  return readSpots(userId);
}

export function saveSelectedSpot(userId: string, spot: SelectedSpot) {
  const write = writeQueue.then(async () => {
    const { id, name, image_url, short_description } = spot;
    const saved = await readSpots(userId);
    const updated = [
      { id, name, image_url, short_description },
      ...saved.filter((item) => item.id !== id),
    ];
    await AsyncStorage.setItem(storageKey(userId), JSON.stringify(updated));
  });
  writeQueue = write.catch(() => {});
  return write;
}
