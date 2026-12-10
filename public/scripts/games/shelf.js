// Shared behaviour for the LCP Game Collection pages (login, rendering, details, logout).
// Page scripts call initShelf({ load, reset, refresh, gameActions }) after this file is loaded.

const mLoginPanel = document.getElementById("mlogin-panel");
const loginPanel = document.getElementById("login-panel");
const loginForm = document.getElementById("login-form");
const appPanel = document.getElementById("app-panel");
const loginStatus = document.getElementById("login-status");
const appStatus = document.getElementById("app-status");
const gamesContainer = document.getElementById("games");
const count = document.getElementById("count");
const gamesEmpty = document.getElementById("games-empty");
const pagination = document.querySelector(".pagination");
const searchInput = document.getElementById("search");
const hideNsfwInput = document.getElementById("hide-nsfw");
const detailsDialog = document.getElementById("game-details");
// Own modal dialog so the lightbox stacks above (and stays interactive over) the details dialog.
const lightboxDialog = document.getElementById("screenshot-lightbox");
const userMenu = document.getElementById("user-menu");
const userAvatar = document.getElementById("user-avatar");
const usernameDisplay = document.getElementById("username-display");
const logoutButton = document.getElementById("logout-button");
const clearFiltersButton = document.getElementById("clear-filters");
const detailsActions = document.getElementById("details-actions");
const detailsActionsStatus = document.getElementById("details-actions-status");
const DEFAULT_GAME_COVER = "/public/images/default-game-cover.svg";
const NSFW_RATINGS = new Set([
  "m", "ao", "sixteen", "eighteen", "cero_d", "cero_z", "usk_16", "usk_18",
  "grac_fifteen", "grac_eighteen", "class_ind_sixteen", "class_ind_eighteen",
  "acb_m", "acb_ma15", "acb_r18", "acb_rc",
]);
// Covers of the first cards are above the fold: fetch them right away instead of lazily.
const EAGER_COVER_COUNT = 4;
// The trailer player and screenshot lightbox are only needed inside the details dialog,
// so their libraries are fetched on demand instead of blocking the first page load.
const VIDEO_PLAYER_ASSETS = [
  "/nmodules/@videojs/cdn/global.css",
  "/nmodules/@videojs/cdn/video.css",
  "/nmodules/@videojs/cdn/video.js",
  "/nmodules/@videojs/cdn/media/youtube-video.js",
];
const SCREENSHOT_GALLERY_ASSETS = [
  "/nmodules/lightgallery/css/lightgallery-bundle.min.css",
  "/nmodules/lightgallery/lightgallery.umd.js",
  "/nmodules/lightgallery/plugins/zoom/lg-zoom.umd.js",
];
const LIST_ACTIONS = {
  wishlist: {
    path: "wishlist",
    list: "wishlist",
    stateKey: "wishlisted",
    add: "Add to wishlist",
    remove: "Remove from wishlist",
    icons: ["bi-bookmark-plus", "bi-bookmark-check-fill"],
    added: "Added to your wishlist.",
    removed: "Removed from your wishlist.",
  },
  favorite: {
    path: "favorite",
    list: "favorites",
    stateKey: "favorite",
    add: "Add to favorites",
    remove: "Remove from favorites",
    icons: ["bi-heart", "bi-heart-fill"],
    added: "Added to your favorites.",
    removed: "Removed from your favorites.",
  },
};
let games = [];
let currentProfile = null;
// "library": games are library rows. "releases": games are IGDB records, linked to a
// library copy (if any) through releaseLinks. null: no wishlist/favorite/edit/delete.
let gameActionsMode = null;
let myLists = { wishlist: new Set(), favorites: new Set() };
// IGDB id -> library game id, or null once we know the release is not in the library.
const releaseLinks = new Map();
let activeDetailsGameId = null;
let screenshotGallery = null;
let screenshotGalleryItems = [];
let screenshotGalleryOpen = false;
// The release countdown bar fills over the last COUNTDOWN_WINDOW_DAYS before launch.
const COUNTDOWN_WINDOW_DAYS = 365;
const DAY_MS = 24 * 60 * 60 * 1000;
let countdownTimer = null;
// Asset URL -> promise that settles once the stylesheet or script has loaded.
const loadedAssets = new Map();
let detailsTrailerIndex = 0;

// Sort selects hold "field:order" values; the choice is remembered per browser.
function initSortSelect(select, settingName, onChange) {
  if (!select) return () => ({});
  const saved = window.gamesLibrarySettings.get(settingName);
  if ([...select.options].some((option) => option.value === saved)) select.value = saved;
  select.addEventListener("change", () => {
    window.gamesLibrarySettings.set(settingName, select.value);
    onChange();
  });
  return () => {
    const [sort, order] = select.value.split(":");
    return { sort, order };
  };
}

function escapeHtml(value) {
  return String(value).replace(
    /[&<>"']/g,
    (character) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;",
      })[character],
  );
}

function isEmpty(value) {
  return value === null || value === undefined || value === "";
}

function convToArtworkMed(cover) {
  return String(cover).replace("t_thumb", "t_screenshot_med_2x");
}

function convToCoverBig(cover) {
  return String(cover).replace("t_thumb", "t_cover_big");
}

function coverOf(game) {
  const cover = game.cover_image_url || game.image_url;
  return cover ? convToCoverBig(cover) : "";
}

function artworkOf(game) {
  const artwork = game.screenshot_url;
  return artwork ? convToArtworkMed(artwork) : "";
}

function formatDetail(value) {
  if (isEmpty(value) || (Array.isArray(value) && value.length === 0)) return window.i18n.t("Not set");
  if (typeof value === "boolean") return window.i18n.t(value ? "Yes" : "No");
  return escapeHtml(Array.isArray(value) ? value.join(", ") : value);
}

function safeWebUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:" ? url : null;
  } catch {
    return null;
  }
}

function setImage(image, fallback, source, altText) {
  image.alt = altText;
  image.hidden = false;
  fallback.hidden = true;
  image.dataset.fallbackApplied = String(!source);
  image.onerror = () => {
    if (image.dataset.fallbackApplied !== "true") {
      image.dataset.fallbackApplied = "true";
      image.src = DEFAULT_GAME_COVER;
    } else {
      image.hidden = true;
      fallback.hidden = false;
    }
  };
  image.src = source || DEFAULT_GAME_COVER;
}

function loadAsset(url) {
  if (!loadedAssets.has(url)) {
    loadedAssets.set(url, new Promise((resolve, reject) => {
      const isStylesheet = url.endsWith(".css");
      const element = document.createElement(isStylesheet ? "link" : "script");
      if (isStylesheet) {
        element.rel = "stylesheet";
        element.href = url;
      } else {
        if (url.startsWith("/nmodules/@videojs/cdn/")) element.type = "module";
        element.async = false;
        element.src = url;
      }
      element.addEventListener("load", resolve);
      element.addEventListener("error", () => {
        loadedAssets.delete(url);
        element.remove();
        reject(new Error(`Failed to load ${url}`));
      });
      // Insert vendor styles before the page's own stylesheets so the page overrides still win.
      document.head.insertBefore(element, document.head.querySelector('link[rel="stylesheet"][href^="/public/"]'));
    }));
  }
  return loadedAssets.get(url);
}

function loadAssets(urls) {
  return Promise.all(urls.map(loadAsset));
}

