import type { User } from "@supabase/supabase-js";
import type { AuthUser } from "./types";

export function mapAuthUser(user: User): AuthUser {
  const metadata = user.user_metadata;

  return {
    id: user.id,
    email: user.email ?? null,
    name: metadata.full_name ?? metadata.name ?? null,
    avatarUrl: metadata.avatar_url ?? metadata.picture ?? null,
    username: metadata.user_name ?? metadata.preferred_username ?? null,
  };
}
