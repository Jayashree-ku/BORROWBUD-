import Link from "next/link";
import { ArrowRight, BookOpen, Calendar, Tag } from "lucide-react";
import { GlassCard } from "@/components/ui/glass-card";
import { StatusPill } from "@/components/ui/status-pill";
import { env } from "@/lib/env";

export interface ResourceCardItem {
  id: string;
  title: string;
  description: string;
  image_path: string | null;
  condition: string;
  sharing_type: string;
  status: string;
  max_loan_days: number | null;
  category_name: string;
  owner_name: string;
  owner_branch: string;
  owner_year: number;
}

export function getResourceImageUrl(imagePath: string | null): string | null {
  if (!imagePath) return null;
  if (imagePath.startsWith("http")) return imagePath;
  if (!env.supabaseUrl) return null;
  return `${env.supabaseUrl}/storage/v1/object/public/resource-images/${imagePath}`;
}

export function ResourceCard({ item }: { item: ResourceCardItem }) {
  const imageUrl = getResourceImageUrl(item.image_path);

  return (
    <Link href={`/resources/${item.id}`} className="group block h-full">
      <GlassCard interactive className="flex h-full flex-col justify-between p-5">
        <div>
          <div className="relative h-44 w-full overflow-hidden rounded-2xl border border-white/10 bg-[#04141F]/80">
            {imageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={imageUrl}
                alt={item.title}
                className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
              />
            ) : (
              <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-[#F2F0E9]/40">
                <BookOpen className="h-9 w-9 text-[#B9F12F]/60" />
                <span className="text-[11px] font-medium">{item.category_name}</span>
              </div>
            )}
            <div className="absolute left-3 top-3 flex gap-1.5">
              <StatusPill status={item.sharing_type} />
            </div>
            <div className="absolute right-3 top-3">
              <StatusPill status={item.status} />
            </div>
          </div>

          <div className="mt-4 space-y-1.5">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#B9F12F]">
              <Tag className="h-3 w-3" />
              <span>{item.category_name}</span>
            </div>
            <h3 className="line-clamp-1 text-base font-bold text-[#F2F0E9] group-hover:text-[#B9F12F]">
              {item.title}
            </h3>
            <p className="line-clamp-2 text-xs leading-relaxed text-[#F2F0E9]/70">
              {item.description}
            </p>
          </div>
        </div>

        <div className="mt-4 flex items-center justify-between border-t border-white/10 pt-3 text-xs">
          <div className="text-[#F2F0E9]/65">
            <span className="font-semibold text-[#F2F0E9]">{item.owner_name}</span> ·{" "}
            {item.owner_branch} Y{item.owner_year}
          </div>
          {item.max_loan_days ? (
            <span className="inline-flex items-center gap-1 text-[#B9F12F] font-medium">
              <Calendar className="h-3.5 w-3.5" />
              {item.max_loan_days}d
            </span>
          ) : (
            <ArrowRight className="h-4 w-4 text-[#B9F12F] transition-transform group-hover:translate-x-1" />
          )}
        </div>
      </GlassCard>
    </Link>
  );
}
