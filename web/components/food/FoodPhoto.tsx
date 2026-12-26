import Image from "next/image";
import { CuisineArt } from "@/components/cuisine/CuisineArt";
import type { FoodPicture } from "@/lib/food";

interface FoodPhotoProps {
  picture: FoodPicture;
  /** How wide it is shown, for the browser to pick a file, such as "7rem". */
  sizes: string;
  /** Set the width here. The height follows from it, so nothing jumps while it loads. */
  className?: string;
  /** Only for a photo at the top of a page. */
  isFirst?: boolean;
}

export function FoodPhoto({ picture: { src, alt, cuisine }, sizes, className = "w-full", isFirst = false }: FoodPhotoProps) {
  return (
    <span className={`photo relative flex aspect-4/3 items-center justify-center overflow-hidden bg-tint ${className}`}>
      {src
        ? <Image src={src} alt={alt} width={640} height={480} sizes={sizes} loading={isFirst ? "eager" : "lazy"} className="size-full object-cover" />
        : cuisine && <CuisineArt cuisine={cuisine} className="h-4/5" />}
    </span>
  );
}
