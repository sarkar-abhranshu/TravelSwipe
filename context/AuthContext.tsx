import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { authService, configureGoogleSignin } from "@/services/authService";
import { appendPreferredTags } from "@/services/preferenceService";
import { supabase } from "@/utils/supabase";
import { Profile, Preferences } from "@/types/database";

interface AuthContextType {
  user: any | null;
  profile: Profile | null;
  preferences: Preferences | null;
  isLoading: boolean;
  login: (identifier: string, password: string) => Promise<void>;
  loginWithGoogle: () => Promise<void>;
  signup: (email: string, password: string, username?: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  addPreferredTags: (tags: string[]) => Promise<string[] | undefined>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
  const [user, setUser] = useState<any | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const tagWriteQueue = useRef<Promise<unknown>>(Promise.resolve());
  const userId: string | undefined = user?.id;

  // Fetches the profile row and its associated preferences row, then merges
  // them so callers can access profile.preferences in one place.
  const fetchProfile = async (userId: string) => {
    try {
      const [{ data: profileData, error: profileError }, { data: prefsData }] =
        await Promise.all([
          supabase
            .from("profiles")
            .select("*")
            .eq("user_id", userId)
            .maybeSingle(),
          supabase
            .from("preferences")
            .select("*")
            .eq("user_id", userId)
            .maybeSingle(),
        ]);

      if (profileError && profileError.code !== "PGRST116") {
        throw profileError;
      }

      if (!profileData) {
        setProfile(null);
        return;
      }

      setProfile({
        ...profileData,
        preferences: (prefsData as Preferences | null) ?? null,
      });
    } catch (error) {
      console.error("Error fetching profile:", error);
      setProfile(null);
    }
  };

  useEffect(() => {
    configureGoogleSignin();
    checkAuth();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (session?.user) {
        setUser(session.user);
        await fetchProfile(session.user.id);
      } else {
        setUser(null);
        setProfile(null);
      }
      setIsLoading(false);
    });

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  const checkAuth = async () => {
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      setUser(session?.user ?? null);

      if (session?.user) {
        await fetchProfile(session.user.id);
      }
    } catch (error) {
      throw new Error("Auth check failed" + error);
    } finally {
      setIsLoading(false);
    }
  };

  const login = async (identifier: string, password: string) => {
    try {
      await authService.login(identifier, password);
      const user = await authService.getUser();
      setUser(user);
      if (user) {
        await fetchProfile(user.id);
      }
      console.log("User logged in", user);
    } catch (error) {
      throw new Error("Login failed" + error);
    }
  };

  const loginWithGoogle = async () => {
    try {
      const data = await authService.loginWithGoogle();
      setUser(data.user);
      if (data.user) {
        await fetchProfile(data.user.id);
      }
    } catch (error) {
      throw error;
    }
  };

  const signup = async (email: string, password: string, username?: string) => {
    const data = await authService.signup(email, password, username);

    if (data.session) {
      setUser(data.user);
      if (data.user) {
        await fetchProfile(data.user.id);
      }
      console.log("User signed up with session:", data.user?.email);
    } else {
      throw new Error("Signup failed - no user data returned");
    }
  };

  const logout = async () => {
    try {
      await authService.logout();
      setUser(null);
      setProfile(null);
    } catch (error) {
      throw new Error("Logout failed" + error);
    }
  };

  const refreshProfile = async () => {
    const currentUserId = user?.id;
    if (currentUserId) {
      await fetchProfile(currentUserId);
    } else {
      const { data: { session } } = await supabase.auth.getSession();
      if (session?.user?.id) {
        await fetchProfile(session.user.id);
      }
    }
  };

  const addPreferredTags = useCallback(async (tags: string[]) => {
    if (tags.length === 0) {
      await tagWriteQueue.current;
      return;
    }
    if (!userId) throw new Error("Sign in to save liked tags.");

    const write = tagWriteQueue.current.then(async () => {
      const preferredTags = await appendPreferredTags(userId, tags);
      setProfile((current) => {
        if (!current || current.user_id !== userId || !current.preferences) {
          return current;
        }
        return {
          ...current,
          preferences: { ...current.preferences, preferred_tags: preferredTags },
        };
      });
      return preferredTags;
    });

    // A failed write can be retried without blocking the next swipe.
    tagWriteQueue.current = write.catch(() => {});
    return write;
  }, [userId]);

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        preferences: profile?.preferences ?? null,
        isLoading,
        login,
        signup,
        logout,
        loginWithGoogle,
        refreshProfile,
        addPreferredTags,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
};
