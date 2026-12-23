const accessView = document.getElementById("access-view");
const chatbotView = document.getElementById("chatbot-view");
const accountName = document.getElementById("account-name");
const logoutButton = document.getElementById("logout-button");
const chatForm = document.getElementById("chatbot-form");
const chatInput = document.getElementById("chatbot-input");
const sendButton = document.getElementById("chatbot-send");
const clearButton = document.getElementById("chatbot-clear");
const messages = document.getElementById("chatbot-messages");
const status = document.getElementById("chatbot-status");
const welcomeMessage = "Hi! Type help to see what I can do.";
let userAvatarUrl = null;

function createAvatar(role) {
  const avatar = document.createElement("span");
  avatar.className = "chatbot-avatar";
  avatar.setAttribute("role", "img");
  avatar.setAttribute(
    "aria-label",
    role === "user" ? `${accountName.textContent || "You"} avatar` : "Helper avatar",
  );
  const source = role === "user" ? userAvatarUrl : "/public/images/favicon.svg";
  if (!source) {
    avatar.classList.add("chatbot-avatar-fallback");
    avatar.textContent = role === "user"
      ? (accountName.textContent || "You").slice(0, 2).toUpperCase()
      : "H";
    return avatar;
  }

  const image = document.createElement("img");
  image.src = source;
  image.alt = "";
  image.addEventListener("error", () => {
    image.remove();
    avatar.classList.add("chatbot-avatar-fallback");
    avatar.textContent = role === "user"
      ? (accountName.textContent || "You").slice(0, 2).toUpperCase()
      : "H";
  }, { once: true });
  avatar.append(image);
  return avatar;
}

function addMessage(role, text) {
  const item = document.createElement("li");
  item.className = `chatbot-message chatbot-message-${role}`;
  const bubble = document.createElement("div");
  bubble.className = "chatbot-bubble";
  const speaker = document.createElement("span");
  speaker.className = "chatbot-speaker";
  speaker.textContent = role === "user" ? "You" : "Helper";
  const body = document.createElement("p");
  body.textContent = text;
  bubble.append(speaker, body);
  item.append(createAvatar(role), bubble);
  messages.append(item);
  const behavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ? "auto"
    : "smooth";
  item.scrollIntoView({ block: "nearest", behavior });
}

function addTypingIndicator() {
  const indicator = document.createElement("li");
  indicator.className = "chatbot-message chatbot-message-bot chatbot-typing";
  indicator.setAttribute("aria-hidden", "true");
  const bubble = document.createElement("span");
  bubble.className = "chatbot-bubble chatbot-typing-dots";
  for (let index = 0; index < 3; index += 1) {
    bubble.append(document.createElement("span"));
  }
  indicator.append(createAvatar("bot"), bubble);
  messages.append(indicator);
  const behavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ? "auto"
    : "smooth";
  indicator.scrollIntoView({ block: "nearest", behavior });
  return indicator;
}

function setSubmitting(isSubmitting) {
  sendButton.disabled = isSubmitting;
  clearButton.disabled = isSubmitting;
  sendButton.textContent = isSubmitting ? "Sending..." : "Send";
  messages.setAttribute("aria-busy", String(isSubmitting));
}

async function readError(response) {
  try {
    const body = await response.json();
    if (typeof body.detail === "string") return body.detail;
    if (Array.isArray(body.detail) && body.detail[0]?.msg) {
      return body.detail[0].msg.replace(/^Value error, /, "");
    }
  } catch {
    // Use the response status when the server did not return JSON.
  }
  return `The request failed (${response.status}).`;
}

async function submitCommand(message) {
  const command = message.trim();
  if (!command || sendButton.disabled) return;
  addMessage("user", command);
  chatInput.value = "";
  status.textContent = "Helper is typing...";
  setSubmitting(true);
  const typingIndicator = addTypingIndicator();
  try {
    const response = await fetch("/chatbot/command", {
      method: "POST",
      credentials: "same-origin",
      headers: { Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify({ message: command }),
    });
    if (!response.ok) throw new Error(await readError(response));
    const result = await response.json();
    if (!result || typeof result.reply !== "string") {
      throw new Error("The server returned an invalid response.");
    }
    status.textContent = "";
    addMessage("bot", result.reply);
  } catch (error) {
    status.textContent = error instanceof Error ? error.message : "The request failed.";
  } finally {
    typingIndicator.remove();
    setSubmitting(false);
    chatInput.focus();
  }
}

function clearMessages() {
  if (sendButton.disabled) return;
  messages.replaceChildren();
  status.textContent = "";
  addMessage("bot", welcomeMessage);
  chatInput.focus();
}

function showAccess(message) {
  chatbotView.hidden = true;
  accessView.hidden = false;
  document.getElementById("access-message").textContent = message;
  accountName.textContent = "";
  logoutButton.hidden = true;
  window.adminSidebar?.setAvailable(false);
}

clearButton.addEventListener("click", clearMessages);

chatForm.addEventListener("submit", (event) => {
  event.preventDefault();
  void submitCommand(chatInput.value);
});

document.getElementById("chatbot-shortcuts").addEventListener("click", (event) => {
  const button = event.target.closest("button[data-command]");
  if (!button) return;
  const command = button.dataset.command;
  if (command.endsWith(" ")) {
    chatInput.value = command;
    chatInput.focus();
  } else {
    void submitCommand(command);
  }
});

logoutButton.addEventListener("click", async () => {
  try {
    await fetch("/auth/logout", { method: "POST", credentials: "same-origin" });
  } finally {
    window.location.assign("/library");
  }
});

async function initChatbot() {
  try {
    const response = await fetch("/users", {
      credentials: "same-origin",
      headers: { Accept: "application/json" },
      cache: "no-store",
    });
    if (response.status === 401) {
      showAccess("Sign in to use the chatbot.");
      return;
    }
    if (!response.ok) throw new Error(await readError(response));
    const principal = await response.json();
    accountName.textContent = principal.username;
    logoutButton.hidden = false;
    try {
      const profileResponse = await fetch("/users/me/profile", {
        credentials: "same-origin",
        headers: { Accept: "application/json" },
        cache: "no-store",
      });
      if (profileResponse.status === 401) {
        showAccess("Sign in to use the chatbot.");
        return;
      }
      if (!profileResponse.ok) {
        throw new Error(await readError(profileResponse));
      }
      const profile = await profileResponse.json();
      if (
        !profile ||
        (profile.avatar_url !== null && typeof profile.avatar_url !== "string")
      ) {
        throw new Error("The profile returned an invalid avatar URL.");
      }
      userAvatarUrl = profile.avatar_url;
    } catch (error) {
      status.textContent = `Could not load your avatar: ${
        error instanceof Error ? error.message : "The request failed."
      }`;
    }
    accessView.hidden = true;
    chatbotView.hidden = false;
    window.adminSidebar?.setAvailable(true, principal.role);
  } catch (error) {
    showAccess(error instanceof Error ? error.message : "The server could not be reached.");
  }
}

initChatbot();
