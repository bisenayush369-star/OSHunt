// Reads which tools a repository is built with from the files it keeps: the names of the files in its root (a Dockerfile,
// a tsconfig.json, a pnpm-lock.yaml) and the dependency lists inside the one or two manifests that were fetched
// (package.json, Cargo.toml, go.mod and so on). Plain lookup tables, no model. Every item says which file it came from.

export type StackKind = "framework" | "library" | "data" | "testing" | "tooling" | "infra"
export type StackItem = { name: string; kind: StackKind; from: string }

// Manifests worth reading, most telling first. The route fetches at most two of the ones a repository has.
export const MANIFESTS = ["package.json", "pyproject.toml", "requirements.txt", "Cargo.toml", "go.mod", "pom.xml", "build.gradle.kts", "build.gradle", "Gemfile", "composer.json", "pubspec.yaml", "mix.exs"] as const
export const MAX_MANIFESTS = 2

export function pickManifests(files: string[]): string[] {
  const have = new Set(files.map(f => f.toLowerCase()))
  return MANIFESTS.filter(m => have.has(m.toLowerCase())).slice(0, MAX_MANIFESTS)
}

type Entry = [name: string, kind: StackKind]

// ─── Root files ────────────────────────────────────────────────────────────
const FILES: Record<string, Entry> = {
  dockerfile: ["Docker", "infra"],
  "docker-compose.yml": ["Docker Compose", "infra"],
  "docker-compose.yaml": ["Docker Compose", "infra"],
  "compose.yaml": ["Docker Compose", "infra"],
  "compose.yml": ["Docker Compose", "infra"],
  "vercel.json": ["Vercel", "infra"],
  "netlify.toml": ["Netlify", "infra"],
  "fly.toml": ["Fly.io", "infra"],
  "wrangler.toml": ["Cloudflare Workers", "infra"],
  "wrangler.json": ["Cloudflare Workers", "infra"],
  "wrangler.jsonc": ["Cloudflare Workers", "infra"],
  "render.yaml": ["Render", "infra"],
  "railway.json": ["Railway", "infra"],
  "tsconfig.json": ["TypeScript", "tooling"],
  "deno.json": ["Deno", "tooling"],
  "deno.jsonc": ["Deno", "tooling"],
  "bun.lockb": ["Bun", "tooling"],
  "bun.lock": ["Bun", "tooling"],
  "pnpm-lock.yaml": ["pnpm", "tooling"],
  "pnpm-workspace.yaml": ["pnpm workspaces", "tooling"],
  "yarn.lock": ["Yarn", "tooling"],
  "package-lock.json": ["npm", "tooling"],
  "poetry.lock": ["Poetry", "tooling"],
  "uv.lock": ["uv", "tooling"],
  pipfile: ["Pipenv", "tooling"],
  makefile: ["Make", "tooling"],
  justfile: ["Just", "tooling"],
  "cmakelists.txt": ["CMake", "tooling"],
  "meson.build": ["Meson", "tooling"],
  "flake.nix": ["Nix", "tooling"],
  "turbo.json": ["Turborepo", "tooling"],
  "nx.json": ["Nx", "tooling"],
  "lerna.json": ["Lerna", "tooling"],
  "biome.json": ["Biome", "tooling"],
  "ruff.toml": ["Ruff", "tooling"],
  ".pre-commit-config.yaml": ["pre-commit", "tooling"],
  "pytest.ini": ["pytest", "testing"],
  "tox.ini": ["tox", "testing"],
  "angular.json": ["Angular", "framework"],
  "nuxt.config.ts": ["Nuxt", "framework"],
  "nuxt.config.js": ["Nuxt", "framework"],
  "svelte.config.js": ["Svelte", "framework"],
  "astro.config.mjs": ["Astro", "framework"],
  "astro.config.ts": ["Astro", "framework"],
  "gatsby-config.js": ["Gatsby", "framework"],
  "remix.config.js": ["Remix", "framework"],
  "manage.py": ["Django", "framework"],
}
const FILE_PATTERNS: Array<[RegExp, Entry]> = [
  [/^next\.config\./, ["Next.js", "framework"]],
  [/^vite\.config\./, ["Vite", "tooling"]],
  [/^webpack\.config\./, ["Webpack", "tooling"]],
  [/^rollup\.config\./, ["Rollup", "tooling"]],
  [/^tailwind\.config\./, ["Tailwind CSS", "library"]],
  [/^jest\.config\./, ["Jest", "testing"]],
  [/^vitest\.config\./, ["Vitest", "testing"]],
  [/^playwright\.config\./, ["Playwright", "testing"]],
  [/^cypress\.config\./, ["Cypress", "testing"]],
  [/^\.?eslint(rc|\.config)/, ["ESLint", "tooling"]],
  [/^\.prettierrc|^prettier\.config\./, ["Prettier", "tooling"]],
  [/^\.storybook$/, ["Storybook", "tooling"]],
  [/^\.devcontainer$/, ["Dev Container", "tooling"]],
  [/^(helm|charts|k8s|kubernetes)$/, ["Kubernetes", "infra"]],
  [/^(terraform|infra)$/, ["Terraform", "infra"]],
]

