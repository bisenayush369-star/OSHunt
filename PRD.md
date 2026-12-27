# OSHunt: product requirements

Last updated: December 2026. Live at [oshunt.in](https://oshunt.in). Free to use.

## Problem

A developer who wants to contribute to open source has three questions: which projects are alive, which issues are still free, and where in the code to begin. Answering them by hand takes many tabs and some guesswork.

## Users

- **First-time contributor** (primary): wants one merged pull request and does not know where to start.
- **Occasional contributor**: knows their stack and wants an issue they can finish this week.

Not built for: maintainers managing their own repositories.

## Goals

1. Take someone from "I want to contribute" to an open pull request.
2. Every signal comes from GitHub data, or is clearly marked as AI written.
3. The user opens the pull request themselves on GitHub.

## Non-goals

- Posting issues, comments or pull requests for the user.
- Checking that a bounty is still open.
- Using AI to read the Discovery sentence (plain rules only).
- Paid plans. Support is a "Buy me a coffee" link.

## Features and acceptance criteria

### Discovery: find a project from a sentence
- Each thing understood from the sentence shows as a chip that can be removed.
- The address holds the search and the open repository, so links and the back button work.
- The details panel shows what the project is, how to start it (commands can be copied), its stack and its activity.
- Up to three repositories can be compared side by side.

### Trending: see what is popular or new
- Most starred of all time, and new in the last 7, 30 or 90 days.
- Search, filters, sorting (including stars per day) and a details panel.

### Hunt: find an issue you can fix
- Filter by language or framework and difficulty.
- Sort by merge odds, merge speed, unassigned first or biggest bounty.
- Merge odds come from the repository's recent pull requests from outside contributors. Too little history means no rating.
- The draft comment is editable and is never posted for the user.

### GitLense: understand a repository or issue first
- Accepts a repository link or an issue link.
- Gives a plain-English overview, a nine-step roadmap written for the chosen level, and a chat that knows the code.
- Results are cached per commit.

### Bookmarks
- Save from Discovery, Trending and Hunt. Saved items keep the same details.
- Saving and removing is confirmed with a short message.

### Accounts and dashboard
- Email and password, GitHub or Google. Password reset by a six-digit emailed code.
- All four tools need an account.
- The dashboard shows today's usage against the daily limit.

## Limits (free account)

| What | Per day | Per minute |
| --- | --- | --- |
| GitHub reads | 15 | 40 |
| AI answers | 5 | 6 |

## Quality requirements

- **Security** comes first: server-side checks, rate limits, no secrets in the browser.
- **Honesty:** no invented numbers. Example screens say they are examples.
- **Accessibility:** works by keyboard, readable contrast, visible focus.
- **Mobile:** no sideways page scroll at 320px, inputs at 16px or more.
- **Privacy:** collect only what a feature needs, and say so on the privacy page.

## What to measure later

Nothing is tracked for this today. Candidates: how many new users open a repository in GitLense, and how many open an issue on GitHub from Hunt.

## Open decisions

- Age rule before 13 May 2027: allow only 18+, or collect verified parental consent.
- Licence for the repository.
- Keep or remove the "Career Hub, coming soon" block on the home page.
