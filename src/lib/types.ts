export type SourceType = "tiktok" | "instagram" | "youtube" | "web" | "mine";

export type Ingredient = {
  group: string | null;
  qty: string;
  item: string;
};

/** An ingredient as it comes out of an import, before the user has checked it. */
export type DraftIngredient = Ingredient & {
  /** Where Gemini found it: caption, audio, on screen, page, guess. */
  source?: string;
  flagged?: boolean;
  note?: string;
};

export type Step = {
  text: string;
  timer_minutes: number | null;
};

export type Folder = { id: string; name: string };

export type Recipe = {
  id: string;
  folder_id: string | null;
  title: string;
  source_type: SourceType;
  source_url: string | null;
  source_author: string | null;
  servings: string | null;
  prep: string | null;
  cook: string | null;
  ingredients: Ingredient[];
  steps: Step[];
  times_made: number;
  created_at: string;
};

/** What the recipe form edits and saveRecipe stores. */
export type RecipeInput = {
  title: string;
  folder_id: string | null;
  source_type: SourceType;
  source_url: string | null;
  source_author: string | null;
  servings: string;
  prep: string;
  cook: string;
  ingredients: DraftIngredient[];
  steps: Step[];
};

export const SOURCE_LABEL: Record<SourceType, string> = {
  tiktok: "TIKTOK",
  instagram: "INSTA",
  youtube: "YOUTUBE",
  web: "BLOG",
  mine: "MINE",
};

export const SOURCE_NAME: Record<SourceType, string> = {
  tiktok: "tiktok",
  instagram: "instagram",
  youtube: "youtube",
  web: "the web",
  mine: "you",
};
