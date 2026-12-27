import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "FinBoom Wealth Tracker",
    short_name: "FinBoom",
    description:
      "Local-first Indian personal finance & multi-currency wealth tracker.",
    start_url: "/dashboard",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#1e6f43",
  };
}
