import { isSupabaseConfigured } from "@/lib/env";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type { BranchRow, CategoryRow } from "@/types/database";

const FALLBACK_BRANCHES: BranchRow[] = [
  { id: 1, code: "CSE", name: "Computer Science & Engineering" },
  { id: 2, code: "ISE", name: "Information Science & Engineering" },
  { id: 3, code: "AI&ML", name: "Artificial Intelligence & Machine Learning" },
  { id: 4, code: "DS", name: "Data Science" },
  { id: 5, code: "ECE", name: "Electronics & Communication Engineering" },
  { id: 6, code: "EEE", name: "Electrical & Electronics Engineering" },
  { id: 7, code: "ME", name: "Mechanical Engineering" },
  { id: 8, code: "CE", name: "Civil Engineering" },
];

const FALLBACK_CATEGORIES: CategoryRow[] = [
  { id: 1, name: "Textbooks", slug: "textbooks" },
  { id: 2, name: "Reference Books", slug: "reference-books" },
  { id: 3, name: "Calculators", slug: "calculators" },
  { id: 4, name: "Stationery", slug: "stationery" },
  { id: 5, name: "Drawing Instruments", slug: "drawing-instruments" },
  { id: 6, name: "Lab Equipment", slug: "lab-equipment" },
  { id: 7, name: "Electronics Components", slug: "electronics-components" },
  { id: 8, name: "Other Academic Resources", slug: "other-academic-resources" },
];

export async function getBranches(): Promise<BranchRow[]> {
  if (!isSupabaseConfigured()) return FALLBACK_BRANCHES;
  try {
    const supabase = await createServerSupabaseClient();
    const { data } = await supabase.from("branches").select("id, code, name").order("id");
    return data && data.length > 0 ? data : FALLBACK_BRANCHES;
  } catch {
    return FALLBACK_BRANCHES;
  }
}

export async function getCategories(): Promise<CategoryRow[]> {
  if (!isSupabaseConfigured()) return FALLBACK_CATEGORIES;
  try {
    const supabase = await createServerSupabaseClient();
    const { data } = await supabase.from("categories").select("id, name, slug").order("id");
    return data && data.length > 0 ? data : FALLBACK_CATEGORIES;
  } catch {
    return FALLBACK_CATEGORIES;
  }
}
