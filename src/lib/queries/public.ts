import { isSupabaseConfigured } from "@/lib/env";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type { NavbarUser } from "@/components/layout/navbar";

export interface CampusImpactStats {
  totalResources: number;
  activeListings: number;
  completedBorrows: number;
  completedExchanges: number;
  completedDonations: number;
  registeredStudents: number;
  estimatedSavings: number | null;
  averageRating: number | null;
  reviewCount: number;
}

export interface PublicVoice {
  id: string;
  rating: number;
  comment: string;
  reviewerName: string;
  branchCode: string;
  academicYear: number;
  createdAt: string;
}

export async function getNavbarUser(): Promise<NavbarUser | null> {
  if (!isSupabaseConfigured()) return null;
  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return null;

    const [{ data: profile }, { count }] = await Promise.all([
      supabase
        .from("profiles")
        .select("id, full_name, avatar_url, role, status")
        .eq("id", user.id)
        .maybeSingle(),
      supabase
        .from("notifications")
        .select("*", { count: "exact", head: true })
        .eq("user_id", user.id)
        .eq("is_read", false),
    ]);

    if (!profile || profile.status === "suspended") return null;

    return {
      id: profile.id,
      fullName: profile.full_name,
      avatarUrl: profile.avatar_url,
      role: profile.role === "admin" ? "admin" : "student",
      unreadNotifications: count ?? 0,
    };
  } catch {
    return null;
  }
}

export async function getLandingData(): Promise<{
  stats: CampusImpactStats;
  voices: PublicVoice[];
}> {
  const emptyStats: CampusImpactStats = {
    totalResources: 0,
    activeListings: 0,
    completedBorrows: 0,
    completedExchanges: 0,
    completedDonations: 0,
    registeredStudents: 0,
    estimatedSavings: null,
    averageRating: null,
    reviewCount: 0,
  };

  if (!isSupabaseConfigured()) {
    return { stats: emptyStats, voices: [] };
  }

  try {
    const supabase = await createServerSupabaseClient();

    const [{ data: statsRow }, { data: reviewRows }] = await Promise.all([
      supabase.from("campus_impact_stats").select("*").maybeSingle(),
      supabase
        .from("reviews")
        .select(
          `
          id,
          rating,
          comment,
          created_at,
          reviewer:public_profiles!reviews_reviewer_id_fkey (
            full_name,
            branch_code,
            academic_year
          )
        `
        )
        .not("comment", "is", null)
        .order("created_at", { ascending: false })
        .limit(3),
    ]);

    const stats: CampusImpactStats = statsRow
      ? {
          totalResources: Number(statsRow.total_resources ?? 0),
          activeListings: Number(statsRow.active_listings ?? 0),
          completedBorrows: Number(statsRow.completed_borrows ?? 0),
          completedExchanges: Number(statsRow.completed_exchanges ?? 0),
          completedDonations: Number(statsRow.completed_donations ?? 0),
          registeredStudents: Number(statsRow.registered_students ?? 0),
          estimatedSavings:
            statsRow.estimated_savings !== null && statsRow.estimated_savings !== undefined
              ? Number(statsRow.estimated_savings)
              : null,
          averageRating:
            statsRow.average_rating !== null && statsRow.average_rating !== undefined
              ? Number(statsRow.average_rating)
              : null,
          reviewCount: Number(statsRow.review_count ?? 0),
        }
      : emptyStats;

    const voices: PublicVoice[] = (reviewRows ?? [])
      .filter((r) => Boolean(r.comment))
      .map((r) => {
        const rev = Array.isArray(r.reviewer) ? r.reviewer[0] : r.reviewer;
        return {
          id: r.id,
          rating: r.rating,
          comment: r.comment ?? "",
          reviewerName: rev?.full_name ?? "Student",
          branchCode: rev?.branch_code ?? "SNPSU",
          academicYear: Number(rev?.academic_year ?? 1),
          createdAt: r.created_at,
        };
      });

    return { stats, voices };
  } catch {
    return { stats: emptyStats, voices: [] };
  }
}