function gameCard(game, index) {
  const cover = coverOf(game);
  const title = escapeHtml(game.title);
  const loading = index < EAGER_COVER_COUNT ? `fetchpriority="high"` : `loading="lazy"`;

  const coverHtml = `<img class="game-cover game-cover-image" src="${escapeHtml(cover || DEFAULT_GAME_COVER)}" alt="${title} cover" width="264" height="374" ${loading} decoding="async" data-fallback-applied="${!cover}"><div class="game-cover game-cover-fallback" hidden>No cover image</div>`;
  const lists = listStateOf(game);
  const badges = [
    lists.favorite ? `<i class="bi bi-heart-fill" role="img" aria-label="In your favorites" title="In your favorites"></i>` : "",
    lists.wishlisted ? `<i class="bi bi-bookmark-check-fill" role="img" aria-label="On your wishlist" title="On your wishlist"></i>` : "",
  ].join("");
  
    return `
    <article class="game panel">
      ${badges ? `<span class="game-badges">${badges}</span>` : ""}
      ${coverHtml}
      <div><h2 class="longtitle">${title}</h2><p class="hidden">${escapeHtml(game.description || "No description yet.")}</p></div>
      <div><div class="meta hidden"><span>${escapeHtml(game.genre || "Uncategorized")}</span><span>${escapeHtml(game.release_year ?? "")}</span></div><button class="details-button" type="button" data-game-id="${escapeHtml(game.id)}">View details</button></div>
    </article>`;
}

// Lists such as platforms and genres are stored as comma-separated strings, e.g. "PC, PlayStation 5".
function splitList(value) {
  const items = Array.isArray(value) ? value : String(value ?? "").split(",");
  return items.map((item) => String(item).trim()).filter(Boolean);
}

function platformsOf(game) {
  return splitList(game.platforms);
}

// Bootstrap Icons brand glyphs per platform family. Platforms without a known logo
// (Linux, retro consoles, ...) are shown by name only.
const PLATFORM_LOGOS = [
  [/playstation|ps[1-5p]?|ps vita/i, "bi-playstation"],
  [/xbox/i, "bi-xbox"],
  [/nintendo switch|^switch/i, "bi-nintendo-switch"],
  [/steam/i, "bi-steam"],
  [/^pc|windows/i, "bi-windows"],
  [/mac|ios|ipad|iphone|apple/i, "bi-apple"],
  [/android/i, "bi-android2"],
];

function platformLogoOf(platform) {
  return PLATFORM_LOGOS.find(([pattern]) => pattern.test(platform))?.[1] || null;
}

function platformDetail(key, value) {
  const platforms = splitList(value);
  if (!platforms.length) return `<dd class="val${key}">${formatDetail(null)}</dd>`;
  const items = platforms.map((platform) => {
    const logo = platformLogoOf(platform);
    const icon = logo ? `<i class="bi ${logo} platform-logo" aria-hidden="true"></i>` : "";
    return `<li class="platform-chip" title="${escapeHtml(platform)}">${icon}<span>${escapeHtml(platform)}</span></li>`;
  }).join("");
  return `<dd class="val${key}"><ul class="platform-list">${items}</ul></dd>`;
}

// Dropdown filters with checkboxes. Each one lists the values found in the loaded games,
// and an empty selection means "all". A game must match every filter that has a selection.
// Pages only include the dropdowns they want; missing ones are skipped.
const gameFilters = [
  { id: "platform-switch", valuesOf: platformsOf, all: "All platforms", many: "{count} platforms" },
  { id: "genre-switch", valuesOf: (game) => splitList(game.genre), all: "All genres", many: "{count} genres" },
  {
    id: "age-rating-switch",
    valuesOf: (game) => (game.esrb ? [game.esrb] : []),
    labelOf: (value) => window.i18n.t(getGameESRBLabel(value)),
    options: AGE_RATING_OPTIONS,
    all: "All age ratings",
    many: "{count} age ratings",
  },
  {
    id: "category-switch",
    valuesOf: (game) => splitList(game.category),
    labelOf: (value) => window.i18n.t(value),
    options: GAME_CATEGORIES,
    all: "All categories",
    many: "{count} categories",
  },
]
  .map((filter) => {
    const element = document.getElementById(filter.id);
    return element && {
      labelOf: (value) => value,
      ...filter,
      element,
      menu: element.querySelector(".platform-switch-menu"),
      label: element.querySelector(".platform-switch-label"),
      selected: new Set(),
      rendered: null,
    };
  })
  .filter(Boolean);

// count is the number of loaded games with this value; null for the "All ..." option.
function filterOption(value, text, checked, count = null) {
  const empty = count === 0 ? ` class="is-empty"` : "";
  const badge = count === null ? "" : `<span class="filter-count">${count}</span>`;
  return `<label${empty}><input type="checkbox" value="${escapeHtml(value)}"${checked ? " checked" : ""}><span class="filter-option-text">${escapeHtml(text)}</span>${badge}</label>`;
}

function updateFilterLabel(filter) {
  const selected = [...filter.selected];
  filter.label.textContent =
    selected.length === 0 ? window.i18n.t(filter.all)
    : selected.length === 1 ? filter.labelOf(selected[0])
    : window.i18n.t(filter.many, { count: selected.length });
  filter.element.toggleAttribute("data-active", selected.length > 0);
  if (clearFiltersButton) clearFiltersButton.hidden = !gameFilters.some((item) => item.selected.size > 0);
}

// Rebuilds a filter's checkboxes from the loaded games ("" is the "All ..." option).
// Filters with a fixed list of options (age ratings, categories) always show all of them,
// in that order, plus any unknown value found in the games. The others list what the
// loaded games have, alphabetically. Each option shows how many loaded games match it.
function renderFilterSwitch(filter) {
  const counts = new Map();
  for (const game of games) {
    for (const value of new Set(filter.valuesOf(game))) counts.set(value, (counts.get(value) || 0) + 1);
  }
  const byLabel = (a, b) => filter.labelOf(a).localeCompare(filter.labelOf(b), undefined, { sensitivity: "base" });
  const values = filter.options
    ? [...filter.options, ...[...counts.keys()].filter((value) => !filter.options.includes(value)).sort(byLabel)]
    : [...counts.keys()].sort(byLabel);
  // Only rebuild when the options or counts change, so toggling a checkbox keeps its focus.
  const key = `${window.i18n.language}|${values.map((value) => `${value}:${counts.get(value) || 0}`).join("|")}`;
  if (key === filter.rendered) return;
  filter.rendered = key;
  filter.selected = new Set(values.filter((value) => filter.selected.has(value)));
  filter.menu.innerHTML = [
    filterOption("", window.i18n.t(filter.all), filter.selected.size === 0),
    ...values.map((value) => filterOption(value, filter.labelOf(value), filter.selected.has(value), counts.get(value) || 0)),
  ].join("");
  filter.element.querySelector("summary").title = counts.size ? "" : window.i18n.t("Nothing to filter on this page");
  updateFilterLabel(filter);
}

function resetFilterSwitches() {
  for (const filter of gameFilters) {
    filter.selected = new Set();
    filter.rendered = null;
    filter.element.open = false;
    filter.menu.innerHTML = filterOption("", window.i18n.t(filter.all), true);
    updateFilterLabel(filter);
  }
}

