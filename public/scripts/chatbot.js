const accessView = document.getElementById("access-view");
const chatbotView = document.getElementById("chatbot-view");
const accountName = document.getElementById("account-name");
const logoutButton = document.getElementById("logout-button");
const chatForm = document.getElementById("chatbot-form");
const chatInput = document.getElementById("chatbot-input");
const sendButton = document.getElementById("chatbot-send");
const messages = document.getElementById("chatbot-messages");
const status = document.getElementById("chatbot-status");

function addMessage(role, text) {
  const item = document.createElement("li");
  item.className = `chatbot-message chatbot-message-${role}`;
  const speaker = document.createElement("span");
  speaker.className = "chatbot-speaker";
  speaker.textContent = role === "user" ? "You" : "Helper";
  const body = document.createElement("p");
  body.textContent = text;
  item.append(speaker, body);
  messages.append(item);
  item.scrollIntoView({ block: "nearest", behavior: "smooth" });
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
  status.textContent = "";
  sendButton.disabled = true;
  sendButton.textContent = "Sending...";
  try {
    const response = await fetch("/chatbot/command", {
      method: "POST",
      credentials: "same-origin",
      headers: { Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify({ message: command }),
    });
    if (!response.ok) throw new Error(await readError(response));
    const result = await response.json();
    addMessage("bot", result.reply);
  } catch (error) {
    status.textContent = error instanceof Error ? error.message : "The request failed.";
  } finally {
    sendButton.disabled = false;
    sendButton.textContent = "Send";
    chatInput.focus();
  }
}

function showAccess(message) {
  chatbotView.hidden = true;
  accessView.hidden = false;
  document.getElementById("access-message").textContent = message;
  accountName.textContent = "";
  logoutButton.hidden = true;
  window.adminSidebar?.setAvailable(false);
}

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
    accessView.hidden = true;
    chatbotView.hidden = false;
    accountName.textContent = principal.username;
    logoutButton.hidden = false;
    window.adminSidebar?.setAvailable(true, principal.role);
  } catch (error) {
    showAccess(error instanceof Error ? error.message : "The server could not be reached.");
  }
}

initChatbot();
