"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Folder, Ingredient, RecipeInput, SourceType, Step } from "@/lib/types";

const SOURCES: SourceType[] = ["tiktok", "instagram", "youtube", "web", "mine"];
const clip = (s: unknown, n: number) => (typeof s === "string" ? s.trim().slice(0, n) : "");

function clean(input: RecipeInput) {
  const title = clip(input.title, 200);
  if (!title) throw new Error("Give it a name first.");
  const ingredients: Ingredient[] = (input.ingredients ?? [])
    .map((i) => ({ group: clip(i.group, 60) || null, qty: clip(i.qty, 60), item: clip(i.item, 200) }))
    .filter((i) => i.item || i.qty)
    .slice(0, 100);
  const steps: Step[] = (input.steps ?? [])
    .map((s) => {
      const minutes = Number(s.timer_minutes);
      return { text: clip(s.text, 2000), timer_minutes: minutes > 0 && minutes < 24 * 60 ? minutes : null };
    })
    .filter((s) => s.text)
    .slice(0, 60);
  return {
    title,
    folder_id: input.folder_id || null,
    source_type: SOURCES.includes(input.source_type) ? input.source_type : "mine",
    source_url: clip(input.source_url, 2000) || null,
    source_author: clip(input.source_author, 200) || null,
    servings: clip(input.servings, 30) || null,
    prep: clip(input.prep, 30) || null,
    cook: clip(input.cook, 30) || null,
    ingredients,
    steps,
  };
}

export async function saveRecipe(
  input: RecipeInput,
  id?: string,
): Promise<{ id: string } | { error: string }> {
  let row;
  try {
    row = clean(input);
  } catch (e) {
    return { error: (e as Error).message };
  }
  const supabase = await createClient();
  const query = id
    ? supabase.from("recipes").update(row).eq("id", id).select("id").single()
    : supabase.from("recipes").insert(row).select("id").single();
  const { data, error } = await query;
  if (error || !data) return { error: "Couldn’t save that. Try again?" };
  revalidatePath("/");
  revalidatePath(`/recipes/${data.id}`);
  return { id: data.id };
}

export async function deleteRecipe(id: string) {
  const supabase = await createClient();
  await supabase.from("recipes").delete().eq("id", id);
  revalidatePath("/");
  redirect("/");
}

export async function createFolder(name: string): Promise<Folder | { error: string }> {
  const clean = clip(name, 60).toLowerCase();
  if (!clean) return { error: "Name the folder." };
  const supabase = await createClient();
  const { data, error } = await supabase.from("folders").insert({ name: clean }).select("id, name").single();
  if (error?.code === "23505") return { error: "You already have that folder." };
  if (error || !data) return { error: "Couldn’t make that folder." };
  revalidatePath("/");
  return data;
}

export async function setRecipeFolder(recipeId: string, folderId: string | null) {
  const supabase = await createClient();
  const { error } = await supabase.from("recipes").update({ folder_id: folderId }).eq("id", recipeId);
  revalidatePath("/");
  return error ? { error: "Couldn’t move it." } : { ok: true };
}

export async function markMade(recipeId: string): Promise<{ times_made: number } | { error: string }> {
  const supabase = await createClient();
  const { data: current } = await supabase.from("recipes").select("times_made").eq("id", recipeId).single();
  if (!current) return { error: "Recipe not found." };
  const times_made = current.times_made + 1;
  const { error } = await supabase.from("recipes").update({ times_made }).eq("id", recipeId);
  if (error) return { error: "Couldn’t save that." };
  revalidatePath("/");
  revalidatePath(`/recipes/${recipeId}`);
  return { times_made };
}