// ─── Dependencies ──────────────────────────────────────────────────────────
const NPM: Record<string, Entry> = {
  react: ["React", "framework"], next: ["Next.js", "framework"], vue: ["Vue", "framework"], nuxt: ["Nuxt", "framework"], svelte: ["Svelte", "framework"],
  "@sveltejs/kit": ["SvelteKit", "framework"], "@angular/core": ["Angular", "framework"], "solid-js": ["Solid", "framework"], astro: ["Astro", "framework"],
  "@remix-run/react": ["Remix", "framework"], "react-native": ["React Native", "framework"], expo: ["Expo", "framework"], electron: ["Electron", "framework"],
  "@tauri-apps/api": ["Tauri", "framework"], express: ["Express", "framework"], fastify: ["Fastify", "framework"], koa: ["Koa", "framework"],
  "@nestjs/core": ["NestJS", "framework"], hono: ["Hono", "framework"], "@trpc/server": ["tRPC", "library"], graphql: ["GraphQL", "library"],
  "@apollo/client": ["Apollo", "library"], "socket.io": ["Socket.IO", "library"], tailwindcss: ["Tailwind CSS", "library"], "styled-components": ["styled-components", "library"],
  "@emotion/react": ["Emotion", "library"], "@mui/material": ["MUI", "library"], "framer-motion": ["Framer Motion", "library"], motion: ["Motion", "library"],
  three: ["Three.js", "library"], d3: ["D3", "library"], "chart.js": ["Chart.js", "library"], recharts: ["Recharts", "library"], redux: ["Redux", "library"],
  "@reduxjs/toolkit": ["Redux", "library"], zustand: ["Zustand", "library"], "@tanstack/react-query": ["TanStack Query", "library"], swr: ["SWR", "library"],
  zod: ["Zod", "library"], openai: ["OpenAI SDK", "library"], "@anthropic-ai/sdk": ["Anthropic SDK", "library"], langchain: ["LangChain", "library"],
  "@langchain/core": ["LangChain", "library"], ai: ["Vercel AI SDK", "library"], "@modelcontextprotocol/sdk": ["MCP SDK", "library"],
  prisma: ["Prisma", "data"], "@prisma/client": ["Prisma", "data"], "drizzle-orm": ["Drizzle", "data"], mongoose: ["Mongoose", "data"], mongodb: ["MongoDB", "data"],
  pg: ["PostgreSQL", "data"], mysql2: ["MySQL", "data"], mysql: ["MySQL", "data"], sqlite3: ["SQLite", "data"], "better-sqlite3": ["SQLite", "data"],
  redis: ["Redis", "data"], ioredis: ["Redis", "data"], typeorm: ["TypeORM", "data"], sequelize: ["Sequelize", "data"], "@supabase/supabase-js": ["Supabase", "data"], firebase: ["Firebase", "data"],
  typescript: ["TypeScript", "tooling"], vite: ["Vite", "tooling"], webpack: ["Webpack", "tooling"], esbuild: ["esbuild", "tooling"], rollup: ["Rollup", "tooling"],
  turbo: ["Turborepo", "tooling"], nx: ["Nx", "tooling"], eslint: ["ESLint", "tooling"], prettier: ["Prettier", "tooling"], "@biomejs/biome": ["Biome", "tooling"],
  storybook: ["Storybook", "tooling"], "@storybook/react": ["Storybook", "tooling"],
  jest: ["Jest", "testing"], vitest: ["Vitest", "testing"], "@playwright/test": ["Playwright", "testing"], cypress: ["Cypress", "testing"], mocha: ["Mocha", "testing"],
  "@testing-library/react": ["Testing Library", "testing"],
}
const NPM_PREFIX: Array<[string, Entry]> = [["@radix-ui/", ["Radix UI", "library"]], ["@nestjs/", ["NestJS", "framework"]], ["@aws-sdk/", ["AWS SDK", "infra"]]]

