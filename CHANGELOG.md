# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project uses
[Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added

- A command-only chatbot at `/chatbot` on the web and as a mobile app tab. It supports `help`, `time`, `date`, `hello`, `gameslist`, `gamesrelease`, `collection`, `rank`, `xp`, `myfavoritegames`, `gameswishlist`, and `searchgames <title>`, using existing library and profile data without AI or external services.
- Mobile app themes: **Cool Sunset Vibes** (a neon dusk gradient in purple, pink and orange), **Liquid Glass** and **RGB**, matching the website's sunsetvibes, liquid-glass and rgb themes. Themes can now draw a gradient behind every screen and a soft glow around cards.
- Mobile app: **Settings → Time zone** picks the zone for the clock and for times shown in notifications, XP history and feedback, or follows the device (**Automatic**). The choice is remembered.
- Mobile app: **Settings → Accessibility**: text size (Small to Extra large, on top of the device's own text size), **High contrast** (black or white pages, pure text and solid outlines, no gradients), **Bold text**, and **Reduce motion** (like the device, always or never) for fades, parallax, button springs and Reanimated transitions. The choices are remembered.
- Mobile app: a **Changelog** screen, opened by tapping the version in **Settings → App updates** three times.
- Mobile app: `npm run test:report` runs the unit tests with coverage and writes HTML and Markdown reports to `mobile/reports/tests/`.
- A new logo: three game cartridges standing on a neon controller (a game shelf) on the site's navy tile. It is the website favicon, the mobile app icon (including Android adaptive and themed icons), the splash image and the README header (with a version for dark mode). `mobile/scripts/logo/` regenerates every size from one SVG source.
- Mobile app: sign in with Google or Microsoft. The app opens the provider in the system browser; the server sends it back with a one-time code that `POST /auth/oauth/exchange` trades for tokens (or a two-factor challenge). Start with `GET /auth/oauth/{provider}?app_redirect=lcpgamecol://oauth`; allowed schemes are set with `OAUTH_APP_REDIRECT_SCHEMES`.
- Passkeys (WebAuthn). Add, list and remove them under **Settings → Security** in the app (`/users/me/passkeys`), then sign in with one (`POST /auth/passkey/options` and `/auth/passkey/verify`) without a password or two-factor code. Configure `WEBAUTHN_RP_ID`, `WEBAUTHN_RP_NAME` and `WEBAUTHN_ORIGINS`. Adding a first passkey earns 50 XP. Needs the `webauthn` package.
- `POST /users/me/two-factor/setup` also returns the authenticator QR code as a base64 PNG (`qr_code_png`), because the app's image views on Android can't draw the SVG data URI in `qr_code`. The app shows the PNG.
- Mobile app: **Settings → Security** also turns two-step sign-in on (authenticator app or email) and off, and makes new recovery codes.
- Registration asks for an email address, gender and date of birth (new optional `email`, `gender` and `birth_date` fields on `POST /auth/register`, saved on the profile). People younger than `MIN_REGISTRATION_AGE` (13) are refused. Profiles include `gender` and `birth_date`.
- Administrators can turn off sign-in for non-administrators and new registrations (password and first-time social sign-in) without a restart: `GET`/`PUT /admin/account-settings`, and **Settings → Administration** in the app. `GET /auth/settings` tells sign-in screens what is open. `AUTH_REGISTRATION_ENABLED=false` still closes registration for good.
- Achievements for one-off milestones (first review, 7 visits, level 10, first passkey, and more), worked out from XP history so earlier activity counts: `GET /users/me/achievements` and `/users/{username}/achievements`. Unlocking one sends a notification.
- Mobile app: **Level and XP**, **Achievements**, **Notifications** (with an unread badge on the Settings tab) and **Feedback** screens.
- Mobile app settings: a live clock with the device time zone and UTC offset, flags in the language menu, and new themes: Glassmorphism, Cyber Retro, Modern Gaming, Seasonal (auto) and each seasonal palette. The chosen theme and language are remembered.
- Mobile app: browse upcoming releases, open release details, and filter game searches by genre, platform, category, and age rating. The home screen also has an animated logo, and an About screen has been added.
- Mobile app: translated the new passkey, security, XP, achievement, notification, feedback, theme, and pagination strings into German, Spanish, French, Hungarian, Italian, Japanese, and Portuguese.
- Android development: added scripts and configuration for starting the app on an emulator or physical device, connecting to a local API, and preparing clean builds on Windows.
- Mobile app game details: a release countdown (days, hours, minutes and seconds, plus how much of the final year has gone by) for games with a release date. When it reaches zero it shows **Out now!** and a **Buy now** button for each official store link, named after the store (Steam, GOG, PlayStation Store, ...), the same rules as the website. Released games without an exact date show the store buttons under **Where to buy**.
- Mobile app games list: choose **Infinite scroll** or **Pagination** (with 12, 24 or 48 games per page), and new badges on games: Upcoming, New, Top rated, critic score, hours played, category and age rating.
- Games can have several store links (Steam, GOG, PlayStation Store, and so on).
  - On the dashboard, the game form has a **Store links** list: one field per store, with **Add store link** and a remove button on each row.
  - When a released game has store links, its details show a **Buy now** button for each store, labelled with the store name (Steam, GOG, Epic Games Store, Nintendo eShop, and others; unknown stores show their web address).
  - IGDB imports keep every store link, not only the first one.
  - New `store_urls` list on games. `store_url` is still the main link and is always the first item of `store_urls`, so API clients that only send `store_url` keep working. Game exports and imports include the list.
  - Migration `0004_add_game_store_urls` adds the `store_urls` column to `games`; it runs when the app starts. Games saved before it show their existing store URL as their only store link.
- Hungarian translations for every page, with a Hungarian flag in the **Language** menu. Dates and times use the Hungarian format.
- Game details show each platform as a chip with a small brand logo. Platforms without a known logo show the name only.
- The language menu now shows a flag beside the current language and every available language option.
- Password sign-in panels now offer input-only, numpad, and full letters-and-symbols entry modes. The numpad and on-screen keyboard provide touch-friendly alternatives while preserving normal password input.
- Favorite games on profiles and in the administrator user details can now be browsed in pages, with page-size choices of 12, 24, or 48 games.
- Added an AI disclosure to the README explaining that AI coding tools assist the project while changes are reviewed, tested, and approved by the human maintainer.
- **Genre**, **Age rating** and **Category** filters on the library and upcoming releases pages, next to the **Platform** filter on the library. Each one is a dropdown with a checkbox for every value in the games on screen; pick several to see games matching any of them. Filters combine with each other and with the search box, and **Clear filters** resets them all.
  - Games have a new **category** (the IGDB game type: Main Game, DLC, Expansion, Remake, Remaster...). It is filled in when a game is imported from IGDB and can be set on the dashboard.
  - Age ratings now show their full name (for example "PEGI 16" or "CERO B (Ages 12+)") instead of "Not set" for ratings outside ESRB.
- A trailer gallery in the game details. Games keep every trailer from IGDB (new `trailers` list, with `trailer_url` still the main one); when there is more than one, thumbnails under the player switch between them. Administrators can edit the list on the dashboard (**Trailer gallery**, one link per line).
- Rank badges for the XP ranks, from Rookie to Legend, each with its own icon and colour.
  - **My profile** shows the current rank badge and every rank's badge, earned or still locked, with the level it unlocks at. The leaderboard shows each player's badge.
  - Reviews and comments show their author's badge (new `author_rank` field), and the user directory shows each user's badge and XP (new `xp` and `rank` fields).
  - `GET /users/me/xp` and the leaderboard now include `rank_key`, and each rank in `ranks` has a `key`.
- Migration `0001_add_game_category_trailers` adds the `category` and `trailers` columns to `games`; it runs when the app starts.
- Migration `0003_add_game_store_and_map_urls` adds optional store and interactive-map URLs to `games`; it runs when the app starts.
- Seasonal themes: **Spring**, **Summer**, **Fall**, **Winter**, **Halloween**, **Easter**, **Christmas**, and **New Year's Eve**, in the **Theme** menu of every page, each with slowly falling decorations (still when the system asks for reduced motion). **Seasonal (auto)** picks one by date: Halloween from 17 October to 1 November, Easter from Palm Sunday to Easter Monday, Christmas from 1 to 26 December, New Year's Eve from 27 December to 1 January, and otherwise the season.
- Reviews and comments are written in a rich text editor (Quill): bold, italic, underline, strike-through, lists, quotes, and links.
  - The server keeps only that formatting and drops everything else, including scripts and unsafe links. Links open in a new tab.
  - The length limits (2,000 characters for reviews, 1,000 for comments) count the text, not the formatting.
  - Older plain-text reviews and comments, and plain text sent through the API, are shown as before.
- Moderation for reviews and comments, on a new **Moderation** page for administrators (`/admin/moderation`, in the **Tools** sidebar group).
  - **Blocked words**: a post that uses one is held for review (only its author and administrators see it until it is approved) or refused, as the administrators choose. Words match whole words, ignoring case.
  - **Reports**: every signed-in user can report someone else's post as spam, offensive, spoilers, off topic, or other, with optional details. A post with 3 open reports (adjustable) is hidden until an administrator looks at it.
  - The page lists held, hidden, and reported posts with their reports. Administrators can approve, hide, or delete each one, with an optional note to the author.
  - Authors are notified when an administrator hides, approves, or deletes their post, including deletes from the game details. Administrators are notified when a post is held or hidden by reports.
  - Held and hidden posts don't count in the review count or average, and earn their XP only once approved.
  - New endpoints: `POST /games/{game_id}/reviews/{review_id}/report`, `POST /games/{game_id}/comments/{comment_id}/report`, `GET`/`PUT /admin/moderation/settings`, `GET /admin/moderation/queue`, and `POST /admin/moderation/{kind}/{id}/approve`, `/hide`, and `/remove`. Reviews and comments now include `status` and `reported` (and `open_reports` for administrators).
  - New event: `moderationChanged`.
- A countdown in the game details for games that are not out yet, on the library and releases pages: days, hours, minutes and seconds to the release date, and a bar that fills over the final year before launch. When the countdown ends, the details show **Buy now** when a store URL is available and unlock reviews. The API also locks reviews until release. Store URLs are imported from IGDB when available and can be edited by administrators.
- Released game details show an interactive map when a map URL is set, with a link to open it and a search link when no map URL is configured. Administrators can edit the map URL.
- XP, levels and ranks. Users earn XP for a daily visit, reviews, comments, wishlist and favorite picks, feedback, completing their profile, and turning on two-step sign-in.
  - Each action pays once per game, comment or feedback, so undoing and redoing it never pays twice. Comments pay up to 5 times a day and feedback up to 3. XP is never taken away.
  - Level L needs 50 × L × (L − 1) XP in total, up to a maximum of level 100. Ranks now extend from **Rookie** (level 1) through **Apex** (level 100), with nine new ranks beyond **Legend**.
  - **My profile** shows the level, rank, progress to the next level, recent XP, how to earn more, and a leaderboard. It updates live (new event `xpChanged`), and reaching a new level sends a notification.
  - New endpoints: `GET /users/me/xp` and `GET /users/xp/leaderboard`.
- A **Development switches** panel on the dashboard, to skip two-step sign-in for every account while developing. It only works when the server runs with the new setting `APP_ENV=development` (the default is `production`); otherwise turning it on is refused and a saved "on" is ignored. New endpoints: `GET`/`PUT /admin/development/two-factor`.
- Emails now have an HTML version, with the lcpgamecol header, sign-in codes in large type, and a button for the main link (password reset, feedback replies, and messages). The plain-text version is still included.

- **Reviews** and **Comments** sections in the game details, on the library and upcoming releases pages.
  - Every signed-in user can leave one review per game, with 1 to 5 stars and optional text (up to 2,000 characters). Posting again updates it. The section shows the average rating and the number of reviews.
  - Comments are free-form (up to 1,000 characters each), newest first.
  - Authors can delete their own reviews and comments; administrators can delete anyone's.
  - On the releases page, reviewing or commenting first copies the release into the library, like **Add to wishlist**.
  - Both sections update live (new events `reviewsChanged` and `commentsChanged`). Deleting a game deletes its reviews and comments.
  - New endpoints: `GET /games/{game_id}/reviews`, `PUT /games/{game_id}/reviews/mine`, `DELETE /games/{game_id}/reviews/{review_id}`, `GET`/`POST /games/{game_id}/comments`, and `DELETE /games/{game_id}/comments/{comment_id}`.
- Italian, Spanish, and Japanese translations for every page. Pick them from the **Language** menu; dates and times follow the chosen language.
- An **Access control** panel on the Special features page, with an on/off switch for each rule. See **Access control** in the README.
  - **Geoblock**: block the listed countries, or allow only the listed countries, and optionally block visitors whose country cannot be found.
  - **VPN checker**: block visitors using a VPN, proxy, or Tor, and optionally hosting providers and data centres. **Check an address** shows the country, VPN and hosting status of any address and whether the current rules would let it in.
  - **Scheduled lockdown**: close the library every week on chosen days and times, or once between two dates, in a chosen time zone, with an optional message for visitors.
  - Blocked visitors see a page that says why (`403`, or `503` with `Retry-After` during a lockdown); API clients get a `reason` field. The panel lists the last 50 blocked requests.
  - Administrators are never blocked, and the dashboard sign-in always stays open.
  - Countries and VPNs are looked up with ip-api.com by default and cached. New settings: `ACCESS_CONTROL_DISABLED`, `ACCESS_CONTROL_TRUST_PROXY`, `GEOIP_COUNTRY_HEADER`, `IP_LOOKUP_URL`, `IP_LOOKUP_TIMEOUT_SECONDS`, and `IP_LOOKUP_CACHE_SECONDS`.
  - New endpoints: `GET`/`PUT /admin/access-control` and `GET /admin/access-control/check-ip`.
  - New dependency: `tzdata`, for time zones on Windows.
- Two-step sign-in for every account, set up in **My profile → Security**. Choose an authenticator app (scan a QR code) or codes sent by email, and get 10 one-time recovery codes.
  - Sign-in asks for the code after the password, on the library, releases and dashboard sign-in panels. You can also enter a recovery code or, for email, ask for a new code.
  - Turning it off or making new recovery codes asks for the password again. Administrators can turn it off for a user from the user directory.
  - `POST /auth/token` now answers `{"two_factor_required": true, "challenge_token": ..., "method": ...}` for these accounts. Finish with `POST /auth/two-factor/verify` (`POST /auth/two-factor/resend` emails a new code).
  - New endpoints: `GET /users/me/two-factor`, and `POST` on `/users/me/two-factor/setup`, `/enable`, `/disable` and `/recovery-codes`, plus `DELETE /admin/users/{username}/two-factor`.
  - New dependency: `segno`, for the QR code.
- A **Forgot your password?** page at `/reset-password`, linked from every sign-in panel. It emails a one-time link (valid for 1 hour) to the address on the profile.
  - Administrators can create a link from the user directory, for users without an email address.
  - Changing the password with a link signs the account out everywhere, and the user gets a notification and an email about it.
  - New endpoints: `POST /auth/password-reset/request`, `GET /auth/password-reset/check`, `POST /auth/password-reset/confirm`, and `POST /admin/users/{username}/password-reset`.
  - New settings: `PASSWORD_RESET_TTL_SECONDS`, `PASSWORD_RESET_MAX_PER_CLIENT`, and `PASSWORD_RESET_WINDOW_SECONDS`.
- The user directory shows whether each user has two-step sign-in on (`two_factor_enabled` in `/admin/users`).
- A **Feedback** page at `/feedback` for every signed-in user, linked from the library, the releases page, the profile page, and the administrator sidebar.
  - Send a bug report, idea, question, praise, or other feedback, optionally with the page it is about, and follow its status and replies.
  - Administrators get an **All feedback** panel (`/feedback#manage`) to filter by status, change the status, reply, and delete. New feedback notifies every administrator.
  - Replies notify the user and are emailed to them when their profile has an email address. The panel shows whether each reply was emailed.
  - New endpoints: `POST /feedback`, `GET /feedback/mine`, and for administrators `GET /admin/feedback`, `PUT` and `DELETE` on `/admin/feedback/{feedback_id}`.
- Notifications and messages buttons at the top of the sidebar on every page, with unread badges that update live.
  - The bell lists notifications (feedback replies and status changes, new messages, and new feedback for administrators). Open one to go where it points, delete it, or mark all as read.
  - The envelope opens your inbox and sent messages. Write to any account, read, reply, and delete; a deleted message disappears only for you.
  - Links such as `/profile?inbox=messages` open the dialog directly; emails use them.
  - New endpoints: `GET /notifications`, `POST /notifications/read-all`, `POST /notifications/{id}/read`, `DELETE /notifications/{id}`, `GET`/`POST /messages`, `GET /messages/recipients`, `POST /messages/{id}/read`, and `DELETE /messages/{id}`.
  - New live events: `notificationsChanged` and `messagesChanged` (sent only to their owner) and `feedbackChanged`.
- Optional email over SMTP (`SMTP_HOST` and related settings), or to `.eml` files in `MAIL_OUTBOX_DIR` while developing. See **Email** in the README.
- An **Email for notifications** field on your profile. `PUT /users/me/profile` and `PUT /admin/users/{username}` accept `email`; leaving it out keeps the current address.
- `scripts/audit_report.py` (`npm run audit-report`) turns Lighthouse and security audit results into HTML pages: one per run and an index of every run with trends. Both audit scripts now write these pages after each run (`--no-html` to skip). Lighthouse summaries now also store the score of every audited category.
- Game details in the library now have **Add to wishlist** and **Add to favorites** buttons for every signed-in user, and **Edit** and **Delete** buttons for administrators.
  - Wishlists and favorites are kept per user. Favorites are the same list administrators see in the user directory (up to 12 games).
  - **Edit** opens the administrator dashboard with that game ready to edit (`/admin?edit-game=<id>`).
  - The four buttons are round icon buttons. Their labels appear as tooltips (`title`) and are read by screen readers (`aria-label`).
  - Game cards show a heart or bookmark badge when the game is in your favorites or on your wishlist.
- The upcoming releases page has the same four buttons. Releases come from IGDB, so Add to wishlist, Add to favorites, and Edit first copy the release into the library (the server fetches the data from IGDB; importing the same release twice reuses the first copy). Delete appears once a release is in the library and removes only the library copy.
- **Sort by** menus on the library and upcoming releases pages. Your choice is remembered in the browser.
  - Library: first or recently added, title (A–Z or Z–A), newest or oldest releases, highest user or critic rating, and most or least played. Sorting happens on the server, so it applies across all pages, and games with no rating or playtime are listed last.
  - Releases: release date (soonest or latest), most anticipated (IGDB hype), title, and highest user or critic rating.
  - New query parameters `sort` and `order` on `GET /games`, `/games/page`, `/games/search`, and `/games/all-releases`. Without them, the order is the same as before.
- New endpoints for releases: `GET /games/igdb/links?ids=…`, `GET /games/igdb/{igdb_id}`, and `POST /games/igdb/{igdb_id}/import`.
- New endpoints: `GET /users/me/game-lists`, and `PUT`/`DELETE` on `/games/{game_id}/wishlist` and `/games/{game_id}/favorite`.
- Live updates over the SignalR protocol at `/hubs/library` (JSON hub protocol over WebSockets).
  - The library and the administrator dashboard refresh by themselves when games or achievements change, and a **Live** indicator shows the connection state.
  - Events: `gameChanged`, `achievementChanged`, and `listsChanged`, which is sent only to the user who owns the list.
  - The browser uses `@microsoft/signalr`. Python clients can connect with `signalrcore` (now in `requirements.txt`).
- A **My profile** page at `/profile` for every signed-in user, linked from the library, the releases page, and the administrator sidebar.
  - Edit your display name, bio, location, avatar, and cover. It is the same profile administrators see in the user directory.
  - Reorder or remove your favorite games, and see your wishlist with buttons to remove a game or add it to your favorites.
  - The page refreshes by itself when your lists change in another tab.
- New endpoints: `GET` and `PUT` on `/users/me/profile`. Leaving `favorite_game_ids` out of a `PUT` keeps your favorites as they are.
- `TODO.md` and this changelog.

### Changed

- Pages now load a single minified script, `public/dist/scripts/all.min.js`, built from every file in `public/scripts/` by `npm run build-js` (also run by `npm run build`, `npm start`, and the `startw*` watchers, which rebuild it when a script changes). Third-party scripts (SignalR, Bootstrap, and Quill from the CDN) are still loaded on their own.
  - Each source file is wrapped as a module inside the bundle, so files that declare the same names no longer clash. A page lists the modules it runs, in order, in the script tag's `data-modules` attribute, for example `<script src="/public/dist/scripts/all.min.js" data-modules="core/i18n core/sidebar admin/admin"></script>`.
  - A source map, `all.min.js.map`, is written next to the bundle.
  - The per-file `*.min.js` scripts in `public/dist/scripts/<folder>/` are no longer built, and the build removes old ones.
- On the dashboard, **Platforms**, **Game modes**, and **Editions** are now dropdowns with a checkbox for each choice, instead of free-text fields. Values from IGDB that are not in the list (for example "PC (Microsoft Windows)") appear as extra choices, and **Add another option** accepts a value that is not listed. The values are saved as before (comma-separated).
- Better language flags: the United States flag has its 13 stripes and 50 stars, Portugal has the armillary sphere and shield, Brazil has its globe, band and stars, Spain has its coat of arms, and Japan's disc has the right size. Flags have rounded corners and a thin outline, so mostly white flags stay visible on light themes, and they are no longer shrunk by their border.
- On the dashboard, the game export and import controls are hidden together with the records when **Hide records** is used.
- The sidebar is now on every page for every signed-in user, including the library and releases pages. Notifications, Messages and Feedback are at the top, in a new **Activity** group, instead of in the page header. Administrators also see the dashboard and tools links. The links are built by `sidebar.js`, so pages only include an empty `<aside id="admin-sidebar">`.
- When the sidebar is shown, the top bar of the administrator, profile and feedback pages no longer repeats its links.
- `GET /users` now returns the signed-in user's `role` as well as their `username`.
- The **Liquid glass** theme was redesigned for the library and the administrator pages: translucent panels over a slowly moving colour background, light edges on panels, glass-style buttons and inputs, and a see-through details dialog. It falls back to solid panels when the browser can't blur the background or the system asks for reduced transparency, and it stops animating when reduced motion is requested.
- Automatic and live dashboard refreshes no longer discard unsaved changes in the game or achievement forms, and they keep the selected game.

### Fixed

- The **Buy now** button in the release countdown was shown as a plain link on the library and releases pages; it is now styled as a button.
- The administrator top bar no longer overlaps "API" and "Language" on wide screens, and no longer runs off the side of the screen on phones, where the notifications, messages and log out buttons could not be reached.
- On the library pages, the theme menu no longer spills past the right edge of the page.
- On narrow screens, the upcoming releases filter now wraps onto several rows instead of squeezing every field into one.
- Labels in `aria-label`, `title`, `placeholder`, and `alt` attributes that scripts change after the page loads (for example, a button switching between "Add to wishlist" and "Remove from wishlist") are now translated. Before, the translator restored the first label it had seen.
- Release details on the upcoming releases page asked for achievements using the IGDB id. They found nothing, or the achievements of an unrelated library game that happened to have the same id. They now show the achievements of the release's library copy, update live, and explain how to track achievements when the release is not in the library yet.
- Added missing Portuguese, German, and French translations for the library, the administrator dashboard, special features, the user directory, age ratings, screenshots, and toast messages.
- Registration hints shown by the browser ("The passwords do not match." and others) are now translated.
- With the **Auto** theme, the light-mode hover glow on game cards no longer appears in other themes when the system uses a light colour scheme.

### Security

- When `JWT_SECRET` is not set, tokens are now signed with a random secret generated at startup. Before, the app used a fixed default secret that anyone could use to create valid tokens, including administrator tokens.
- Upgraded `anyio` to 4.14.2 or later and `msgpack` to 1.2.3 or later to fix known vulnerabilities.
- Semgrep is no longer installed in the project environment. It pins vulnerable versions of `mcp` and `opentelemetry-api`; install it with `uv tool install semgrep==1.182.1` instead.
- `scripts/lighthouse_audit.py` now only opens `http` and `https` URLs.

## [1.0.0]

### Added

- First release: game and achievement API, game library, upcoming releases, administrator dashboard, file uploads, user directory, sign-up, and English, Portuguese, German, and French translations.
