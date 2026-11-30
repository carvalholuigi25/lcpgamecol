# TODO

Planned work and known gaps. Move items to `CHANGELOG.md` when they ship.

## Live updates

- [ ] Share live events between server processes (for example, with Redis) so the app can run more than one worker. Today each process only reaches its own connections.
- [ ] Close live connections when the sign-in session expires. Today a connection stays open until the browser disconnects.
- [ ] Refresh the user directory and special features pages when profiles, favorites, or uploads change.
- [ ] Add a `profilesChanged` event for administrators when a user changes their favorites.

## Features

- [ ] Let users edit their comments.
- [ ] Let users appeal a hidden or removed post, and keep a moderation history (who approved, hid, or deleted what, and when).
- [ ] Load Quill from `/nmodules` (add it to `package.json`) instead of the jsDelivr CDN, so the editors work offline.
- [ ] Show the one-off milestone achievements (`/users/me/achievements`) on the web profile page; the mobile app already has them.
- [ ] Translate the new mobile app strings (passkeys, security, XP, achievements, notifications, feedback, themes, pagination) into the other languages.
- [ ] Serve `/.well-known/apple-app-site-association` and `/.well-known/assetlinks.json` so passkeys work in the native apps.
- [ ] Add the seasonal themes to the API docs theme menu (`/docs`).
- [ ] Add cool personalization for user profile.

## Access control

- [ ] Keep the list of recently blocked requests in the database. Today it is in memory, per server process, and empty after a restart.
- [ ] Check live connections (`/hubs/library`) against the access rules. Today only HTTP requests are checked.
- [ ] Support a local GeoIP database (for example MaxMind GeoLite2) as an alternative to the ip-api.com lookup, which is free only for non-commercial use and limited to about 45 lookups per minute.
- [ ] Let administrators allow specific addresses or accounts through the VPN checker.
- [ ] Warn signed-in users before a scheduled lockdown starts.

## Translations

- [ ] Have native speakers review the Italian, Spanish, and Japanese translations. Some UI text is built from several fragments, which may not join naturally in every language.

## Wishlist and favorites

- [ ] Add "My wishlist" and "My favorites" filters to the library.
- [ ] Let users upload their own avatar and cover images. Today only administrators can upload, so viewers must paste an image link.
- [ ] Count per-user wishlists on the dashboard. The **Wishlist** card still uses the shared `wishlisted` field, and that field could then be removed.
- [ ] Decide whether viewers should be able to add releases to the shared library. Today, wishlisting or favoriting a release imports it for everyone.
- [ ] Refresh imported games from IGDB (titles, dates, and covers change before release).

## Library

- [ ] Filter the library on the server (genre, age rating, category, platform). Today the dropdowns only filter and list the 12 games on the current page.
- [ ] Let administrators edit a game inside the details dialog, without opening the dashboard.
- [ ] Let administrators name a store link themselves. Today the name on the **Buy now** button comes from the link's web address.
- [ ] Offer an "Undo" right after a game is deleted.

## Quality

- [ ] Find and fix the `Unexpected token 'export'` error logged when the library loads (one of the scripts loaded from `/nmodules` is an ES module but is loaded as a classic script).
- [ ] Add placeholder images for seed achievements whose icons return 404.
- [ ] Add browser tests for the library, releases, and dashboard (Playwright), including countdown completion, purchase links, map embeds, and review unlocking.
- [ ] Add a check that fails when a UI string has no translation.
- [ ] Version the script bundle URL (for example `all.min.js?v=<hash>`) so browsers fetch a new build right away. Today `/public` files are cached for an hour (`STATIC_CACHE_MAX_AGE`), so a new bundle can take up to an hour to reach a browser.
- [ ] Keep the dashboard's platform, game mode, and edition choices in one place. Today `admin.js` repeats the `Gameplatforms`, `GameModes`, and `GameEdition` enums (a test checks they match); an endpoint could serve them instead.


## Other

- [x] Add the language hungary
- [x] Add small and responsive logos for platform in game details (if unavaliable, hide it)
- [x] In admin page, when the records is hidden by clicked showed records button, hide export / import games stuff.
- [x] Merge all minified scripts (except the CDN ones) into `all.min.js` and use it on every page.
- [x] Fix and improve the language flag images (Portugal, United States, and others).
- [x] Add multiple store links when adding or editing a game on the dashboard.
- [x] Turn the platforms, game modes, and editions fields into dropdowns with options.
- [ ] Change the format of checkbox from square to circle.
- [ ] Add replies to comments section.
- [ ] Add more favorite-games page-size choices (5, 10, 15, 20, 25, 50, 100, all); currently offers 12, 24, or 48.
- [ ] Modify pagination links names content to replace name with their respective icons (& move the name to the attribute title)
- [ ] Build a Cross-platform app in React Native by following PLANS.md