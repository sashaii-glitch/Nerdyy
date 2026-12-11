const $ = (selector) => document.querySelector(selector);
const menuToggle = $("#menuToggle"), sidebar = $("#sidebar"), scrim = $("#scrim");
const navLinks = [...document.querySelectorAll(".nav-link")];
let issues = [];

function openMenu(open) {
  sidebar.classList.toggle("open", open);
  scrim.classList.toggle("open", open);
  sidebar.setAttribute("aria-hidden", String(!open));
  menuToggle.setAttribute("aria-expanded", String(open));
}
function showPage(page) {
  document.querySelectorAll(".page-view").forEach(el => el.classList.toggle("active", el.id === `page-${page}`));
  navLinks.forEach(link => link.classList.toggle("active", link.dataset.page === page));
  openMenu(false);
  if (page === "weekly" || page === "issues") loadIssues();
}
menuToggle.addEventListener("click", () => openMenu(!sidebar.classList.contains("open")));
$("#closePanel").addEventListener("click", () => openMenu(false));
scrim.addEventListener("click", () => openMenu(false));
navLinks.forEach(link => link.addEventListener("click", () => showPage(link.dataset.page)));
document.addEventListener("keydown", e => { if (e.key === "Escape") openMenu(false); });
$("#readNow").addEventListener("click", async () => { await loadIssues(); openIssue(issues[0]); showPage("weekly"); });

