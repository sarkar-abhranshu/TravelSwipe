import { Redirect } from "expo-router";
import { ActivityIndicator } from "react-native";
import { useAuth } from "@/context/AuthContext";
import SelectedSpotsScreen from "@/screens/SelectedSpotsScreen";

export default function SelectedSpots() {
  const { user, isLoading } = useAuth();

  if (isLoading) return <ActivityIndicator accessibilityLabel="Loading" />;
  if (!user) return <Redirect href="/login" />;

  return <SelectedSpotsScreen key={user.id} userId={user.id} />;
}
