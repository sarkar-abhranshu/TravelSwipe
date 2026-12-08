import { useAuth } from "@/context/AuthContext";
import { Redirect } from "expo-router";
import { Text } from "react-native";
import HomeScreen from "@/screens/HomeScreen";


export default function Home() {
  const { user, profile, isLoading } = useAuth();

  if (isLoading) {
    return <Text>Loading...</Text>;
  }

  if (!user) {
    return <Redirect href="/login" />;
  }

  if (!profile?.onboarding_completed) {
    return <Redirect href="/onboarding" />;
  }

  const prefs = profile?.preferences;

  const hasBasicPreferences = prefs &&
    prefs.location_when_in_use_permission !== null &&
    prefs.location !== null &&
    prefs.fardest !== null &&
    prefs.trip_duration !== null &&
    prefs.preferred_tags?.length > 0;

  if (!prefs || !hasBasicPreferences) {
    return <Redirect href="/preferences" />;
  }

  if (!profile?.preferences_completed) {
    return <Redirect href="/vibescreen" />;
  }

  return <HomeScreen />;
}