// Lower-cases and strips accents so "pokemon" finds "Pokémon".
function normalizeSearchText(value) {
  return String(value ?? "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

// Every word of the query must appear somewhere in the game's searchable text, in any order,
// so "zelda switch" finds a Zelda game on Switch.
function searchTermsOf(query) {
  return normalizeSearchText(query).split(/\s+/).filter(Boolean);
}

function searchableTextOf(game, titleOnly) {
  const fields = titleOnly
    ? [game.title]
    : [game.title, game.genre, game.category, game.platforms, game.developer_name, game.publisher_name, game.release_year];
  return normalizeSearchText(fields.map((field) => (Array.isArray(field) ? field.join(" ") : field ?? "")).join(" "));
}

function filterGames(items) {
  const terms = searchTermsOf(searchInput.value);
  const globalTitleSearch = appPanel.dataset.globalSearch === "true";
  return items.filter((game) => {
    if (hideNsfwInput?.checked && NSFW_RATINGS.has(String(game.esrb ?? "").toLowerCase())) return false;
    const matchesFilters = gameFilters.every(
      (filter) => filter.selected.size === 0 || filter.valuesOf(game).some((value) => filter.selected.has(value)),
    );
    if (!matchesFilters) return false;
    if (terms.length === 0) return true;
    const text = searchableTextOf(game, globalTitleSearch);
    return terms.every((term) => text.includes(term));
  });
}

// Renders the loaded games, respecting the search box and the dropdown filters.
function renderGames() {
  gameFilters.forEach(renderFilterSwitch);
  const items = filterGames(games);
  count.textContent = window.i18n.t(items.length === 1 ? "{count} game" : "{count} games", {
    count: items.length,
  });
  gamesContainer.innerHTML = items.map(gameCard).join("");
  gamesEmpty.hidden = items.length > 0;
  // Hide pagination only when nothing was loaded: a search that empties this page must still
  // let the user move on to the next one.
  pagination.hidden = games.length === 0 || appPanel.dataset.globalSearch === "true";
}

function replaceSpaces(str) {
  return str.toLowerCase().replace(/\s+/g, '');
}

function getRatingStatus(rating) {
  if (!Number.isFinite(rating)) return "unknown";
  return rating >= 90 ? "excellent" :
    rating >= 80 ? "verygood" :
    rating >= 70 ? "good" :
    rating >= 50 ? "mediocre" :
    rating >= 40 ? "bad" :
    rating >= 30 ? "verybad" :
    "abysmal";
}

// Circular progress bar for 0-100 ratings; falls back to "Not set" text.
function ratingDetail(label, value) {
  const key = replaceSpaces(label);
  const rating = isEmpty(value) ? NaN : Math.min(100, Math.max(0, Math.round(Number(value))));
  if (!Number.isFinite(rating)) {
    return `<dd class="val${key} unknown">Not set</dd>`;
  }
  return `<dd class="val${key} ${getRatingStatus(rating)}" data-value="${rating}">
      <div class="progress-bar" role="progressbar" aria-label="${escapeHtml(label)}"
        aria-valuemin="0" aria-valuemax="100" aria-valuenow="${rating}" style="--rating: ${rating}">
        <span class="progress-label">${rating}%</span>
      </div>
    </dd>`;
}

const richTextTags = new Set(["P", "BR", "H3", "H4", "STRONG", "B", "EM", "I", "U", "S", "OL", "UL", "LI", "A", "BLOCKQUOTE"]);

// Rebuild rich text (admin game fields, reviews and comments) keeping only the
// formatting the Quill editors produce.
function sanitizeRichText(html) {
  const source = new DOMParser().parseFromString(html, "text/html").body;
  const output = document.createElement("div");
  const copyChildren = (from, to) => {
    for (const node of from.childNodes) {
      if (node.nodeType === Node.TEXT_NODE) {
        to.append(node.textContent);
      } else if (node.nodeType === Node.ELEMENT_NODE && richTextTags.has(node.tagName)) {
        const element = document.createElement(node.tagName);
        const url = node.tagName === "A" && safeWebUrl(node.getAttribute("href"));
        if (url) {
          element.href = url.href;
          element.target = "_blank";
          element.rel = "noopener noreferrer";
        }
        if (node.tagName === "LI" && ["bullet", "ordered"].includes(node.dataset.list)) {
          element.dataset.list = node.dataset.list;
        }
        copyChildren(node, element);
        to.append(element);
      } else if (node.nodeType === Node.ELEMENT_NODE) {
        copyChildren(node, to);
      }
    }
  };
  copyChildren(source, output);
  return output.innerHTML;
}

function richTextDetail(key, value) {
  if (isEmpty(value)) return `<dd class="val${key}">${formatDetail(value)}</dd>`;
  const html = /<[a-z][\s\S]*>/i.test(value) ? sanitizeRichText(value) : escapeHtml(value);
  return `<dd class="val${key} rich-text" translate="no">${html}</dd>`;
}

function getGamesDetailsRes(label, value) {
  const key = replaceSpaces(label);
  let detail;
  if (label.toLowerCase().includes("rating")) {
    detail = ratingDetail(label, value);
  } else if (label.toLowerCase().includes("system requirements")) {
    detail = richTextDetail(key, value);
  } else if (label === "Platforms") {
    detail = platformDetail(key, value);
  } else if (label === "Website" && safeWebUrl(value)) {
    const url = safeWebUrl(value);
    detail = `<dd class="val${key}"><a href="${escapeHtml(url.href)}" target="_blank" rel="noopener noreferrer">${escapeHtml(url.hostname)}</a></dd>`;
  } else {
    detail = `<dd class="val${key}">${formatDetail(value)}</dd>`;
  }

  return `
  <div class="${key}">
    <dt class="lbl${key}">${label}</dt>
    ${detail}
  </div>`;
}

const YOUTUBE_HOSTS = ["youtube.com", "www.youtube.com", "m.youtube.com", "youtube-nocookie.com", "www.youtube-nocookie.com", "youtu.be"];

function youtubeIdOf(url) {
  if (!YOUTUBE_HOSTS.includes(url.hostname)) return null;
  const videoId = url.hostname === "youtu.be"
    ? url.pathname.slice(1)
    : url.searchParams.get("v") || url.pathname.match(/^\/(?:embed|shorts)\/([^/]+)/)?.[1];
  return videoId && /^[\w-]+$/.test(videoId) ? videoId : null;
}

// The main trailer (trailer_url) comes first, followed by the rest of the gallery.
function trailerUrlsOf(game) {
  const seen = new Set();
  const urls = [];
  for (const value of [game.trailer_url, ...(Array.isArray(game.trailers) ? game.trailers : [])]) {
    const url = typeof value === "string" ? safeWebUrl(value.trim()) : null;
    // Different links to the same YouTube video count once.
    const key = url && (youtubeIdOf(url) || url.href);
    if (!url || seen.has(key)) continue;
    seen.add(key);
    urls.push(url);
  }
  return urls;
}

function renderTrailers(game) {
  const section = document.getElementById("details-trailer-section");
  const heading = document.getElementById("details-trailer-title");
  const gallery = document.getElementById("details-trailer-gallery");
  const urls = trailerUrlsOf(game);
  detailsTrailerIndex = 0;
  section.hidden = urls.length === 0;
  if (heading) {
    heading.textContent = urls.length > 1
      ? window.i18n.t("Trailers ({count})", { count: urls.length })
      : window.i18n.t("Trailer");
  }
  gallery?.replaceChildren();
  if (gallery) gallery.hidden = urls.length < 2;
  playTrailer(urls[0]);
  if (!gallery || urls.length < 2) return;

  for (const [index, url] of urls.entries()) {
    const button = document.createElement("button");
    button.className = "details-trailer-thumb";
    button.type = "button";
    button.setAttribute("aria-label", window.i18n.t("Play trailer {number}", { number: index + 1 }));
    button.setAttribute("aria-pressed", String(index === 0));
    const videoId = youtubeIdOf(url);
    if (videoId) {
      const image = document.createElement("img");
      image.src = `https://i.ytimg.com/vi/${encodeURIComponent(videoId)}/mqdefault.jpg`;
      image.alt = "";
      image.loading = "lazy";
      image.decoding = "async";
      image.addEventListener("error", () => image.remove());
      button.append(image);
    }
    const label = document.createElement("span");
    label.className = "details-trailer-thumb-label";
    label.innerHTML = `<i class="bi bi-play-circle-fill" aria-hidden="true"></i>`;
    label.append(document.createTextNode(` ${index + 1}`));
    button.append(label);
    button.addEventListener("click", () => {
      if (index === detailsTrailerIndex) return;
      detailsTrailerIndex = index;
      for (const thumbnail of gallery.children) {
        thumbnail.setAttribute("aria-pressed", String(thumbnail === button));
      }
      playTrailer(url);
    });
    gallery.append(button);
  }
}

// Shows one trailer in the player area (Video.js for YouTube and video files, an iframe for
// Vimeo, otherwise a link).
function playTrailer(url) {
  const container = document.getElementById("details-trailer");
  container.replaceChildren();
  if (!url) return;

  let media = null;
  const youtubeId = youtubeIdOf(url);
  if (youtubeId) {
    media = document.createElement("youtube-video");
    media.setAttribute("src", `https://www.youtube.com/watch?v=${encodeURIComponent(youtubeId)}`);
  } else if (/\.(mp4|webm|ogg)$/i.test(url.pathname)) {
    media = document.createElement("video");
    media.src = url.href;
    media.preload = "metadata";
    media.playsInline = true;
  }

  if (media) {
    const player = document.createElement("video-player");
    const skin = document.createElement("video-skin");
    skin.className = "details-trailer-video";
    skin.style.display = "block";
    skin.style.width = "100%";
    skin.style.aspectRatio = "16 / 9";
    if (youtubeId) {
      media.addEventListener("error", () => {
        if (player.isConnected) {
          player.replaceWith(trailerLink(url, "Embedded playback failed. Watch on YouTube"));
        }
      }, { once: true });
    }
    skin.append(media);
    player.append(skin);
    container.append(player);
    loadAssets(VIDEO_PLAYER_ASSETS).catch(() => {
      if (player.isConnected) player.replaceWith(trailerLink(url));
    });
    return;
  }

  let embedUrl = "";
  if (["vimeo.com", "www.vimeo.com", "player.vimeo.com"].includes(url.hostname)) {
    const videoId = url.pathname.match(/\/(?:video\/)?(\d+)/)?.[1];
    if (videoId) embedUrl = `https://player.vimeo.com/video/${videoId}`;
  }

  if (embedUrl) {
    const frame = document.createElement("iframe");
    frame.className = "details-trailer-frame";
    frame.title = "Game trailer";
    frame.src = embedUrl;
    frame.allow = "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share";
    frame.allowFullscreen = true;
    frame.setAttribute("sandbox", "allow-scripts allow-same-origin allow-presentation");
    frame.referrerPolicy = "strict-origin-when-cross-origin";
    container.append(frame);
    return;
  }

  container.append(trailerLink(url));
}

function trailerLink(url, text = "Watch trailer") {
  const link = document.createElement("a");
  link.href = url.href;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.textContent = text;
  return link;
}

function renderScreenshotGallery(game) {
  const section = document.getElementById("details-screenshots-section");
  const gallery = document.getElementById("details-screenshot-gallery");
  const screenshot = document.getElementById("details-screenshot");
  const fallback = document.getElementById("details-screenshot-fallback");
  const imageUrls = [...new Set([game.screenshot_url, ...(game.screenshots || [])]
    .filter((url) => typeof url === "string" && safeWebUrl(url)))];
  gallery.replaceChildren();
  section.hidden = imageUrls.length === 0;
  // Warm the lightbox up while the user looks at the thumbnails, so opening it feels instant.
  if (imageUrls.length) loadAssets(SCREENSHOT_GALLERY_ASSETS).catch(() => {});
  screenshotGalleryItems = imageUrls.map((imageUrl, index) => ({
    src: imageUrl,
    thumb: imageUrl,
    alt: `${game.title} screenshot ${index + 1}`,
    subHtml: `<h4>${escapeHtml(game.title)}</h4><p>Screenshot ${index + 1}</p>`,
  }));
  for (const [index, imageUrl] of imageUrls.entries()) {
    const button = document.createElement("button");
    button.className = "details-screenshot-thumb";
    button.type = "button";
    button.setAttribute("aria-label", `Show screenshot ${index + 1}`);
    button.setAttribute("aria-pressed", String(index === 0));
    const image = document.createElement("img");
    image.src = imageUrl;
    image.alt = `${game.title} screenshot ${index + 1}`;
    image.loading = "lazy";
    button.append(image);
    button.addEventListener("click", async () => {
      setImage(screenshot, fallback, imageUrl, image.alt);
      for (const thumbnail of gallery.children) {
        thumbnail.setAttribute("aria-pressed", String(thumbnail === button));
      }
      try {
        await loadAssets(SCREENSHOT_GALLERY_ASSETS);
      } catch {
        return;
      }
      if (!button.isConnected || !detailsDialog.open) return;
      if (!screenshotGallery) {
        screenshotGallery = window.lightGallery(gallery, {
          container: lightboxDialog,
          download: false,
          dynamic: true,
          dynamicEl: screenshotGalleryItems,
          plugins: [window.lgZoom],
        });
        gallery.addEventListener("lgAfterClose", () => {
          screenshotGalleryOpen = false;
          if (lightboxDialog.open) lightboxDialog.close();
        });
      } else {
        screenshotGallery.refresh(screenshotGalleryItems);
      }
      if (!lightboxDialog.open) lightboxDialog.showModal();
      screenshotGallery.openGallery(index, button);
      screenshotGalleryOpen = true;
    });
    gallery.append(button);
  }
  screenshotGallery?.refresh(screenshotGalleryItems);
}

// IGDB release dates are midnight UTC; a bare release year has no countdown.
function releaseTimeOf(game) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(game.release_date || "")) return null;
  const time = Date.parse(`${game.release_date}T00:00:00Z`);
  return Number.isNaN(time) ? null : time;
}

