import { queryOptions, useQuery } from "@tanstack/react-query";
import { useAuth } from "@/lib/AuthContext";
import { getMyProfile } from "@/lib/profile-fns";
import { displayNameOf, photoOf } from "@/lib/profile";

export const myProfileQuery = (email) =>
  queryOptions({
    queryKey: ["profile", "me", email || "anon"],
    queryFn: () => getMyProfile(),
    enabled: Boolean(email),
    staleTime: 30_000,
    retry: false,
  });

// The signed-in player's profile, shared by the header, sidebar and my page so a
// saved nickname or photo shows up everywhere at once.
export function useMyProfile() {
  const { user } = useAuth();
  const { data, isLoading } = useQuery(myProfileQuery(user?.email));
  const profile = data ?? null;
  return {
    user,
    profile,
    name: displayNameOf(profile, user),
    photo: photoOf(profile),
    avatarColor: profile?.avatar_color || "cyan",
    loading: isLoading,
  };
}