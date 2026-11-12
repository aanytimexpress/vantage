"use client";
import { useEffect, useState } from "react";
import type { Category, Tool } from "@/lib/tools";

type Data = {
  categories: Category[];
  tools: Tool[];
  signedIn: boolean;
  role: string | null;
};
let cache: Promise<Data> | null = null;
// Shared by the menu and pages, so the registry is fetched once per page load.
export function useTools() {
  const [data, setData] = useState<Data | null>(null);
  useEffect(() => {
    cache ??= fetch("/api/tools")
      .then((r) => r.json())
      .catch(() => ({
        categories: [],
        tools: [],
        signedIn: false,
        role: null,
      }));
    cache.then(setData);
  }, []);
  return data;
}