function coverMarkup(issue) {
  return `<div class="issue-cover" data-id="${escapeHtml(issue.id)}" style="background:${safeColor(issue.coverColor)}"><span class="cover-top">THE LITTLE LIBRARY</span><span class="cover-title">${escapeHtml(issue.title)}</span><span class="cover-bottom">A WEEKLY EDITION · ${new Date(issue.createdAt).getFullYear()}</span></div>`;
}
function safeColor(value) { return ["#071f49", "#171717", "#f0ece4"].includes(value) ? value : "#071f49"; }
function escapeHtml(value="") { return String(value).replace(/[&<>"']/g, ch => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch])); }

let pdfjsLib = null;
async function loadPdfJs() {
  if (pdfjsLib !== null) return pdfjsLib;
  try {
    const mod = await import("/vendor/pdfjs/pdf.mjs");
    mod.GlobalWorkerOptions.workerSrc = "/vendor/pdfjs/pdf.worker.mjs";
    pdfjsLib = mod;
  } catch { pdfjsLib = false; }
  return pdfjsLib;
}
async function renderRealCover(coverEl, issue) {
  const lib = await loadPdfJs();
  if (!lib) return;
  try {
    const response = await fetch(`/api/issues/${encodeURIComponent(issue.id)}/file`);
    if (!response.ok) return;
    const pdf = await lib.getDocument({ data: await response.arrayBuffer() }).promise;
    const page = await pdf.getPage(1);
    const base = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: 360 / base.width });
    const canvas = document.createElement("canvas");
    canvas.width = Math.floor(viewport.width);
    canvas.height = Math.floor(viewport.height);
    await page.render({ canvasContext: canvas.getContext("2d"), viewport }).promise;
    coverEl.style.backgroundImage = `url(${canvas.toDataURL("image/jpeg", 0.85)})`;
    coverEl.style.backgroundColor = "#fff";
    coverEl.classList.add("has-real-cover");
    coverEl.innerHTML = "";
    pdf.destroy();
  } catch { /* keep the elegant placeholder cover */ }
}
function attachRealCovers() {
  const covers = [...document.querySelectorAll(".issue-cover[data-id]")];
  covers.forEach(cover => {
    const issue = issues.find(item => item.id === cover.dataset.id);
    if (!issue) return;
    if (cover.closest("#weeklyContent")) {
      renderRealCover(cover, issue);
    } else {
      const io = new IntersectionObserver(entries => {
        entries.forEach(entry => { if (entry.isIntersecting) { renderRealCover(cover, issue); io.disconnect(); } });
      }, { rootMargin: "140px" });
      io.observe(cover);
    }
  });
}
function openIssue(issue) {
  if (!issue) { $("#weeklyContent").innerHTML = `<div class="empty-state"><strong>Your reading nook is waiting.</strong>The newest issue will appear here as soon as it is published.</div>`; return; }
  $("#readerTitle").textContent = issue.title;
  $("#pdfFrame").src = `/api/issues/${encodeURIComponent(issue.id)}/file`;
  $("#readerDialog").showModal();
}
$("#closeReader").addEventListener("click", () => { $("#readerDialog").close(); $("#pdfFrame").src = "about:blank"; });
$("#readerDialog").addEventListener("click", e => { if (e.target === $("#readerDialog")) $("#readerDialog").close(); });

async function loadIssues() {
  try {
    const response = await fetch("/api/issues");
    if (!response.ok) throw new Error("Could not load issues.");
    issues = await response.json();
    renderIssues();
  } catch {
    $("#weeklyContent").innerHTML = `<div class="empty-state"><strong>Couldn't reach the library.</strong>Please refresh the page in a moment.</div>`;
    $("#issuesGrid").innerHTML = "";
  }
}
function renderIssues() {
  const latest = issues[0];
  if (!latest) $("#weeklyContent").innerHTML = `<div class="empty-state"><strong>Your reading nook is waiting.</strong>The newest issue will appear here as soon as it is published.</div>`;
  else $("#weeklyContent").innerHTML = `<article class="issue-feature">${coverMarkup(latest)}<div class="issue-info"><span class="section-kicker">LATEST EDITION</span><h3>${escapeHtml(latest.title)}</h3><p>${escapeHtml(latest.description || "A new edition, ready for curious minds.")}</p><p>${new Date(latest.createdAt).toLocaleDateString(undefined,{year:"numeric",month:"long",day:"numeric"})}</p><button class="primary-button" id="openLatest">open issue <span>↗</span></button></div></article>`;
  const openLatest = $("#openLatest");
  if (openLatest) openLatest.addEventListener("click", () => openIssue(latest));
  $("#issuesGrid").innerHTML = issues.length ? issues.map(issue => `<article class="issue-card" data-id="${escapeHtml(issue.id)}">${coverMarkup(issue)}<h3>${escapeHtml(issue.title)}</h3><p>${new Date(issue.createdAt).toLocaleDateString()}</p><button type="button">read this issue ↗</button></article>`).join("") : `<div class="empty-state"><strong>No issues just yet.</strong>Your published PDFs will become a little library here.</div>`;
  $("#issuesGrid").querySelectorAll(".issue-card").forEach(card => card.querySelector("button").addEventListener("click", () => openIssue(issues.find(issue => issue.id === card.dataset.id))));
  attachRealCovers();
}

$("#adminToggle").addEventListener("click", () => {
  const panel = $("#adminPanel");
  panel.hidden = !panel.hidden;
});
async function checkSession() {
  try {
    const response = await fetch("/api/session");
    const data = await response.json();
    $("#loginForm").hidden = data.authenticated;
    $("#uploadForm").hidden = !data.authenticated;
  } catch {}
}
function adminMessage(message, isError=false) {
  $("#adminMessage").textContent = message;
  $("#adminMessage").style.color = isError ? "#9b2525" : "var(--navy)";
}
$("#loginForm").addEventListener("submit", async e => {
  e.preventDefault();
  const password = $("#adminPassword").value;
  try {
    const response = await fetch("/api/login", {method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({password})});
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Sign-in failed.");
    $("#adminPassword").value = "";
    await checkSession();
    adminMessage("Signed in. You can publish a new issue.");
  } catch (error) { adminMessage(error.message, true); }
});
$("#uploadForm").addEventListener("submit", async e => {
  e.preventDefault();
  const button = $("#uploadForm button[type=submit]");
  button.disabled = true; button.textContent = "publishing…";
  try {
    const response = await fetch("/api/issues", {method:"POST",body:new FormData($("#uploadForm"))});
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Upload failed.");
    $("#uploadForm").reset();
    adminMessage("Published. Your new issue is now at the top of the library.");
    await loadIssues();
  } catch (error) { adminMessage(error.message, true); }
  finally { button.disabled = false; button.innerHTML = 'publish issue <span>↗</span>'; }
});
$("#logoutButton").addEventListener("click", async () => {
  await fetch("/api/logout", {method:"POST"});
  await checkSession();
  adminMessage("You have signed out.");
});
checkSession();
loadIssues();
