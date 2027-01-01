// Fills "The stuff" from the showcase API (proxied at /api/* by Caddy),
// so every app that gets a showcase card shows up here automatically.
const AUTHORS = {
  Dustin: "Dustin",
  Tripp: "Tripp",
  "Co-authored": "Dustin & Tripp",
};
const ACCENTS = ["#ff4f9a", "#12b5a6", "#ffb000", "#7b5cff"];

function el(tag, props = {}, children = []) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

function card(project, i) {
  const offline = project.status === "offline";
  const url = /^https:\/\//.test(project.url) ? project.url : "#";
  const link = el("a", { className: offline ? "card offline" : "card", href: url }, [
    el("h3", { textContent: project.name }),
    el("p", { textContent: project.description }),
    el("div", { className: "meta" }, [
      el("span", { className: "badge", textContent: AUTHORS[project.author] || project.author }),
      el("span", { className: "go", textContent: offline ? "Offline" : "Play →" }),
    ]),
  ]);
  link.style.setProperty("--accent", ACCENTS[i % ACCENTS.length]);
  return link;
}

async function load() {
  const box = document.getElementById("apps");
  try {
    const res = await fetch("/api/projects");
    if (!res.ok) throw new Error(res.status);
    const { projects } = await res.json();
    const apps = projects
      .filter((p) => p.slug !== "showcase")
      .sort((a, b) => b.launch_date.localeCompare(a.launch_date));
    box.replaceChildren(...apps.map(card));
  } catch {
    box.replaceChildren(el("p", { className: "muted" }, [
      "Couldn't load the list right now. See everything at ",
      el("a", { href: "https://projects.2haks.xyz", textContent: "projects.2haks.xyz" }),
      ".",
    ]));
  }
}

load();

// --- Works in progress (email code -> one playtest) -------------------------

const WIP_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function wipSetStatus(message, isError = false) {
  const el = document.getElementById("wip-status");
  el.textContent = message || "";
  el.classList.toggle("error", Boolean(isError));
}

function wipStars(n) {
  const full = Math.max(0, Math.min(5, Math.round(Number(n) || 0)));
  return "★".repeat(full) + "☆".repeat(5 - full);
}

function wipShowComments(data) {
  const box = document.getElementById("wip-comments");
  const list = document.getElementById("wip-comment-list");
  const rating = document.getElementById("wip-rating");
  list.replaceChildren();
  const comments = Array.isArray(data.comments) ? data.comments : [];
  if (!data.count || !comments.length) {
    box.hidden = true;
    return;
  }
  const avg = typeof data.average_rating === "number" ? data.average_rating.toFixed(1) : "–";
  rating.textContent =
    `${wipStars(data.average_rating || 0)} ${avg}/5 from ${data.count} ` +
    `playtester${data.count === 1 ? "" : "s"}`;
  for (const item of comments) {
    const li = document.createElement("li");
    li.className = "wip-comment";
    const head = document.createElement("p");
    head.className = "wip-comment-head";
    const who = document.createElement("strong");
    who.textContent = item.name || "Playtester";
    const stars = document.createElement("span");
    stars.className = "wip-comment-stars";
    stars.textContent = wipStars(item.rating);
    stars.setAttribute("aria-label", `${item.rating} out of 5 stars`);
    head.append(who, " ", stars);
    const text = document.createElement("p");
    text.className = "wip-comment-text";
    text.textContent = item.comment;
    li.append(head, text);
    list.append(li);
  }
  box.hidden = false;
}

async function wipLoadComments() {
  try {
    const res = await fetch("/api/wip/comments");
    if (!res.ok) return;
    wipShowComments(await res.json());
  } catch {
    /* comments are optional */
  }
}

async function wipPost(path, body) {
  const res = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json", "Accept": "application/json" },
    body: JSON.stringify(body),
  });
  let data = {};
  try {
    data = await res.json();
  } catch {
    /* not JSON */
  }
  if (!res.ok) {
    const detail = data && typeof data.detail === "string" ? data.detail : "";
    const err = new Error(
      detail || (res.status === 422 ? "Please check what you typed." : "Something went wrong. Please try again.")
    );
    err.status = res.status;
    throw err;
  }
  return data;
}

function wipInit() {
  const section = document.getElementById("works-in-progress");
  if (!section) return;
  const emailForm = document.getElementById("wip-email-form");
  const codeForm = document.getElementById("wip-code-form");
  const emailInput = document.getElementById("wip-email");
  const codeInput = document.getElementById("wip-code");
  const sentTo = document.getElementById("wip-sent-to");
  const changeBtn = document.getElementById("wip-change-email");
  const sendBtn = emailForm.querySelector("button[type=submit]");
  const verifyBtn = codeForm.querySelector("button[type=submit]");
  let currentEmail = "";

  function backToEmail() {
    currentEmail = "";
    codeForm.hidden = true;
    emailForm.hidden = false;
    codeInput.value = "";
    wipSetStatus("");
    emailInput.focus();
  }

  emailForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const email = emailInput.value.trim();
    if (!WIP_EMAIL_RE.test(email)) {
      wipSetStatus("Type a real email address first.", true);
      emailInput.focus();
      return;
    }
    sendBtn.disabled = true;
    wipSetStatus("Sending your code…");
    try {
      await wipPost("/api/wip/request", { email });
      currentEmail = email;
      emailForm.hidden = true;
      codeForm.hidden = false;
      sentTo.textContent = `We sent a 6-digit code to ${email}. It expires in 15 minutes.`;
      wipSetStatus("");
      codeInput.focus();
    } catch (err) {
      wipSetStatus(err.message, true);
    } finally {
      sendBtn.disabled = false;
    }
  });

  codeForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!currentEmail) {
      backToEmail();
      return;
    }
    const code = codeInput.value.replace(/\D/g, "");
    if (code.length !== 6) {
      wipSetStatus("Type the 6-digit code from the email.", true);
      codeInput.focus();
      return;
    }
    verifyBtn.disabled = true;
    wipSetStatus("Checking the code…");
    try {
      const data = await wipPost("/api/wip/verify", { email: currentEmail, code });
      wipSetStatus("Code accepted! Opening the work in progress…");
      window.location.assign(`/wip/#t=${encodeURIComponent(data.ticket)}`);
    } catch (err) {
      verifyBtn.disabled = false;
      wipSetStatus(err.message, true);
    }
  });

  changeBtn.addEventListener("click", backToEmail);
  wipLoadComments();
}

wipInit();
