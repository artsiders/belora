"use client";

import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import type { PublicActivity } from "@/modules/activities/activity.service";

export const ACTIVITIES_KEY = ["activities"] as const;

export const useActivities = (enabled = true) =>
  useQuery({
    queryKey: ACTIVITIES_KEY,
    queryFn: async () => (await apiClient.get<{ activities: PublicActivity[] }>("/activities")).data.activities,
    enabled,
    staleTime: 5 * 60_000,
  });