function stopReleaseCountdown() {
  if (countdownTimer !== null) window.clearInterval(countdownTimer);
  countdownTimer = null;
}

function renderReleaseCountdown(game) {
  stopReleaseCountdown();
  const section = document.getElementById("details-countdown");
  if (!section) return;
  const releaseTime = releaseTimeOf(game);
  section.hidden = releaseTime === null;
  if (section.hidden) return;

  const heading = document.getElementById("details-countdown-title");
  const releaseDate = document.getElementById("details-countdown-date");
  const progress = document.getElementById("details-countdown-progress");
  const caption = document.getElementById("details-countdown-caption");
  const buyNow = document.getElementById("details-buy-now");
  const units = Object.fromEntries(
    [...section.querySelectorAll("[data-countdown-unit]")].map((element) => [element.dataset.countdownUnit, element]),
  );
  const windowMs = COUNTDOWN_WINDOW_DAYS * DAY_MS;
  delete section.dataset.released;
  const storeUrls = storeUrlsOf(game);
  renderStoreLinks(buyNow, storeUrls);
  buyNow.hidden = !storeUrls.length || releaseTime > Date.now();

  const tick = () => {
    const remaining = Math.max(0, releaseTime - Date.now());
    const seconds = Math.floor(remaining / 1000);
    units.days.textContent = Math.floor(seconds / 86400).toLocaleString(localeByLanguage[window.i18n.language]);
    units.hours.textContent = String(Math.floor(seconds / 3600) % 24).padStart(2, "0");
    units.minutes.textContent = String(Math.floor(seconds / 60) % 60).padStart(2, "0");
    units.seconds.textContent = String(seconds % 60).padStart(2, "0");
    releaseDate.textContent = new Date(releaseTime).toLocaleDateString(localeByLanguage[window.i18n.language], {
      dateStyle: "full",
      timeZone: "UTC",
    });
    const percent = Math.round(Math.min(1, Math.max(0, 1 - remaining / windowMs)) * 100);
    progress.value = percent;
    if (remaining > 0) {
      heading.textContent = window.i18n.t("Coming soon");
      caption.textContent = remaining > windowMs
        ? window.i18n.t("More than a year to go.")
        : window.i18n.t("{percent}% of the final year before launch", { percent });
      return;
    }

    stopReleaseCountdown();
    section.dataset.released = "true";
    buyNow.hidden = !storeUrls.length;
    heading.textContent = window.i18n.t("Out now!");
    caption.textContent = window.i18n.t("The game is out now.");
    renderGameResources(game);
    renderGameMap(game);
    window.gameReviews?.unlock(game.id);
  };
  tick();
  if (releaseTime > Date.now()) countdownTimer = window.setInterval(tick, 1000);
}

