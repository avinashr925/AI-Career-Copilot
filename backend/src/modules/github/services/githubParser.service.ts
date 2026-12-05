import { User } from "@modules/auth/models/User.model";
import { env } from "@config/env";
import { logger } from "@utils/logger";

export interface GitHubRepo {
  id: string;
  name: string;
  description: string;
  url: string;
  stars: number;
  forks: number;
  language: string;
  topics: string[];
  hasReadme: boolean;
  openIssues: number;
  isPrivate: boolean;
  updatedAt: string;
}

export interface GitHubAnalysisResult {
  username: string;
  connectionStatus: "connected" | "not_configured" | "not_found" | "rate_limited" | "error";
  dataScope: "public_repositories_only";
  message?: string;
  totalRepos: number;
  totalStars: number;
  totalForks: number;
  recruiterImpactScore: number;
  portfolioCompleteness: number;
  topLanguages: Array<{ language: string; percentage: number }>;
  projectHighlights: string[];
  improvementSuggestions: string[];
  roleSuitability: string[];
  repositories: GitHubRepo[];
}

function githubHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    "User-Agent": "Career-Copilot-GitHub-Analyzer",
    Accept: "application/vnd.github.v3+json",
  };
  if (env.GITHUB_TOKEN) {
    headers.Authorization = `Bearer ${env.GITHUB_TOKEN}`;
  }
  return headers;
}

