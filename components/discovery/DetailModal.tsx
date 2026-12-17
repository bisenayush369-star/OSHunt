"use client";

import { useEffect, useRef } from "react";
import type { CSSProperties, ReactNode } from "react";
import {
  Activity, CircleDot, ExternalLink, Eye, FileText, GitCommitHorizontal,
  GitFork, Scale, Star, Tag, Users, X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { fetchRepoDetail } from "@/components/lib/discovery/github";
import { refineReliabilityScore, reliabilityScoreFactors } from "@/components/lib/discovery/ranking";
import { languageColor } from "@/components/lib/discovery/colors";
import { formatCount, timeAgo, activityLabel } from "@/components/lib/discovery/utils";
import { Skeleton } from "./Skeleton";
import { ScoreBreakdown } from "./ScoreBreakdown";
import { Tooltip } from "./Tooltip";
import { useAsync } from "@/components/hooks/useGithub";
import { scoreLabel } from "@/components/types/discovery";
import type { Repo } from "@/components/types/discovery";

interface DetailModalProps {
  repo: Repo;
  onClose: () => void;
}

function scoreTier(score: number): "good" | "mid" | "low" {
  if (score >= 70) return "good";
  if (score >= 45) return "mid";
  return "low";
}

// The native <dialog> ships its own centering, border, padding and canvas
// background. Reset them so the .modal-overlay / .modal-panel markup inside
// keeps defining the look.
const DIALOG_RESET: CSSProperties = {
  width: "100%",
  height: "100%",
  maxWidth: "none",
  maxHeight: "none",
  margin: 0,
  padding: 0,
  border: 0,
  background: "transparent",
  color: "inherit",
  overflow: "visible",
};

type RepoDetail = NonNullable<Parameters<typeof refineReliabilityScore>[1]>;
type RepoDetailData = RepoDetail | null | undefined;

function safeLicenseOf(license: Repo["license"]): string | null {
  if (typeof license === "string") return license;
  if (typeof license !== "object" || license === null) return null;
  if ("spdx_id" in license && typeof (license as { spdx_id?: unknown }).spdx_id === "string") {
    return (license as { spdx_id: string }).spdx_id;
  }
  if ("name" in license && typeof (license as { name?: unknown }).name === "string") {
    return (license as { name: string }).name;
  }
  return null;
}

function HealthValue({ loading, width, children }: {
  loading: boolean;
  width: number;
  children: ReactNode;
}) {
  return loading ? <Skeleton w={width} h={12} /> : <span>{children}</span>;
}

function RepositoryHealth({ repo, detail, status, license }: {
  repo: Repo;
  detail: RepoDetailData;
  status: string;
  license: string | null;
}) {
  const loading = status !== "loaded";
  const latestRelease = detail?.latestRelease;
  const contributors = detail?.contributors ?? [];
  const releaseName = latestRelease ? latestRelease.name || latestRelease.tagName : "Unavailable";
  const contributorCount = contributors.length > 0
    ? `${contributors.length}${contributors.length === 6 ? "+" : ""}`
    : "Unavailable";

  return (
    <div className="modal-section">
      <div className="modal-section-label"><Activity size={12} strokeWidth={2} aria-hidden="true" />Repository Health</div>
      <div className="health-grid">
        <div className="health-row">
          <span>Last updated</span>
          <span>{repo.updatedAt ? timeAgo(repo.updatedAt) : "Unavailable"}</span>
        </div>
        <div className="health-row">
          <span>Latest release</span>
          <HealthValue loading={loading} width={60}>{releaseName}</HealthValue>
        </div>
        <div className="health-row">
          <span>Contributors</span>
          <HealthValue loading={loading} width={40}>{contributorCount}</HealthValue>
        </div>
        <div className="health-row">
          <span>Documentation</span>
          <HealthValue loading={loading} width={40}>{detail?.readmeExcerpt ? "Available" : "Unavailable"}</HealthValue>
        </div>
        <div className="health-row">
          <span>License</span>
          <span>{license || "Unavailable"}</span>
        </div>
        <div className="health-row">
          <span>Activity</span>
          <span>{activityLabel(repo.updatedAt)}</span>
        </div>
        <div className="health-row">
          <span>Status</span>
          <span>{repo.archived ? "Archived" : "Active"}</span>
        </div>
      </div>
    </div>
  );
}

function RepositoryReadme({ detail, status }: { detail: RepoDetailData; status: string }) {
  if (status === "error") {
    return <p className="modal-muted">Couldn&apos;t load README right now.</p>;
  }
  if (status !== "loaded") {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <Skeleton w="100%" h={12} /><Skeleton w="94%" h={12} /><Skeleton w="70%" h={12} />
      </div>
    );
  }
  if (detail?.readmeExcerpt) return <p className="modal-readme">{detail.readmeExcerpt}</p>;
  return <p className="modal-muted">No README found.</p>;
}

