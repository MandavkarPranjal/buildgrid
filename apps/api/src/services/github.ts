import { z } from "zod";
import { repositoryUrl, branchSchema } from "@buildgrid/shared";
const commit = z.object({
  sha: z.string().regex(/^[0-9a-f]{40}$/),
  commit: z.object({
    message: z.string(),
    author: z.object({ date: z.string() }).nullable(),
  }),
});
export async function latestCommit(url: string, branch: string) {
  repositoryUrl.parse(url);
  branchSchema.parse(branch);
  const repo = url.replace("https://github.com/", "");
  const response = await fetch(
    `https://api.github.com/repos/${repo}/commits/${encodeURIComponent(branch)}`,
    {
      headers: {
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        ...(process.env.GITHUB_TOKEN
          ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` }
          : {}),
      },
      signal: AbortSignal.timeout(15000),
    },
  );
  if (!response.ok)
    throw new Error(
      `GitHub returned ${response.status}; verify the public repository and branch`,
    );
  return commit.parse(await response.json());
}

export async function verifyPublicRepository(url: string) {
  repositoryUrl.parse(url);
  const response = await fetch(
    `https://api.github.com/repos/${url.replace("https://github.com/", "")}`,
    {
      headers: { Accept: "application/vnd.github+json" },
      signal: AbortSignal.timeout(15000),
    },
  );
  if (!response.ok)
    throw new Error("Repository must be publicly accessible on GitHub");
  const repository = z
    .object({ private: z.literal(false), archived: z.boolean() })
    .parse(await response.json());
  if (repository.archived)
    throw new Error("Archived repositories cannot be registered");
}
