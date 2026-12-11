const express = require("express");
const session = require("express-session");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const multer = require("multer");
const bcrypt = require("bcryptjs");
const fs = require("fs");
const path = require("path");

// Load .env (server-side only) without an external dependency.
try {
  const envPath = path.join(__dirname, ".env");
  if (fs.existsSync(envPath)) {
    fs.readFileSync(envPath, "utf8").split(/\r?\n/).forEach(line => {
      const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
      if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
    });
  }
} catch {}

const app = express();
// Behind a TLS-terminating proxy (Render/Railway/Fly/Nginx/Caddy) trust the
// proxy so secure cookies and rate-limit client IPs work correctly.
app.set("trust proxy", process.env.NODE_ENV === "production" ? 1 : false);
const PORT = Number(process.env.PORT || 3000);
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;
const SESSION_SECRET = process.env.SESSION_SECRET;
const DATA_DIR = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(__dirname, "data");
const ISSUE_DIR = path.join(DATA_DIR, "issues");
const DB_FILE = path.join(DATA_DIR, "issues.json");

if (!ADMIN_PASSWORD || !SESSION_SECRET) {
  console.error("Set ADMIN_PASSWORD and SESSION_SECRET in your environment (see .env.example).");
  process.exit(1);
}
fs.mkdirSync(ISSUE_DIR, { recursive: true });
if (!fs.existsSync(DB_FILE)) fs.writeFileSync(DB_FILE, "[]");

function readIssues() {
  try { return JSON.parse(fs.readFileSync(DB_FILE, "utf8")); }
  catch { return []; }
}
function writeIssues(items) {
  fs.writeFileSync(DB_FILE, JSON.stringify(items, null, 2));
}
function isAdmin(req, res, next) {
  if (req.session && req.session.isAdmin) return next();
  return res.status(401).json({ error: "Please sign in as the publisher first." });
}

app.disable("x-powered-by");
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
      fontSrc: ["'self'", "https://fonts.gstatic.com", "data:"],
      scriptSrc: ["'self'"],
      imgSrc: ["'self'", "data:"],
      frameSrc: ["'self'"],
      objectSrc: ["'self'"],
      baseUri: ["'self'"],
      formAction: ["'self'"]
    }
  },
  crossOriginEmbedderPolicy: false
}));
app.use(express.json({ limit: "30kb" }));
app.use(session({
  name: "nerdy.publisher",
  secret: SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
    maxAge: 1000 * 60 * 60 * 8
  }
}));

const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 8, standardHeaders: true, legacyHeaders: false });
const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, ISSUE_DIR),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      cb(null, `${Date.now()}-${require("crypto").randomBytes(6).toString("hex")}${ext}`);
    }
  }),
  limits: { fileSize: 40 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (file.mimetype !== "application/pdf" || ext !== ".pdf") return cb(new Error("Please upload a PDF file."));
    cb(null, true);
  }
});

app.use(express.static(path.join(__dirname, "public")));
// Explicit root route: serve the homepage at "/".
app.get("/", (_req, res) => res.sendFile(path.join(__dirname, "public", "index.html")));
app.get("/api/issues", (_req, res) => {
  const issues = readIssues().sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  res.json(issues.map(({ id, title, description, coverColor, filename, createdAt }) =>
    ({ id, title, description, coverColor, filename, createdAt })));
});
app.get("/api/issues/:id/file", (req, res) => {
  const issue = readIssues().find(item => item.id === req.params.id);
  if (!issue) return res.status(404).send("Issue not found.");
  const file = path.join(ISSUE_DIR, path.basename(issue.filename));
  if (!fs.existsSync(file)) return res.status(404).send("PDF file not found.");
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `inline; filename="${encodeURIComponent(issue.title)}.pdf"`);
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.sendFile(file);
});
app.get("/api/session", (req, res) => res.json({ authenticated: !!(req.session && req.session.isAdmin) }));
app.post("/api/login", loginLimiter, async (req, res) => {
  const password = String(req.body.password || "");
  const valid = password.length <= 256 && await bcrypt.compare(password, await bcrypt.hash(ADMIN_PASSWORD, 10));
  if (!valid) return res.status(401).json({ error: "That password didn't match." });
  req.session.regenerate(err => {
    if (err) return res.status(500).json({ error: "Could not start a session." });
    req.session.isAdmin = true;
    res.json({ ok: true });
  });
});
app.post("/api/logout", isAdmin, (req, res) => {
  req.session.destroy(() => res.json({ ok: true }));
});
app.post("/api/issues", isAdmin, (req, res, next) => {
  upload.single("pdf")(req, res, err => {
    if (err) return res.status(400).json({ error: err.message || "Upload failed." });
    next();
  });
}, (req, res) => {
  if (!req.file) return res.status(400).json({ error: "Choose a PDF first." });
  const title = String(req.body.title || "").trim().slice(0, 100);
  const description = String(req.body.description || "").trim().slice(0, 240);
  if (!title) {
    fs.unlinkSync(req.file.path);
    return res.status(400).json({ error: "Please add an issue title." });
  }
  const issue = {
    id: require("crypto").randomUUID(),
    title,
    description,
    coverColor: ["#071f49", "#171717", "#f0ece4"][Math.floor(Math.random() * 3)],
    filename: req.file.filename,
    createdAt: new Date().toISOString()
  };
  const issues = readIssues();
  issues.push(issue);
  writeIssues(issues);
  res.status(201).json(issue);
});
app.delete("/api/issues/:id", isAdmin, (req, res) => {
  const issues = readIssues();
  const issue = issues.find(item => item.id === req.params.id);
  if (!issue) return res.status(404).json({ error: "Issue not found." });
  const file = path.join(ISSUE_DIR, path.basename(issue.filename));
  if (fs.existsSync(file)) fs.unlinkSync(file);
  writeIssues(issues.filter(item => item.id !== req.params.id));
  res.json({ ok: true });
});
app.get("*", (_req, res) => res.sendFile(path.join(__dirname, "public", "index.html")));
app.listen(PORT, "0.0.0.0", () => console.log(`Nerdy Study Library is running at http://0.0.0.0:${PORT}`));