function RepositoryOverview({ repo, topics }: { repo: Repo; topics: string[] }) {
  return (
    <div className="modal-section">
      <div className="modal-section-label"><FileText size={12} strokeWidth={2} aria-hidden="true" />Quick overview</div>
      <p className="modal-muted">
        {repo.description || "This repository is shown because it matches the current discovery category."}
      </p>
      <p className="modal-muted" style={{ marginTop: 6 }}>
        {repo.language ? `Primary language: ${repo.language}.` : "Primary language: not listed."}
        {topics.length > 0 ? ` Topics include ${topics.slice(0, 3).join(", ")}.` : ""}
      </p>
    </div>
  );
}

function RepositoryLanguages({ detail }: { detail: RepoDetailData }) {
  if (!detail || detail.languages.length === 0) return null;

  return (
    <div className="modal-section">
      <div className="modal-section-label">Languages</div>
      <div className="lang-bar">
        {detail.languages.map((language) => (
          <div key={language.language} style={{ width: `${language.percent}%`, backgroundColor: languageColor(language.language) }} title={`${language.language} ${language.percent}%`} />
        ))}
      </div>
      <div className="lang-legend">
        {detail.languages.map((language) => (
          <span key={language.language} className="lang-legend-item">
            <span className="lang-dot" style={{ backgroundColor: languageColor(language.language) }} />{language.language} {language.percent}%
          </span>
        ))}
      </div>
    </div>
  );
}

function RepositoryLatestRelease({ detail }: { detail: RepoDetailData }) {
  const release = detail?.latestRelease;
  if (!release) return null;

  return (
    <div className="modal-section">
      <div className="modal-section-label"><Tag size={12} strokeWidth={2} aria-hidden="true" />Latest release</div>
      <div className="release-row">
        <a href={release.htmlUrl} target="_blank" rel="noopener noreferrer" style={{ color: "var(--t1)", fontWeight: 600 }}>
          {release.name || release.tagName}
        </a>
        {release.publishedAt && <span>{timeAgo(release.publishedAt)}</span>}
      </div>
    </div>
  );
}

function RepositoryRecentCommits({ detail }: { detail: RepoDetailData }) {
  if (!detail || detail.recentCommits.length === 0) return null;

  return (
    <div className="modal-section">
      <div className="modal-section-label"><GitCommitHorizontal size={12} strokeWidth={2} aria-hidden="true" />Recent commits</div>
      {detail.recentCommits.map((commit) => (
        <div key={commit.sha} className="commit-row">
          <span className="commit-sha">{commit.sha}</span>
          <span className="commit-msg">{commit.message}</span>
        </div>
      ))}
    </div>
  );
}

function RepositoryContributors({ detail }: { detail: RepoDetailData }) {
  if (!detail || detail.contributors.length === 0) return null;

  return (
    <div className="modal-section">
      <div className="modal-section-label"><Users size={12} strokeWidth={2} aria-hidden="true" />Top contributors</div>
      <div className="contributor-row">
        {detail.contributors.map((contributor) => (
          <a key={contributor.login} href={contributor.htmlUrl} target="_blank" rel="noopener noreferrer" className="contributor" title={`${contributor.login} — ${contributor.contributions} commits`}>
            <img src={contributor.avatarUrl ?? "/favicon.png"} alt={contributor.login} loading="lazy" />
          </a>
        ))}
      </div>
    </div>
  );
}

function RepositoryAdditionalDetails({ detail }: { detail: RepoDetailData }) {
  return (
    <>
      <RepositoryLanguages detail={detail} />
      <RepositoryLatestRelease detail={detail} />
      <RepositoryRecentCommits detail={detail} />
      <RepositoryContributors detail={detail} />
    </>
  );
}

function RepositoryStats({ repo, license }: { repo: Repo; license: string | null }) {
  return (
    <div className="modal-stats">
      <span><Star size={13} strokeWidth={2} aria-hidden="true" />{formatCount(repo.stars)} stars</span>
      <span><GitFork size={13} strokeWidth={2} aria-hidden="true" />{formatCount(repo.forks)} forks</span>
      <span><Eye size={13} strokeWidth={2} aria-hidden="true" />{formatCount(repo.watchers)} watching</span>
      <span><CircleDot size={13} strokeWidth={2} aria-hidden="true" />{formatCount(repo.openIssues)} open issues</span>
      {license && <span><Scale size={13} strokeWidth={2} aria-hidden="true" />{license}</span>}
    </div>
  );
}

function RepositoryIdentity({ repo }: { repo: Repo }) {
  return (
    <div className="modal-head">
      {repo.ownerAvatar && <img src={repo.ownerAvatar} alt="" className="modal-avatar" />}
      <div>
        <h2 id="modal-title" className="modal-title">{repo.fullName}</h2>
        <p className="modal-desc">{repo.description || "No description provided."}</p>
      </div>
    </div>
  );
}

