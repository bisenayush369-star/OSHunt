import type { Category } from "@/components/types/discovery";

export const CATEGORIES: Category[] = [
  { id: "movies-anime", label: "Anime", query: "anime stars:>50" },
  { id: "ai-ml", label: "AI & ML", query: "topic:machine-learning stars:>300" },
  { id: "llm-models", label: "LLM Models", query: "topic:llm stars:>100" },
  { id: "frontend", label: "Frontend", query: "topic:frontend stars:>300" },
  { id: "backend", label: "Backend", query: "topic:backend stars:>300" },
  { id: "devops", label: "DevOps", query: "topic:devops stars:>200" },
  { id: "databases", label: "Databases", query: "topic:database stars:>300" },
  { id: "testing", label: "Testing", query: "topic:testing stars:>200" },
  { id: "apis", label: "Free APIs", query: "topic:api stars:>200" },
  { id: "mobile", label: "Mobile Dev", query: "topic:mobile stars:>300" },
  { id: "cli", label: "CLI Tools", query: "topic:cli stars:>200" },
  { id: "security", label: "Security", query: "topic:security stars:>300" },
  { id: "self-hosted", label: "Self-Hosted", query: "topic:selfhosted stars:>300" },
  { id: "frameworks", label: "Frameworks", query: "topic:framework stars:>300" },
  { id: "design-tools", label: "Design Tools", query: "topic:design stars:>100" },
  { id: "documentation", label: "Documentation", query: "topic:documentation stars:>100" },
  { id: "tools", label: "Dev Tools", query: "topic:developer-tools stars:>200" },
  { id: "jobs", label: "Job Resources", query: "(job OR jobs OR career) in:name,description,readme stars:>50" },
  { id: "hidden-gems", label: "Hidden Gems", query: "stars:50..2000 pushed:>{recent} archived:false" },
  { id: "best-beginner", label: "Beginner Friendly", query: "good-first-issues:>5 help-wanted-issues:>3", sort: "updated" },
];
