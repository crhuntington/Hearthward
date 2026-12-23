"use client";

import { useCallback, useEffect, useState } from "react";
import { loadHomeownerBundle } from "@/lib/data";
import type { HomeownerBundle } from "@/lib/types";

export function useHomeowner() {
  const [bundle, setBundle] = useState<HomeownerBundle | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    try {
      const next = await loadHomeownerBundle();
      setBundle(next);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load your home.");
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { bundle, error, reload };
}
