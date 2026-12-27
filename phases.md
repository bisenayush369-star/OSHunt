# OSHunt: phases

## Phase 1: the four tools (done)

- [x] Accounts: email and password, GitHub, Google, password reset
- [x] Discovery, Trending, Hunt, GitLense
- [x] Bookmarks and usage dashboard
- [x] AI router across several providers

## Phase 2: trust and quality (done)

- [x] Security pass: sign-in, reset codes, rate limits, same-origin checks, headers, encrypted tokens
- [x] One design language across pages
- [x] Privacy and terms rewritten to match what the code does
- [x] Claims on the home page matched to what exists, examples labelled
- [x] Sitemap, robots, page titles and share image
- [x] Discovery tested with extreme data, on phone widths and for keyboard access

## Phase 3: before promoting it (next)

- [ ] Confirm the `UserQuota` model is in the database, so limits are shared and kept
- [ ] Set `GITHUB_TOKEN` to a token with access to public repositories only
- [ ] In `app/layout.tsx`: site address for share images, page title pattern, theme colour, `viewport-fit=cover`
- [ ] Run `npx react-doctor@latest` and fix what matters
- [ ] Remove unused files, after reviewing the list
- [ ] Two-tone wordmark in the navbar
- [ ] Real screenshots in the README
- [ ] Choose a licence

## Phase 4: later

- [ ] Age rule, before 13 May 2027
- [ ] Profile score from GitHub activity, with a reason for each score ("Career Hub")
- [ ] Card payments for "Buy me a coffee" (start in test mode)

## Not planned

Paid tiers, posting to GitHub for the user, and ranking repositories with AI in Discovery.