// Known stores by host name; any other store shows its host name.
const STORE_NAMES = [
  ["steampowered.com", "Steam"],
  ["steamcommunity.com", "Steam"],
  ["epicgames.com", "Epic Games Store"],
  ["gog.com", "GOG"],
  ["playstation.com", "PlayStation Store"],
  ["xbox.com", "Xbox Store"],
  ["microsoft.com", "Microsoft Store"],
  ["nintendo.com", "Nintendo eShop"],
  ["nintendo.co.uk", "Nintendo eShop"],
  ["nintendo.co.jp", "Nintendo eShop"],
  ["humblebundle.com", "Humble Store"],
  ["itch.io", "itch.io"],
  ["apple.com", "App Store"],
  ["play.google.com", "Google Play"],
  ["ea.com", "EA app"],
  ["ubisoft.com", "Ubisoft Store"],
  ["battle.net", "Battle.net"],
  ["blizzard.com", "Battle.net"],
  ["amazon.com", "Amazon"],
  ["meta.com", "Meta Quest Store"],
  ["oculus.com", "Meta Quest Store"],
];

function storeNameOf(url) {
  const host = url.hostname.replace(/^www\./, "");
  const known = STORE_NAMES.find(([domain]) => host === domain || host.endsWith(`.${domain}`));
  return known ? known[1] : host;
}

// Every safe store link of a game; store_url (the main one) comes first.
function storeUrlsOf(game) {
  const links = [];
  for (const value of [game.store_url, ...(Array.isArray(game.store_urls) ? game.store_urls : [])]) {
    const url = safeWebUrl(value);
    if (url && !links.some((link) => link.href === url.href)) links.push(url);
  }
  return links;
}

function renderStoreLinks(container, urls) {
  container.replaceChildren(...urls.map((url) => {
    const link = document.createElement("a");
    link.className = "release-countdown-buy-now";
    link.href = url.href;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    const label = document.createElement("span");
    label.textContent = window.i18n.t("Buy now");
    const store = document.createElement("small");
    store.className = "release-countdown-store-name";
    store.textContent = storeNameOf(url);
    store.setAttribute("translate", "no");
    link.append(label, store);
    return link;
  }));
}

function isReleasedGame(game) {
  const releaseTime = releaseTimeOf(game);
  if (releaseTime !== null) return releaseTime <= Date.now();

  const releaseYear = Number(game.release_year);
  return Number.isInteger(releaseYear) && releaseYear > 0 && releaseYear < new Date().getUTCFullYear();
}

function renderGameResources(game) {
  const section = document.getElementById("details-resources-section");
  const links = document.getElementById("details-resource-links");
  if (!section || !links) return;

  links.replaceChildren();
  section.hidden = !isReleasedGame(game);
  if (section.hidden) return;

  const resources = [
    ["100% checklist", "100% checklist"],
    ["Walkthroughs", "walkthrough"],
    ["Hints & tricks", "hints and tricks"],
    ["Speedruns", "speedrun"],
  ];
  for (const [label, search] of resources) {
    const link = document.createElement("a");
    link.className = "btn btn-outline-primary btn-sm";
    link.href = `https://www.google.com/search?q=${encodeURIComponent(`${game.title} ${search}`)}`;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = window.i18n.t(label);
    links.append(link);
  }
}

function renderGameMap(game) {
  const section = document.getElementById("details-map-section");
  const frameContainer = document.getElementById("details-map-frame");
  const link = document.getElementById("details-map-link");
  if (!section || !frameContainer || !link) return;

  frameContainer.replaceChildren();
  section.hidden = !isReleasedGame(game);
  if (section.hidden) return;

  const mapUrl = safeWebUrl(game.map_url);
  const url = mapUrl || new URL(`https://www.google.com/search?q=${encodeURIComponent(`${game.title} interactive map`)}`);
  link.href = url.href;
  link.textContent = window.i18n.t(mapUrl ? "Open interactive map" : "Find an interactive map");

  if (!mapUrl) return;

  const frame = document.createElement("iframe");
  frame.className = "details-map-embed";
  frame.src = mapUrl.href;
  frame.title = `${game.title} interactive map`;
  frame.loading = "lazy";
  frame.setAttribute("sandbox", "allow-same-origin allow-scripts allow-forms allow-popups");
  frame.referrerPolicy = "strict-origin-when-cross-origin";
  frameContainer.append(frame);
}