const PY: Record<string, Entry> = {
  django: ["Django", "framework"], flask: ["Flask", "framework"], fastapi: ["FastAPI", "framework"], starlette: ["Starlette", "framework"], streamlit: ["Streamlit", "framework"],
  gradio: ["Gradio", "framework"], scrapy: ["Scrapy", "framework"], numpy: ["NumPy", "library"], pandas: ["pandas", "library"], polars: ["Polars", "library"],
  scipy: ["SciPy", "library"], matplotlib: ["Matplotlib", "library"], "scikit-learn": ["scikit-learn", "library"], torch: ["PyTorch", "library"], tensorflow: ["TensorFlow", "library"],
  keras: ["Keras", "library"], jax: ["JAX", "library"], transformers: ["Transformers", "library"], langchain: ["LangChain", "library"], openai: ["OpenAI SDK", "library"],
  anthropic: ["Anthropic SDK", "library"], pydantic: ["Pydantic", "library"], requests: ["Requests", "library"], httpx: ["HTTPX", "library"], aiohttp: ["aiohttp", "library"],
  celery: ["Celery", "library"], sqlalchemy: ["SQLAlchemy", "data"], psycopg2: ["PostgreSQL", "data"], redis: ["Redis", "data"], pytest: ["pytest", "testing"],
  ruff: ["Ruff", "tooling"], black: ["Black", "tooling"], mypy: ["mypy", "tooling"], uvicorn: ["Uvicorn", "tooling"], poetry: ["Poetry", "tooling"],
}
const CARGO: Record<string, Entry> = {
  tokio: ["Tokio", "library"], axum: ["Axum", "framework"], "actix-web": ["Actix Web", "framework"], rocket: ["Rocket", "framework"], serde: ["Serde", "library"],
  clap: ["clap", "library"], reqwest: ["reqwest", "library"], hyper: ["hyper", "library"], tonic: ["tonic", "library"], tracing: ["tracing", "library"],
  sqlx: ["SQLx", "data"], diesel: ["Diesel", "data"], bevy: ["Bevy", "framework"], tauri: ["Tauri", "framework"], "wasm-bindgen": ["WebAssembly", "tooling"],
  ratatui: ["Ratatui", "framework"], leptos: ["Leptos", "framework"], yew: ["Yew", "framework"], egui: ["egui", "framework"], polars: ["Polars", "library"], candle: ["Candle", "library"],
}
const GO: Array<[string, Entry]> = [
  ["gin-gonic/gin", ["Gin", "framework"]], ["labstack/echo", ["Echo", "framework"]], ["gofiber/fiber", ["Fiber", "framework"]], ["go-chi/chi", ["chi", "framework"]],
  ["gorilla/mux", ["gorilla/mux", "framework"]], ["gorm.io/gorm", ["GORM", "data"]], ["spf13/cobra", ["Cobra", "library"]], ["google.golang.org/grpc", ["gRPC", "library"]],
  ["k8s.io/client-go", ["Kubernetes client", "infra"]], ["charmbracelet/bubbletea", ["Bubble Tea", "framework"]], ["stretchr/testify", ["testify", "testing"]],
  ["prometheus/client_golang", ["Prometheus", "infra"]], ["uber.org/zap", ["zap", "library"]],
]
const JAVA: Array<[string, Entry]> = [
  ["spring-boot", ["Spring Boot", "framework"]], ["quarkus", ["Quarkus", "framework"]], ["micronaut", ["Micronaut", "framework"]], ["hibernate", ["Hibernate", "data"]],
  ["junit", ["JUnit", "testing"]], ["lombok", ["Lombok", "library"]], ["kotlin", ["Kotlin", "tooling"]], ["com.android", ["Android", "framework"]],
]
const GEMS: Record<string, Entry> = { rails: ["Rails", "framework"], sinatra: ["Sinatra", "framework"], rspec: ["RSpec", "testing"], sidekiq: ["Sidekiq", "library"], devise: ["Devise", "library"], puma: ["Puma", "tooling"] }
const PHP: Array<[string, Entry]> = [["laravel/framework", ["Laravel", "framework"]], ["symfony/", ["Symfony", "framework"]], ["livewire/livewire", ["Livewire", "framework"]], ["phpunit/phpunit", ["PHPUnit", "testing"]]]

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
// A Python or TOML dependency: the name stands alone (in a requirements line, or in quotes), not inside another word.
const hasToken = (text: string, name: string) => new RegExp(`(^|[\\s"',\\[(])${escape(name)}([\\s\\[<>=!~;"',)]|$)`, "im").test(text)

