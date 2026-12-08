"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BookOpen, Plus, Search, SlidersHorizontal } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { buttonVariants, Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Pagination } from "@/components/ui/pagination";
import { ResourceCardSkeleton } from "@/components/ui/skeleton";
import { ResourceCard, type ResourceCardItem } from "@/components/resources/resource-card";
import { CONDITION_OPTIONS } from "@/lib/validators/resource";
import type { CategoryRow } from "@/types/database";

interface Filters {
  q: string;
  category: string;
  sharing_type: string;
  condition: string;
  availability: string;
  sort: string;
}

export function ExploreClient({
  items,
  totalCount,
  page,
  pageSize,
  categories,
  isAuthenticated,
  initialFilters,
}: {
  items: ResourceCardItem[];
  totalCount: number;
  page: number;
  pageSize: number;
  categories: CategoryRow[];
  isAuthenticated: boolean;
  initialFilters: Filters;
}) {
  const router = useRouter();
  const [searchText, setSearchText] = React.useState(initialFilters.q);
  const [isPending, startTransition] = React.useTransition();

  const filters = initialFilters;

  function pushFilters(next: Filters, nextPage = 1) {
    const sp = new URLSearchParams();
    if (next.q.trim()) sp.set("q", next.q.trim());
    if (next.category) sp.set("category", next.category);
    if (next.sharing_type) sp.set("sharing_type", next.sharing_type);
    if (next.condition) sp.set("condition", next.condition);
    if (next.availability && next.availability !== "available") {
      sp.set("availability", next.availability);
    }
    if (next.sort && next.sort !== "newest") sp.set("sort", next.sort);
    if (nextPage > 1) sp.set("page", String(nextPage));

    startTransition(() => {
      router.push(sp.toString() ? `/explore?${sp.toString()}` : "/explore");
    });
  }

  // Debounced search
  React.useEffect(() => {
    if (searchText === initialFilters.q) return;
    const t = setTimeout(() => {
      pushFilters({ ...initialFilters, q: searchText }, 1);
    }, 320);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchText]);

  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-3xl font-extrabold text-[#F2F0E9]">Explore Campus Resources</h1>
          <p className="mt-1 text-sm text-[#F2F0E9]/70">
            {totalCount} {totalCount === 1 ? "resource" : "resources"} shared by SNPSU students
            {!isAuthenticated && " · Sign in to send borrow or exchange requests"}
          </p>
        </div>

        <Link
          href={isAuthenticated ? "/my-listings/new" : "/login"}
          className={buttonVariants({ variant: "primary", size: "md" })}
        >
          <Plus className="h-4 w-4" />
          Share a Resource
        </Link>
      </div>

      {/* Filters Toolbar */}
      <div className="bb-glass p-4 sm:p-5 space-y-4">
        <div className="grid gap-3 md:grid-cols-12">
          <div className="md:col-span-4">
            <Input
              aria-label="Search resources"
              placeholder="Search textbooks, Casio, Arduino..."
              leadingIcon={<Search className="h-4 w-4" />}
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
            />
          </div>
          <div className="md:col-span-2">
            <Select
              aria-label="Filter by category"
              value={filters.category}
              onChange={(e) => {
                pushFilters({ ...filters, q: searchText, category: e.target.value }, 1);
              }}
              placeholder="All Categories"
              options={categories.map((c) => ({ value: c.slug, label: c.name }))}
            />
          </div>
          <div className="md:col-span-2">
            <Select
              aria-label="Filter by sharing type"
              value={filters.sharing_type}
              onChange={(e) => {
                pushFilters({ ...filters, q: searchText, sharing_type: e.target.value }, 1);
              }}
              placeholder="All Sharing Types"
              options={[
                { value: "lend", label: "Lend" },
                { value: "borrow", label: "Borrow (Wanted)" },
                { value: "exchange", label: "Exchange" },
                { value: "donate", label: "Donate" },
              ]}
            />
          </div>
          <div className="md:col-span-2">
            <Select
              aria-label="Filter by condition"
              value={filters.condition}
              onChange={(e) => {
                pushFilters({ ...filters, q: searchText, condition: e.target.value }, 1);
              }}
              placeholder="Any Condition"
              options={CONDITION_OPTIONS.map((c) => ({ value: c.value, label: c.label }))}
            />
          </div>
          <div className="md:col-span-2">
            <Select
              aria-label="Sort resources"
              value={filters.sort}
              onChange={(e) => {
                pushFilters({ ...filters, q: searchText, sort: e.target.value }, 1);
              }}
              options={[
                { value: "newest", label: "Newest First" },
                { value: "title_asc", label: "Title A–Z" },
                { value: "value_desc", label: "Highest Value" },
              ]}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="h-3.5 w-3.5 text-[#B9F12F]" />
            <button
              type="button"
              onClick={() => {
                pushFilters(
                  {
                    ...filters,
                    q: searchText,
                    availability: filters.availability === "available" ? "all" : "available",
                  },
                  1
                );
              }}
              className="bb-focus-ring rounded-full border border-white/15 px-3 py-1 text-[#F2F0E9]/80 hover:border-[#B9F12F]/45 cursor-pointer"
            >
              Showing:{" "}
              <span className="font-semibold text-[#B9F12F]">
                {filters.availability === "available" ? "Available only" : "All active"}
              </span>
            </button>
          </div>

          {(searchText || filters.category || filters.sharing_type || filters.condition) && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setSearchText("");
                pushFilters(
                  {
                    q: "",
                    category: "",
                    sharing_type: "",
                    condition: "",
                    availability: "available",
                    sort: "newest",
                  },
                  1
                );
              }}
            >
              Reset filters
            </Button>
          )}
        </div>
      </div>

      {/* Results Grid */}
      {isPending ? (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <ResourceCardSkeleton key={idx} />
          ))}
        </div>
      ) : items.length > 0 ? (
        <>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((item) => (
              <ResourceCard key={item.id} item={item} />
            ))}
          </div>
          <Pagination
            page={page}
            totalPages={totalPages}
            onPageChange={(nextPage) => pushFilters(filters, nextPage)}
          />
        </>
      ) : (
        <EmptyState
          icon={<BookOpen className="h-6 w-6" />}
          title="No matching resources found"
          description="Try clearing a filter or be the first student on campus to list this item."
          action={
            <Link
              href={isAuthenticated ? "/my-listings/new" : "/register"}
              className={buttonVariants({ variant: "primary" })}
            >
              {isAuthenticated ? "List a Resource" : "Join BORROWBUD"}
            </Link>
          }
        />
      )}
    </div>
  );
}