function showGameDetails(game) {
  if (!game) return;
  // Keep the last action message while live updates re-render the same game.
  if (activeDetailsGameId !== game.id || !detailsDialog.open) {
    if (detailsActionsStatus) detailsActionsStatus.textContent = "";
  }
  activeDetailsGameId = game.id;
  const minimumRequirements = game.minimum_system_requirements?.trim()
    ? game.minimum_system_requirements
    : null;
  const recommendedRequirements = game.recommended_system_requirements?.trim()
    ? game.recommended_system_requirements
    : null;
  const requirementsWarning = document.getElementById("details-requirements-warning");
  requirementsWarning.hidden = Boolean(minimumRequirements || recommendedRequirements);
  requirementsWarning.textContent = requirementsWarning.hidden
    ? ""
    : window.i18n.t("No system requirements have been added for this game.");
  document.getElementById("details-title").textContent = game.title;
  const mainScreenshot = game.screenshot_url || game.screenshots?.[0] || "";
  setImage(
    document.getElementById("details-screenshot"),
    document.getElementById("details-screenshot-fallback"),
    mainScreenshot ? convToArtworkMed(mainScreenshot) : artworkOf(game),
    `${game.title} cover`,
  );
  setImage(
    document.getElementById("details-image"),
    document.getElementById("details-image-fallback"),
    coverOf(game),
    `${game.title} cover`,
  );
  document.getElementById("details-description").textContent =
    game.description || "No description yet.";
  renderGameResources(game);
  renderGameMap(game);
  renderReleaseCountdown(game);
  document.getElementById("details-grid").innerHTML = [
    ["Genre", game.genre],
    ["Category", game.category],
    ["Developer", game.developer_name],
    ["Publisher", game.publisher_name],
    ["Website", game.website_url],
    ["Release date", game.release_date || game.release_year || null],
    ["Platforms", game.platforms],
    ["Game modes", Array.isArray(game.gamemodes) ? game.gamemodes.map((mode) => mode.name).join(", ") : game.gamemodes],
    ["Edition", game.editions],
    ["ESRB", getGameESRBLabel(game.esrb)],
    ["User rating", game.user_rating],
    ["Critic rating", game.critic_rating],
    ["Hours played", game.hoursplayed],
  ].map(
      ([label, value]) => getGamesDetailsRes(label, value),
    ).join("");
  const actionsGrid = document.getElementById("details-grid-actions");
  if (actionsGrid) {
    actionsGrid.innerHTML = [
      ["Wishlisted", game.wishlisted],
    ].map(
        ([label, value]) => getGamesDetailsRes(label, value),
      ).join("");
  }
  renderDetailsActions(game);
  document.getElementById("details-grid-info").innerHTML = [
    ["Minimum system requirements", minimumRequirements],
    ["Recommended system requirements", recommendedRequirements]
  ].map(
      ([label, value]) => getGamesDetailsRes(label, value),
    ).join("");
  renderScreenshotGallery(game);
  const achievementList = document.getElementById("details-achievements-list");
  const achievementStatus = document.getElementById("details-achievements-status");
  achievementList.replaceChildren();
  achievementStatus.textContent = "Loading achievements...";
  window.setStatusLoading(achievementStatus, true);
  if (!detailsDialog.open) detailsDialog.showModal();
  renderTrailers(game);
  loadLibraryDetails(game.id);
}

// Achievements, reviews and comments belong to the library game behind the details.
function loadLibraryDetails(gameId) {
  loadGameAchievements(gameId);
  loadGameDiscussion(gameId);
}

// gameId is the id of the game shown in the dialog. On the releases page that is an
// IGDB id, and the achievements belong to the release's library copy instead.
async function loadGameAchievements(gameId) {
  const achievementList = document.getElementById("details-achievements-list");
  const achievementStatus = document.getElementById("details-achievements-status");
  const game = games.find((item) => item.id === gameId);
  const libraryId = gameActionsMode === "releases" ? (game ? libraryIdOf(game) : null) : gameId;
  if (libraryId === null) {
    window.setStatusLoading(achievementStatus, false);
    achievementList.replaceChildren();
    achievementStatus.textContent = window.i18n.t("Add this release to the library to track its achievements.");
    return;
  }
  try {
    const response = await fetch(`/games/${encodeURIComponent(libraryId)}/achievements?limit=100`);
    if (!response.ok) throw new Error("Achievements could not be loaded.");
    const achievements = await response.json();
    if (String(activeDetailsGameId) !== String(gameId)) return;
    window.setStatusLoading(achievementStatus, false);
    achievementList.innerHTML = achievements.map((achievement) => {
      const unlocked = Boolean(achievement.unlocked);
      // One span per part so i18n.js can translate the type and points separately.
      const metadata = [
        achievement.achievement_type,
        achievement.points == null ? "" : `${achievement.points} points`,
        unlocked && achievement.date_unlocked ? achievement.date_unlocked : "",
      ].filter(Boolean).map((part) => `<span>${escapeHtml(part)}</span>`).join(" / ");
      return `<li class="achievement-item${unlocked ? " is-unlocked" : ""}">
        <span class="achievement-state" role="img" aria-label="${unlocked ? "Unlocked" : "Locked"}"></span>
        <div class="achievement-copy">
          <img src="${escapeHtml(achievement.image_url)}" alt="${escapeHtml(achievement.title)}" class="img-fluid img-achievement-icon" />
          <div class="achievement-copy-i md:ms-1">
            <strong>${escapeHtml(achievement.title)}</strong>
            <span>${escapeHtml(achievement.description || "No description.")}</span>
          </div>
        </div>
        <span class="achievement-meta">${metadata}</span>
      </li>`;
    }).join("");
    achievementStatus.textContent = achievements.length
      ? window.i18n.t("{count} of {total} unlocked", {
        count: achievements.filter((achievement) => achievement.unlocked).length,
        total: achievements.length,
      })
      : window.i18n.t("No achievements for this game yet.");
  } catch (error) {
    if (String(activeDetailsGameId) !== String(gameId)) return;
    window.setStatusLoading(achievementStatus, false);
    achievementStatus.textContent = error.message;
  }
}

function isAdmin() {
  return currentProfile?.role === "admin";
}

// The library game behind a card: itself on the library page, its imported copy on
// the releases page (null when the release is not in the library yet).
function libraryIdOf(game) {
  if (gameActionsMode === "releases") return releaseLinks.get(game.id) ?? null;
  return gameActionsMode ? game.id : null;
}

function listStateOf(game) {
  const libraryId = libraryIdOf(game);
  return {
    wishlisted: libraryId !== null && myLists.wishlist.has(libraryId),
    favorite: libraryId !== null && myLists.favorites.has(libraryId),
  };
}

function activeGame() {
  return games.find((item) => item.id === activeDetailsGameId);
}

function renderDetailsActions(game) {
  if (!detailsActions) return;
  detailsActions.hidden = !gameActionsMode || !currentProfile;
  if (detailsActions.hidden) return;
  const lists = listStateOf(game);
  for (const button of detailsActions.querySelectorAll("[data-list-action]")) {
    const action = LIST_ACTIONS[button.dataset.listAction];
    const active = lists[action.stateKey];
    button.setAttribute("aria-pressed", String(active));
    button.querySelector("i").className = `bi ${action.icons[Number(active)]}`;
    // Icon-only button: the label lives in aria-label (screen readers) and title (tooltip).
    const label = window.i18n.t(active ? action.remove : action.add);
    button.setAttribute("aria-label", label);
    button.title = label;
  }
  const libraryId = libraryIdOf(game);
  const editLink = document.getElementById("details-edit");
  editLink.hidden = !isAdmin();
  // On the releases page the game may still need importing; the click handler does that.
  editLink.href = libraryId === null ? "/admin" : `/admin?edit-game=${encodeURIComponent(libraryId)}#records-panel`;
  document.getElementById("details-delete").hidden = !isAdmin() || libraryId === null;
}

async function readActionError(response, fallback) {
  try {
    // Validation errors (422) carry a list of problems instead of a message.
    const { detail } = await response.json();
    return typeof detail === "string" ? detail : fallback;
  } catch {
    return fallback;
  }
}

function renderActiveDetailsActions() {
  const game = activeGame();
  if (game && detailsDialog.open) renderDetailsActions(game);
}

async function loadMyLists() {
  if (!gameActionsMode) return;
  const response = await fetch("/users/me/game-lists", { cache: "no-store" });
  if (!response.ok) return;
  const lists = await response.json();
  myLists = { wishlist: new Set(lists.wishlist), favorites: new Set(lists.favorites) };
  renderGames();
  renderActiveDetailsActions();
}

