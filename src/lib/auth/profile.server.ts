import type { SupabaseClient, User } from "@supabase/supabase-js";

function readMetadataString(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }

  const normalized = value.trim();

  return normalized.length > 0 ? normalized : null;
}

export async function initializeProfile(supabase: SupabaseClient, user: User): Promise<void> {
  const metadata = user.user_metadata;

  const username =
    readMetadataString(metadata.user_name) ?? readMetadataString(metadata.preferred_username);

  const displayName =
    readMetadataString(metadata.full_name) ?? readMetadataString(metadata.name) ?? username;

  const avatarUrl = readMetadataString(metadata.avatar_url) ?? readMetadataString(metadata.picture);

  const { error } = await supabase.from("profiles").upsert(
    {
      id: user.id,
      username,
      display_name: displayName,
      avatar_url: avatarUrl,
    },
    {
      onConflict: "id",
      ignoreDuplicates: true,
    },
  );

  if (error) {
    console.error("[Profile Initialization Failed]", {
      code: error.code,
      message: error.message,
    });
    throw new Error("Unable to initialize user profile.");
  }
}
