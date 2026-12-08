import { Star } from "lucide-react";
import { cn } from "@/lib/utils";

export function RatingStars({
  rating,
  size = "sm",
  onChange,
}: {
  rating: number;
  size?: "sm" | "md";
  onChange?: (value: number) => void;
}) {
  const starSize = size === "sm" ? "h-4 w-4" : "h-5 w-5";

  return (
    <div className="inline-flex items-center gap-0.5" aria-label={`Rated ${rating} out of 5`}>
      {[1, 2, 3, 4, 5].map((value) => {
        const filled = value <= Math.round(rating);
        if (onChange) {
          return (
            <button
              key={value}
              type="button"
              onClick={() => onChange(value)}
              aria-label={`Rate ${value} star${value > 1 ? "s" : ""}`}
              className="bb-focus-ring rounded p-0.5 cursor-pointer"
            >
              <Star
                className={cn(
                  starSize,
                  filled ? "fill-[#B9F12F] text-[#B9F12F]" : "text-[#F2F0E9]/25"
                )}
              />
            </button>
          );
        }
        return (
          <Star
            key={value}
            className={cn(
              starSize,
              filled ? "fill-[#B9F12F] text-[#B9F12F]" : "text-[#F2F0E9]/25"
            )}
          />
        );
      })}
    </div>
  );
}
