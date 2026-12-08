import { supabase } from "@/utils/supabase";

const MAX_UPDATE_ATTEMPTS = 3;

export async function appendPreferredTags(
  userId: string,
  tags: string[],
): Promise<string[]> {
  for (let attempt = 0; attempt < MAX_UPDATE_ATTEMPTS; attempt++) {
    const { data: preferences, error: readError } = await supabase
      .from("preferences")
      .select("preferred_tags")
      .eq("user_id", userId)
      .single<{ preferred_tags: (string | null)[] | null }>();

    if (readError) throw readError;

    const currentTags = preferences.preferred_tags;
    const existingTags = new Set(currentTags?.filter((tag) => tag !== null));
    const mergedTags = [...new Set([...existingTags, ...tags])];
    if (
      mergedTags.length === existingTags.size &&
      existingTags.size === currentTags?.length
    ) {
      return mergedTags;
    }

    // Only replace the array we read. If another device changed it, merge again.
    const update = supabase
      .from("preferences")
      .update({ preferred_tags: mergedTags })
      .eq("user_id", userId);

    if (currentTags === null) {
      update.is("preferred_tags", null);
    } else {
      // PostgREST expects a PostgreSQL array literal for array equality.
      const arrayItems = currentTags.map((tag) =>
        tag === null ? "NULL" : `"${tag.replace(/[\\"]/g, "\\$&")}"`,
      );
      update.eq("preferred_tags", `{${arrayItems.join(",")}}`);
    }

    const { data: saved, error: updateError } = await update
      .select("preferred_tags")
      .maybeSingle<{ preferred_tags: string[] }>();

    if (updateError) throw updateError;
    if (saved) return saved.preferred_tags;
  }

  throw new Error("Preferences changed while saving liked tags.");
}
