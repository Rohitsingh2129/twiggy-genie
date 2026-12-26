import type { MetadataRoute } from "next";
import { BAR_COLOURS } from "@/lib/theme";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Twiggy",
    short_name: "Twiggy",
    start_url: "/",
    display: "standalone",
    background_color: BAR_COLOURS.light,
    theme_color: BAR_COLOURS.light,
    icons: [192, 512].map((size) => ({ src: `/icon-${size}.png`, sizes: `${size}x${size}`, type: "image/png" })),
  };
}