function RepositoryHighlights({ repo, topics, frameworks }: {
  repo: Repo;
  topics: string[];
  frameworks: string[];
}) {
  return (
    <>
      {topics.length > 0 && (
        <div className="modal-topics">
          {topics.map((topic) => <span key={topic} className="topic-chip">{topic}</span>)}
        </div>
      )}
      {frameworks.length > 0 && (
        <div className="repo-fw-row" style={{ marginBottom: 18 }}>
          {frameworks.map((framework) => <span key={framework} className="fw-chip">{framework}</span>)}
        </div>
      )}
      {repo.homepage && (
        <div className="gfi-banner" style={{ marginBottom: 18 }}>
          <span>This project has its own site with docs and setup instructions</span>
          <a href={repo.homepage} target="_blank" rel="noopener noreferrer" style={{ textDecoration: "underline" }}>
            Visit it →
          </a>
        </div>
      )}
    </>
  );
}

type ReliabilityFactors = ReturnType<typeof reliabilityScoreFactors>;

function RepositoryScore({ score, factors, tier, label, archived }: {
  score: number;
  factors: ReliabilityFactors;
  tier: ReturnType<typeof scoreTier>;
  label: string;
  archived: boolean;
}) {
  return (
    <Tooltip content={<ScoreBreakdown factors={factors} archived={archived} />}>
      <div className={`reliability-score-block ${tier}`} tabIndex={0}>
        <span className="cs-title">Reliability Score</span>
        <span className="cs-value">{score} <span className="cs-max">/ 100</span></span>
        <span className="cs-label">{label}</span>
      </div>
    </Tooltip>
  );
}

function repositoryLookup(repo: Repo) {
  const owner = typeof repo.owner === "string" ? repo.owner : "unknown";
  const name = typeof repo.name === "string" && repo.name
    ? repo.name
    : typeof repo.fullName === "string"
      ? repo.fullName.split("/").at(-1) ?? "Repository"
      : "Repository";
  return { owner, name };
}

function detailModalPresentation(repo: Repo, detail: RepoDetailData, status: string) {
  const refined = status === "loaded" && detail ? refineReliabilityScore(repo, detail) : null;
  const displayScore = Number.isFinite(repo.reliabilityScore) ? repo.reliabilityScore : 0;
  const safeFrameworks = Array.isArray(repo.frameworks) ? repo.frameworks : [];
  const safeTopics = Array.isArray(repo.topics) ? repo.topics : [];
  return {
    displayScore,
    displayFactors: refined ? refined.factors : reliabilityScoreFactors(repo),
    tier: scoreTier(displayScore),
    label: scoreLabel(displayScore),
    safeLicense: safeLicenseOf(repo.license),
    safeTopics,
    allFrameworks: Array.from(new Set([...safeFrameworks, ...(detail?.packageJsonFrameworks ?? [])])),
  };
}

function RepositoryActions({ repo }: { repo: Repo }) {
  return (
    <div className="modal-actions">
      <Button asChild className="btn-shine">
        <a href={repo.htmlUrl} target="_blank" rel="noopener noreferrer">
          View on GitHub <ExternalLink size={14} strokeWidth={2} aria-hidden="true" />
        </a>
      </Button>
      {repo.homepage && (
        <Button asChild variant="outline">
          <a href={repo.homepage} target="_blank" rel="noopener noreferrer">Visit site</a>
        </Button>
      )}
    </div>
  );
}

export function DetailModal({ repo, onClose }: DetailModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const { owner: safeOwner, name: safeName } = repositoryLookup(repo);
  const { data: detail, status } = useAsync(() => fetchRepoDetail(safeOwner, safeName), [safeOwner, safeName]);
  const { displayScore, displayFactors, tier, label, safeLicense, safeTopics, allFrameworks } =
    detailModalPresentation(repo, detail, status);

  useEffect(() => {
    const dialog = dialogRef.current;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    // showModal() moves the dialog to the top layer and makes the rest of the page inert (focus trap).
    dialog?.showModal();
    closeRef.current?.focus();
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
      dialog?.close();
      // The dialog is already unmounted by now, so hand focus back to the trigger ourselves.
      opener?.focus();
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="modal-title"
      style={DIALOG_RESET}
      onCancel={(event) => {
        // Escape fires `cancel`; keep the parent in charge of closing, as before.
        event.preventDefault();
        onClose();
      }}
    >
      <div className="modal-overlay" onClick={onClose}>
        <div className="modal-panel" onClick={(event) => event.stopPropagation()}>
          <button ref={closeRef} type="button" className="modal-close" onClick={onClose} aria-label="Close">
            <X size={16} strokeWidth={2} aria-hidden="true" />
          </button>

          <RepositoryIdentity repo={repo} />
          <RepositoryScore score={displayScore} factors={displayFactors} tier={tier} label={label} archived={repo.archived} />

          <RepositoryStats repo={repo} license={safeLicense} />

          <RepositoryHighlights repo={repo} topics={safeTopics} frameworks={allFrameworks} />

          <RepositoryHealth repo={repo} detail={detail} status={status} license={safeLicense} />

          <div className="modal-section">
            <div className="modal-section-label"><FileText size={12} strokeWidth={2} aria-hidden="true" />README</div>
            <RepositoryReadme detail={detail} status={status} />
          </div>

          <RepositoryOverview repo={repo} topics={safeTopics} />
          <RepositoryAdditionalDetails detail={detail} />
          <RepositoryActions repo={repo} />
        </div>
      </div>
    </dialog>
  );
}