function fromPackageJson(text: string): Entry[] {
  let json: unknown
  try {
    json = JSON.parse(text)
  } catch {
    return []
  }
  const o = (typeof json === "object" && json !== null ? json : {}) as Record<string, unknown>
  const names = new Set<string>()
  for (const key of ["dependencies", "devDependencies", "peerDependencies", "optionalDependencies"]) {
    const group = o[key]
    if (typeof group === "object" && group !== null) Object.keys(group).forEach(n => names.add(n))
  }
  const out: Entry[] = []
  for (const n of names) {
    const hit = NPM[n] ?? NPM_PREFIX.find(([prefix]) => n.startsWith(prefix))?.[1]
    if (hit) out.push(hit)
  }
  return out
}

function fromManifest(name: string, text: string): Entry[] {
  const lower = name.toLowerCase()
  if (lower === "package.json") return fromPackageJson(text)
  if (lower === "pyproject.toml" || lower === "requirements.txt") return Object.entries(PY).filter(([dep]) => hasToken(text, dep)).map(([, e]) => e)
  if (lower === "cargo.toml") return Object.entries(CARGO).filter(([dep]) => new RegExp(`^\\s*(\\[dependencies\\.)?${escape(dep)}\\b`, "m").test(text)).map(([, e]) => e)
  if (lower === "go.mod") return GO.filter(([frag]) => text.includes(frag)).map(([, e]) => e)
  if (lower === "pom.xml" || lower.startsWith("build.gradle")) return JAVA.filter(([frag]) => text.toLowerCase().includes(frag)).map(([, e]) => e)
  if (lower === "gemfile") return Object.entries(GEMS).filter(([gem]) => new RegExp(`gem\\s+['"]${escape(gem)}['"]`).test(text)).map(([, e]) => e)
  if (lower === "composer.json") return PHP.filter(([frag]) => text.includes(frag)).map(([, e]) => e)
  if (lower === "pubspec.yaml") return /^\s*flutter:/m.test(text) ? [["Flutter", "framework"]] : []
  if (lower === "mix.exs") return [...(text.includes(":phoenix") ? ([["Phoenix", "framework"]] as Entry[]) : []), ...(text.includes(":ecto") ? ([["Ecto", "data"]] as Entry[]) : [])]
  return []
}

const ORDER: StackKind[] = ["framework", "library", "data", "testing", "tooling", "infra"]

// `files` are the names in the repository's root (folders included); `manifests` maps a manifest's name to its text.
export function detectStack(files: string[], manifests: Record<string, string>): StackItem[] {
  const seen = new Map<string, StackItem>()
  const add = (entry: Entry, from: string) => {
    if (!seen.has(entry[0])) seen.set(entry[0], { name: entry[0], kind: entry[1], from })
  }
  for (const [name, text] of Object.entries(manifests)) for (const entry of fromManifest(name, text.slice(0, 200_000))) add(entry, name)
  for (const file of files) {
    const lower = file.toLowerCase()
    const exact = FILES[lower]
    if (exact) add(exact, file)
    else {
      const pattern = FILE_PATTERNS.find(([re]) => re.test(lower))
      if (pattern) add(pattern[1], file)
    }
  }
  return [...seen.values()].sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind)).slice(0, 24)
}