export const githubParserService = {
  async syncAndAnalyzeProfile(username: string): Promise<GitHubAnalysisResult> {
    const cleanUsername = username?.trim();
    if (!cleanUsername) {
      return {
        username: "",
        connectionStatus: "not_configured",
        dataScope: "public_repositories_only",
        message: "Connect your GitHub username to analyze public repositories, languages, and README quality.",
        totalRepos: 0,
        totalStars: 0,
        totalForks: 0,
        recruiterImpactScore: 0,
        portfolioCompleteness: 0,
        topLanguages: [],
        projectHighlights: [],
        improvementSuggestions: ["Add your GitHub username in your profile or sync it below."],
        roleSuitability: [],
        repositories: [],
      };
    }

    let reposData: any[] = [];
    try {
      const response = await fetch(
        `https://api.github.com/users/${encodeURIComponent(cleanUsername)}/repos?per_page=15&sort=updated`,
        { headers: githubHeaders(), signal: AbortSignal.timeout(10000) }
      );

      if (response.status === 404) {
        return {
          username: cleanUsername,
          connectionStatus: "not_found",
          dataScope: "public_repositories_only",
          message: `GitHub user '${cleanUsername}' was not found.`,
          totalRepos: 0,
          totalStars: 0,
          totalForks: 0,
          recruiterImpactScore: 0,
          portfolioCompleteness: 0,
          topLanguages: [],
          projectHighlights: [],
          improvementSuggestions: ["Verify your GitHub username spelling."],
          roleSuitability: [],
          repositories: [],
        };
      }

      if (response.status === 403 || response.status === 429) {
        return {
          username: cleanUsername,
          connectionStatus: "rate_limited",
          dataScope: "public_repositories_only",
          message: "GitHub API rate limit reached. Configure GITHUB_TOKEN on the server for higher rate limits.",
          totalRepos: 0,
          totalStars: 0,
          totalForks: 0,
          recruiterImpactScore: 0,
          portfolioCompleteness: 0,
          topLanguages: [],
          projectHighlights: [],
          improvementSuggestions: [],
          roleSuitability: [],
          repositories: [],
        };
      }

      if (!response.ok) {
        throw new Error(`GitHub returned HTTP ${response.status}`);
      }

      reposData = (await response.json()) as any[];
    } catch (err: any) {
      logger.warn({ msg: "GitHub API fetch failed", err: err?.message, username: cleanUsername });
      return {
        username: cleanUsername,
        connectionStatus: "error",
        dataScope: "public_repositories_only",
        message: "Unable to reach GitHub REST API right now.",
        totalRepos: 0,
        totalStars: 0,
        totalForks: 0,
        recruiterImpactScore: 0,
        portfolioCompleteness: 0,
        topLanguages: [],
        projectHighlights: [],
        improvementSuggestions: [],
        roleSuitability: [],
        repositories: [],
      };
    }

    if (!Array.isArray(reposData) || reposData.length === 0) {
      return {
        username: cleanUsername,
        connectionStatus: "connected",
        dataScope: "public_repositories_only",
        message: "No public repositories found on this GitHub account.",
        totalRepos: 0,
        totalStars: 0,
        totalForks: 0,
        recruiterImpactScore: 0,
        portfolioCompleteness: 0,
        topLanguages: [],
        projectHighlights: [],
        improvementSuggestions: [
          "Publish at least 2–3 public repositories with clear README documentation.",
        ],
        roleSuitability: [],
        repositories: [],
      };
    }

    // Check README existence on the 5 most recently updated repos (best effort)
    const readmeResults = await Promise.all(
      reposData.slice(0, 5).map(async (r) => {
        try {
          const res = await fetch(
            `https://api.github.com/repos/${encodeURIComponent(cleanUsername)}/${encodeURIComponent(r.name)}/readme`,
            { method: "HEAD", headers: githubHeaders(), signal: AbortSignal.timeout(4000) }
          );
          return res.ok;
        } catch {
          return false;
        }
      })
    );

    const repos: GitHubRepo[] = reposData.map((r: any, idx: number) => ({
      id: String(r.id),
      name: r.name,
      description: r.description || "",
      url: r.html_url || `https://github.com/${cleanUsername}/${r.name}`,
      stars: Number(r.stargazers_count || 0),
      forks: Number(r.forks_count || 0),
      language: r.language || "Unspecified",
      topics: Array.isArray(r.topics) ? r.topics : [],
      hasReadme: idx < readmeResults.length ? readmeResults[idx] : Boolean(r.description),
      openIssues: Number(r.open_issues_count || 0),
      isPrivate: Boolean(r.private),
      updatedAt: r.updated_at || new Date().toISOString(),
    }));

    const totalStars = repos.reduce((acc, r) => acc + r.stars, 0);
    const totalForks = repos.reduce((acc, r) => acc + r.forks, 0);

    const langCounts: Record<string, number> = {};
    for (const r of repos) {
      if (r.language && r.language !== "Unspecified") {
        langCounts[r.language] = (langCounts[r.language] || 0) + 1;
      }
    }
    const langTotal = Object.values(langCounts).reduce((a, b) => a + b, 0) || 1;
    const topLanguages = Object.entries(langCounts)
      .map(([language, count]) => ({
        language,
        percentage: Math.round((count / langTotal) * 100),
      }))
      .sort((a, b) => b.percentage - a.percentage);

    const withDescription = repos.filter((r) => r.description.trim().length > 10).length;
    const withReadme = repos.filter((r) => r.hasReadme).length;
    const recentlyActive = repos.filter((r) => Date.now() - new Date(r.updatedAt).getTime() < 180 * 86400 * 1000).length;

    const portfolioCompleteness = Math.round(
      ((withDescription / repos.length) * 0.4 +
        (withReadme / repos.length) * 0.4 +
        (recentlyActive / repos.length) * 0.2) *
        100
    );

    const recruiterImpactScore = Math.min(
      100,
      Math.round(portfolioCompleteness * 0.65 + Math.min(25, repos.length * 3) + Math.min(10, totalStars))
    );

    const improvementSuggestions: string[] = [];
    if (withDescription < repos.length) {
      improvementSuggestions.push(`${repos.length - withDescription} public repositories lack a concise summary description.`);
    }
    if (withReadme < Math.min(5, repos.length)) {
      improvementSuggestions.push("Add structured READMEs with setup instructions, architecture overview, and screenshots to top pinned repositories.");
    }
    if (recentlyActive === 0) {
      improvementSuggestions.push("No public commits/updates in the last 180 days; push recent work or pin active projects.");
    }

    const projectHighlights = repos
      .slice(0, 4)
      .map((r) => `${r.name} (${r.language}${r.stars > 0 ? `, ${r.stars}★` : ""}): ${r.description || "Public repository"}`);

    const topLangNames = topLanguages.map((l) => l.language.toLowerCase());
    const roleSuitability: string[] = [];
    if (topLangNames.some((l) => ["python", "jupyter notebook"].includes(l))) roleSuitability.push("AI / ML & Backend Python");
    if (topLangNames.some((l) => ["typescript", "javascript"].includes(l))) roleSuitability.push("Full-Stack / Frontend Engineering");
    if (topLangNames.some((l) => ["go", "rust", "java", "c++"].includes(l))) roleSuitability.push("Backend & Systems Engineering");

    return {
      username: cleanUsername,
      connectionStatus: "connected",
      dataScope: "public_repositories_only",
      totalRepos: repos.length,
      totalStars,
      totalForks,
      recruiterImpactScore,
      portfolioCompleteness,
      topLanguages,
      projectHighlights,
      improvementSuggestions,
      roleSuitability,
      repositories: repos,
    };
  },

  async getOverview(userId: string) {
    const user = await User.findById(userId).lean();
    const username = user?.onboarding?.githubUsername || "";
    const analysis = await this.syncAndAnalyzeProfile(username);
    return {
      analysis,
      overallImpactScore: analysis.recruiterImpactScore,
    };
  },

  async syncGithubUser(userId: string, username: string) {
    const user = await User.findById(userId);
    if (user) {
      user.onboarding.githubUsername = username.trim();
      await user.save();
    }
    const analysis = await this.syncAndAnalyzeProfile(username);
    return {
      analysis,
      overallImpactScore: analysis.recruiterImpactScore,
    };
  },
};
