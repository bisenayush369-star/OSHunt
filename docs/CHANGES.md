# Changes

## December 2026

### Tools
- **Hunt:** merge odds from each repository's recent pull requests, bounty amounts and a "Biggest bounty" sort, clearer filters, a details drawer and a safer draft-comment panel.
- **GitLense:** tells an issue link from a repository link, shows what each search step found, shareable address, real logos for the stack, a chat that answers issue questions.
- **Trending:** all-time and new-in-7/30/90-days lists, search, filters, sort menu and a details panel with stars over time and activity.
- **Discovery:** reads a plain sentence with rules and shows each part as a removable chip; details panel with "how to start"; compare.
- **Bookmarks:** saving works from Hunt, Trending and Discovery, with the same details and a confirmation message.

### Site
- Home page rebuilt. Navbar limited to Hunt, GitLense, Trending and Discovery.
- One design language across pages, with a distinct look per tool.
- New footer, FAQ, Features, Privacy and Terms pages.
- Pricing and Refund removed. "Buy me a coffee" added.
- Sitemap, robots file, page titles and share image.

### Security
- Hardened sign-in, sign-up and password reset; the same password rules on server and form.
- Rate limits per route group and daily usage limits.
- Same-origin checks, security headers and encrypted GitHub tokens.
- Blocked-user sign-in attempts are logged without the email address.

### Honesty and accessibility
- Home page numbers and claims now match what exists; example screens are labelled.
- Privacy and terms describe what the code actually stores.
- Grey text that was too faint in GitLense made readable.

### Phones
- Discovery: long names no longer push cards off screen; the details panel no longer slides sideways; comparison fits two repositories; no grey tap flash.
- Desktop filter sidebar no longer scrolls sideways.