// Releases page: find which of the shown IGDB games are already in the library.
async function syncReleaseLinks(ids = games.map((game) => game.id)) {
  if (gameActionsMode !== "releases" || !ids.length) return;
  const response = await fetch(`/games/igdb/links?ids=${ids.slice(0, 100).join(",")}`, { cache: "no-store" });
  if (!response.ok) return;
  const links = await response.json();
  const openGame = detailsDialog.open ? activeGame() : null;
  const openLinkBefore = openGame ? libraryIdOf(openGame) : null;
  for (const id of ids) releaseLinks.set(id, links[id] ?? null);
  renderGames();
  renderActiveDetailsActions();
  if (openGame && libraryIdOf(openGame) !== openLinkBefore) loadLibraryDetails(openGame.id);
}

// Returns the library id for a game, importing an IGDB release first when needed.
async function ensureLibraryGame(game) {
  const libraryId = libraryIdOf(game);
  if (libraryId !== null) return libraryId;
  detailsActionsStatus.textContent = window.i18n.t("Adding {title} to the library...", { title: game.title });
  const response = await fetch(`/games/igdb/${encodeURIComponent(game.id)}/import`, { method: "POST" });
  if (!response.ok) {
    throw new Error(await readActionError(response, "The game could not be added to the library."));
  }
  const status = await response.json();
  releaseLinks.set(game.id, status.game_id);
  if (activeDetailsGameId === game.id) loadLibraryDetails(game.id);
  return status.game_id;
}

async function toggleGameList(button) {
  const action = LIST_ACTIONS[button.dataset.listAction];
  const game = activeGame();
  if (!game) return;
  const active = button.getAttribute("aria-pressed") === "true";
  button.disabled = true;
  try {
    const libraryId = await ensureLibraryGame(game);
    const response = await fetch(`/games/${encodeURIComponent(libraryId)}/${action.path}`, {
      method: active ? "DELETE" : "PUT",
    });
    if (!response.ok) {
      throw new Error(await readActionError(response, "Your lists could not be updated."));
    }
    const state = await response.json();
    myLists.wishlist[state.wishlisted ? "add" : "delete"](state.game_id);
    myLists.favorites[state.favorite ? "add" : "delete"](state.game_id);
    renderGames();
    if (activeDetailsGameId === game.id) renderDetailsActions(game);
    detailsActionsStatus.textContent = window.i18n.t(state[action.stateKey] ? action.added : action.removed);
  } catch (error) {
    detailsActionsStatus.textContent = window.i18n.t(error.message);
  } finally {
    button.disabled = false;
  }
}

async function editActiveGame(event) {
  if (gameActionsMode !== "releases") return;
  event.preventDefault();
  const game = activeGame();
  if (!game) return;
  try {
    const libraryId = await ensureLibraryGame(game);
    window.location.href = `/admin?edit-game=${encodeURIComponent(libraryId)}#records-panel`;
  } catch (error) {
    detailsActionsStatus.textContent = window.i18n.t(error.message);
  }
}

async function deleteActiveGame(refresh) {
  const game = activeGame();
  const libraryId = game ? libraryIdOf(game) : null;
  if (libraryId === null) return;
  const releases = gameActionsMode === "releases";
  const question = releases ? "Remove {title} from the library?" : "Delete {title} and its achievements?";
  if (!window.confirm(window.i18n.t(question, { title: game.title }))) return;
  const button = document.getElementById("details-delete");
  button.disabled = true;
  try {
    const response = await fetch(`/games/${encodeURIComponent(libraryId)}`, { method: "DELETE" });
    if (!response.ok && response.status !== 404) {
      throw new Error(await readActionError(response, "The game could not be deleted."));
    }
    if (releases) {
      // The release itself is still on IGDB, so keep its details open.
      releaseLinks.set(game.id, null);
      myLists.wishlist.delete(libraryId);
      myLists.favorites.delete(libraryId);
      renderGames();
      renderDetailsActions(game);
      loadLibraryDetails(game.id);
      detailsActionsStatus.textContent = window.i18n.t("{title} was removed from the library.", { title: game.title });
      return;
    }
    detailsDialog.close();
    await refresh();
    appStatus.textContent = window.i18n.t("{title} was deleted.", { title: game.title });
  } catch (error) {
    detailsActionsStatus.textContent = window.i18n.t(error.message);
  } finally {
    button.disabled = false;
  }
}

function showApp(profile) {
  const { username } = profile;
  currentProfile = profile;
  mLoginPanel.classList.add("hidden");
  appPanel.style.display = "block";
  userAvatar.textContent = username.charAt(0).toUpperCase();
  usernameDisplay.textContent = username;
  userMenu.hidden = false;
  loginStatus.textContent = "";
  window.adminSidebar?.setAvailable(true, profile.role);
  window.inbox?.start();
}

function showLogin() {
  currentProfile = null;
  window.inbox?.stop();
  window.adminSidebar?.setAvailable(false);
  myLists = { wishlist: new Set(), favorites: new Set() };
  releaseLinks.clear();
  if (detailsDialog.open) detailsDialog.close();
  appPanel.style.display = "none";
  userMenu.hidden = true;
  usernameDisplay.textContent = "";
  userAvatar.textContent = "";
  mLoginPanel.classList.remove("hidden");
  loginPanel.style.display = "block";
  appStatus.textContent = "";
  searchInput.value = "";
  games = [];
  resetFilterSwitches();
  gamesContainer.replaceChildren();
  gamesEmpty.hidden = true;
  count.textContent = "";
  if(!loginStatus.classList.contains("hidden")) {
    loginStatus.classList.add("hidden");
  }
}

async function fetchProfile() {
  const response = await fetch("/users");
  return response.ok ? response.json() : null;
}

