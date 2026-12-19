import { createClient } from "@/lib/supabase/server";
import type { Folder, Recipe } from "@/lib/types";

const RECIPE_COLUMNS =
  "id, folder_id, title, source_type, source_url, source_author, servings, prep, cook, ingredients, steps, times_made, created_at";

export async function getFolders(): Promise<Folder[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("folders").select("id, name").order("created_at");
  return data ?? [];
}

export async function getRecipes(): Promise<Recipe[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("recipes").select(RECIPE_COLUMNS).order("created_at", { ascending: false });
  return (data as Recipe[]) ?? [];
}

export async function getRecipe(id: string): Promise<Recipe | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const supabase = await createClient();
  const { data } = await supabase.from("recipes").select(RECIPE_COLUMNS).eq("id", id).maybeSingle();
  return (data as Recipe) ?? null;
}
