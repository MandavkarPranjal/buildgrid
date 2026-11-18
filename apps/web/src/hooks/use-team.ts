"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, send } from "../lib/api";
export type Teammate = {
  id: string;
  name: string;
  email: string;
  role: "OWNER" | "DEVELOPER" | "VIEWER";
};
export function useTeam(projectId: string) {
  const client = useQueryClient();
  const members = useQuery({
    queryKey: ["members", projectId],
    queryFn: () => api<Teammate[]>(`/projects/${projectId}/members`),
    enabled: !!projectId,
  });
  const change = useMutation({
    mutationFn: (
      input:
        { email: string; role: "DEVELOPER" | "VIEWER" } | { memberId: string },
    ) =>
      "memberId" in input
        ? api(
            `/projects/${projectId}/members/${input.memberId}`,
            send("DELETE"),
          )
        : api(`/projects/${projectId}/members`, send("POST", input)),
    onSuccess: () =>
      client.invalidateQueries({ queryKey: ["members", projectId] }),
  });
  return { members, change };
}