function initShelf({ load, reset = () => {}, refresh = null, gameActions = null }) {
  gameActionsMode = gameActions;

  async function openShelf(profile) {
    showApp(profile);
    window.setStatusLoading(appStatus, true);
    try {
      await load();
      await loadMyLists();
      window.setStatusLoading(appStatus, false);
    } catch (error) {
      window.setStatusLoading(appStatus, false);
      appStatus.textContent = error.message;
    }
    if (gameActionsMode) window.realtime?.start();
  }

  // Collapse bursts of live events (e.g. an admin saving several records) into one reload.
  let liveRefreshTimer = null;
  let pendingChanges = [];
  function scheduleLiveRefresh(change) {
    if (change) pendingChanges.push(change);
    clearTimeout(liveRefreshTimer);
    liveRefreshTimer = setTimeout(async () => {
      const changes = pendingChanges;
      pendingChanges = [];
      try {
        await refresh();
      } catch (error) {
        appStatus.textContent = error.message;
        return;
      }
      if (!detailsDialog.open) return;
      const removed = changes.some(
        (item) => item.action === "cleared" || (item.action === "deleted" && item.game_id === activeDetailsGameId),
      );
      if (removed) {
        detailsDialog.close();
        appStatus.textContent = window.i18n.t("This game was removed from the library.");
      } else if (changes.some((item) => item.game_id === activeDetailsGameId)) {
        const game = games.find((item) => item.id === activeDetailsGameId);
        if (game) showGameDetails(game);
      }
    }, 300);
  }

  if (gameActionsMode === "releases" && window.realtime) {
    // Release data comes from IGDB; only which releases are in the library can change.
    window.realtime.on("gameChanged", () => syncReleaseLinks());
    window.realtime.on("achievementChanged", (change) => {
      const game = detailsDialog.open ? activeGame() : null;
      if (game && libraryIdOf(game) === change.game_id) loadGameAchievements(game.id);
    });
    window.realtime.on("listsChanged", () => loadMyLists());
    window.realtime.onReconnected(() => {
      syncReleaseLinks();
      loadMyLists();
    });
  }

  if (gameActionsMode === "library" && refresh && window.realtime) {
    window.realtime.on("gameChanged", scheduleLiveRefresh);
    window.realtime.on("achievementChanged", (change) => {
      if (detailsDialog.open && change.game_id === activeDetailsGameId) loadGameAchievements(change.game_id);
    });
    window.realtime.on("listsChanged", () => loadMyLists());
    window.realtime.onReconnected(() => {
      scheduleLiveRefresh();
      loadMyLists();
    });
  }

  detailsActions?.addEventListener("click", (event) => {
    const listButton = event.target.closest("[data-list-action]");
    if (listButton) toggleGameList(listButton);
    if (event.target.closest("#details-edit")) editActiveGame(event);
    if (event.target.closest("#details-delete")) deleteActiveGame(refresh);
  });

  loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const submitButton = loginForm.querySelector('[type="submit"]');
    submitButton.disabled = true;

    if(loginStatus.classList.contains("hidden")) {
      loginStatus.classList.remove("hidden");
    }

    loginStatus.textContent = "Signing in...";
    window.setStatusLoading(loginStatus, true);

    try {
      const response = await fetch("/auth/token", {
        method: "POST",
        body: new URLSearchParams(new FormData(loginForm)),
      });
      if (!response.ok) {
        if (response.status === 429) {
          const body = await response.json();
          window.startLoginLockout(
            loginStatus,
            submitButton,
            Number(response.headers.get("Retry-After")) || 60,
            body.detail || "Login is temporarily locked.",
          );
        } else {
          loginStatus.textContent = "Incorrect username or password.";
        }
        return;
      }
      const result = await response.json();
      if (result.two_factor_required) {
        loginStatus.textContent = "Waiting for your sign-in code...";
        if (!(await window.twoFactorLogin.complete(result))) {
          loginStatus.textContent = "Sign-in cancelled.";
          return;
        }
      }
      const profile = await fetchProfile();
      if (!profile) {
        loginStatus.textContent = "Signed in, but your profile could not be loaded.";
        return;
      }
      loginForm.reset();
      await openShelf(profile);
    } catch {
      loginStatus.textContent = "The server could not be reached.";
    } finally {
      window.setStatusLoading(loginStatus, false);
      if (!window.isLoginLocked(submitButton)) submitButton.disabled = false;
    }
  });

  window.initRegistration({
    loginForm,
    registerForm: document.getElementById("register-form"),
    switchButton: document.getElementById("auth-switch"),
    onRegistered: (username, password) => {
      // Sign the new account in straight away.
      loginForm.elements.namedItem("username").value = username;
      loginForm.elements.namedItem("password").value = password;
      loginForm.requestSubmit();
    },
  });

  searchInput.addEventListener("input", renderGames);
  hideNsfwInput?.addEventListener("change", renderGames);

  function syncFilterCheckboxes(filter) {
    filter.menu.querySelectorAll("input").forEach((input) => {
      input.checked = input.value === "" ? filter.selected.size === 0 : filter.selected.has(input.value);
    });
    updateFilterLabel(filter);
  }

  for (const filter of gameFilters) {
    filter.menu.addEventListener("change", (event) => {
      const { value, checked } = event.target;
      if (value === "" || (!checked && filter.selected.size === 1)) {
        filter.selected.clear();
      } else if (checked) {
        filter.selected.add(value);
      } else {
        filter.selected.delete(value);
      }
      syncFilterCheckboxes(filter);
      renderGames();
    });
    // Only one dropdown open at a time.
    filter.element.addEventListener("toggle", () => {
      if (!filter.element.open) return;
      for (const other of gameFilters) if (other !== filter) other.element.open = false;
    });
    filter.element.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && filter.element.open) {
        filter.element.open = false;
        filter.element.querySelector("summary").focus();
      }
    });
  }

  clearFiltersButton?.addEventListener("click", () => {
    for (const filter of gameFilters) {
      filter.selected.clear();
      filter.element.open = false;
      syncFilterCheckboxes(filter);
    }
    renderGames();
  });

  // Close the dropdowns when clicking outside them.
  document.addEventListener("click", (event) => {
    for (const filter of gameFilters) {
      if (filter.element.open && !filter.element.contains(event.target)) filter.element.open = false;
    }
  });
  // Option labels (e.g. age ratings) and the "All ..." texts are translated.
  document.addEventListener("languagechange", () => {
    if (games.length) gameFilters.forEach(renderFilterSwitch);
    else resetFilterSwitches();
  });

  gamesContainer.addEventListener("click", (event) => {
    const button = event.target.closest("[data-game-id]");
    if (button) {
      showGameDetails(games.find((game) => String(game.id) === button.dataset.gameId));
    }
  });

  // <img> error events don't bubble, so listen in the capture phase.
  gamesContainer.addEventListener(
    "error",
    (event) => {
      if (event.target.matches?.(".game-cover-image")) {
        if (event.target.dataset.fallbackApplied !== "true") {
          event.target.dataset.fallbackApplied = "true";
          event.target.src = DEFAULT_GAME_COVER;
        } else {
          event.target.hidden = true;
          event.target.nextElementSibling.hidden = false;
        }
      }
    },
    true,
  );

  document.getElementById("close-details").addEventListener("click", () => {
    detailsDialog.close();
  });
  detailsDialog.addEventListener("close", () => {
    stopReleaseCountdown();
    if (screenshotGalleryOpen) screenshotGallery?.closeGallery();
    screenshotGalleryOpen = false;
    if (lightboxDialog.open) lightboxDialog.close();
    document.getElementById("details-trailer").replaceChildren();
  });
  // Escape now targets the lightbox dialog: let lightGallery animate out, then close it.
  lightboxDialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    screenshotGallery?.closeGallery();
  });

  logoutButton.addEventListener("click", async () => {
    logoutButton.disabled = true;
    try {
      const response = await fetch("/auth/logout", { method: "POST" });
      // 401 means the session had already expired, which is still a logout.
      if (!response.ok && response.status !== 401) {
        appStatus.textContent = "You could not be logged out.";
        return;
      }
      showLogin();
      window.realtime?.stop();
      reset();
    } catch {
      appStatus.textContent = "The server could not be reached.";
    } finally {
      logoutButton.disabled = false;
    }
  });

  document.getElementById("mgames").onmousemove = e => {
    for(const games of document.getElementsByClassName("game")) {
      const rect = games.getBoundingClientRect(),
            x = e.clientX - rect.left,
            y = e.clientY - rect.top;

      games.style.setProperty("--mouse-x", `${x}px`);
      games.style.setProperty("--mouse-y", `${y}px`);
    };
  }

  fetchProfile()
    .then((profile) => {
      if (profile) return openShelf(profile);
    })
    .catch(() => {
      if(loginStatus.classList.contains("hidden")) {
        loginStatus.classList.remove("hidden");
      }

      loginStatus.textContent = "The server could not be reached.";
    })
    .finally(() => {
      // Reveals the login form, pagination and footer (hidden while pending, see games.scss).
      document.body.dataset.shelfState = "ready";
    });
}
