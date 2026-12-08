import type { ImageSourcePropType } from "react-native";

export function destinationImageSource(
  imageUrl: string | null,
): ImageSourcePropType {
  const uri = imageUrl?.trim();

  if (!uri) {
    return require("../assets/mountain.jpg");
  }

  if (/^https:\/\/(thumb|upload)\.wikimedia\.org\//i.test(uri)) {
    return {
      uri,
      headers: {
        "User-Agent":
          "TravelSwipe/1.0 (+https://github.com/sarkar-abhranshu/TravelSwipe)"
      },
    };
  }

  return { uri };
}
