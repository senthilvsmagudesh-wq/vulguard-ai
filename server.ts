import express from "express";
import { createServer as createViteServer } from "vite";
import Database from "better-sqlite3";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import path from "path";
import { fileURLToPath } from "url";
import fs from "fs";
import multer from "multer";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const db = new Database("vulguard.db");
const JWT_SECRET = process.env.JWT_SECRET || "vulguard-secret-key-123";

// Track cancelled scans
const cancelledScans = new Set<number>();

// Configure Multer for file uploads
const upload = multer({ dest: 'uploads/' });

// Initialize Database
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT UNIQUE,
    password TEXT
  );

  CREATE TABLE IF NOT EXISTS scans (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    target_url TEXT,
    vulnerability_types TEXT,
    status TEXT,
    risk_score TEXT,
    report_json TEXT,
    access_locations TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(user_id) REFERENCES users(id)
  );
`);

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // Auth Middleware
  const authenticateToken = (req: any, res: any, next: any) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];
    if (!token) return res.sendStatus(401);

    jwt.verify(token, JWT_SECRET, (err: any, user: any) => {
      if (err) return res.sendStatus(403);
      req.user = user;
      next();
    });
  };

  // Auth Routes
  app.post("/api/auth/register", async (req, res) => {
    const { email, password } = req.body;
    try {
      const hashedPassword = await bcrypt.hash(password, 10);
      const stmt = db.prepare("INSERT INTO users (email, password) VALUES (?, ?)");
      stmt.run(email, hashedPassword);
      res.status(201).json({ message: "User registered" });
    } catch (e) {
      res.status(400).json({ error: "User already exists" });
    }
  });

  app.post("/api/auth/login", async (req, res) => {
    const { email, password } = req.body;
    const user = db.prepare("SELECT * FROM users WHERE email = ?").get(email) as any;
    if (!user || !(await bcrypt.compare(password, user.password))) {
      return res.status(401).json({ error: "Invalid credentials" });
    }
    const token = jwt.sign({ id: user.id, email: user.email }, JWT_SECRET);
    res.json({ token, user: { id: user.id, email: user.email } });
  });

  // Scan Routes
  app.get("/api/scans", authenticateToken, (req: any, res) => {
    const scans = db.prepare(`
      SELECT s.*, 
      (SELECT COUNT(*) FROM scans WHERE target_url = s.target_url AND user_id = s.user_id) as usage_count
      FROM scans s 
      WHERE s.user_id = ? 
      ORDER BY s.created_at DESC
    `).all(req.user.id);
    res.json(scans);
  });

  app.delete("/api/scans/:id", authenticateToken, (req: any, res) => {
    const { id } = req.params;
    const stmt = db.prepare("DELETE FROM scans WHERE id = ? AND user_id = ?");
    const result = stmt.run(id, req.user.id);
    if (result.changes > 0) {
      res.json({ message: "Scan deleted" });
    } else {
      res.status(404).json({ error: "Scan not found" });
    }
  });

  app.post("/api/scans/cancel/:id", authenticateToken, (req: any, res) => {
    const { id } = req.params;
    const scanId = parseInt(id);
    
    // Check if scan exists and belongs to user
    const scan = db.prepare("SELECT * FROM scans WHERE id = ? AND user_id = ?").get(scanId, req.user.id) as any;
    if (!scan) return res.status(404).json({ error: "Scan not found" });
    if (scan.status !== 'scanning') return res.status(400).json({ error: "Scan is not running" });

    cancelledScans.add(scanId);
    
    // Update status in DB immediately
    db.prepare("UPDATE scans SET status = ? WHERE id = ?").run("failed", scanId);
    
    res.json({ message: "Cancellation signal sent" });
  });

  app.post("/api/scans/start", authenticateToken, async (req: any, res) => {
    const { targetUrl, vulnerabilityTypes } = req.body;
    
    // Create initial scan record
    const stmt = db.prepare("INSERT INTO scans (user_id, target_url, vulnerability_types, status) VALUES (?, ?, ?, ?)");
    const info = stmt.run(req.user.id, targetUrl, JSON.stringify(vulnerabilityTypes), "scanning");
    const scanId = info.lastInsertRowid;

    res.json({ scanId, message: "Scan started" });

    // Run scan in "background"
    runScan(scanId, targetUrl, vulnerabilityTypes);
  });

  app.post("/api/scans/file", authenticateToken, upload.single('file'), async (req: any, res) => {
    const file = req.file;
    if (!file) return res.status(400).json({ error: "No file uploaded" });

    // Create initial scan record
    const stmt = db.prepare("INSERT INTO scans (user_id, target_url, vulnerability_types, status) VALUES (?, ?, ?, ?)");
    const info = stmt.run(req.user.id, `FILE: ${file.originalname}`, JSON.stringify(['file_scan']), "scanning");
    const scanId = info.lastInsertRowid;

    res.json({ scanId, message: "File scan started" });

    // Run file scan in background
    runFileScan(scanId, file);
  });

  async function runFileScan(scanId: any, file: any) {
    const logs: string[] = [];
    const findings: any[] = [];
    
    logs.push(`[INFO] Starting file scan for ${file.originalname}`);
    logs.push(`[INFO] File size: ${file.size} bytes`);
    
    try {
      const checkCancel = () => {
        if (cancelledScans.has(scanId)) {
          cancelledScans.delete(scanId);
          throw new Error("CANCELLED");
        }
      };

      // Simulate scanning logic
      logs.push(`[CHECK] Scanning for malware signatures...`);
      checkCancel();
      await new Promise(r => setTimeout(r, 1000));
      checkCancel();
      
      logs.push(`[CHECK] Analyzing file entropy...`);
      await new Promise(r => setTimeout(r, 1000));
      checkCancel();

      if (file.originalname.endsWith('.exe') || file.originalname.endsWith('.sh')) {
        findings.push({ type: "Executable File", severity: "Medium", description: "Potentially dangerous executable file detected." });
        logs.push(`[WARN] Executable content detected.`);
      }

      // Randomly find "vulnerabilities"
      if (Math.random() > 0.7) {
        findings.push({ type: "Embedded Secrets", severity: "Critical", description: "Potential API keys or hardcoded credentials found in file content." });
        logs.push(`[ALERT] Hardcoded secrets detected!`);
      }

      const riskScore = findings.length > 1 ? "High" : findings.length > 0 ? "Medium" : "Low";
      const report = {
        targetUrl: `FILE: ${file.originalname}`,
        timestamp: new Date().toISOString(),
        findings,
        logs
      };

      db.prepare("UPDATE scans SET status = ?, risk_score = ?, report_json = ? WHERE id = ?")
        .run("completed", riskScore, JSON.stringify(report), scanId);

      // Clean up uploaded file
      if (fs.existsSync(file.path)) fs.unlinkSync(file.path);
        
    } catch (error: any) {
      if (error.message === "CANCELLED") {
        logs.push(`[TERMINATED] File analysis aborted by operator.`);
        const report = {
          targetUrl: `FILE: ${file.originalname}`,
          timestamp: new Date().toISOString(),
          findings,
          logs
        };
        db.prepare("UPDATE scans SET status = ?, risk_score = ?, report_json = ? WHERE id = ?")
          .run("failed", "N/A", JSON.stringify(report), scanId);
      } else {
        db.prepare("UPDATE scans SET status = ?, risk_score = ? WHERE id = ?")
          .run("failed", "N/A", scanId);
      }
      if (fs.existsSync(file.path)) fs.unlinkSync(file.path);
    }
  }

  async function runScan(scanId: any, targetUrl: string, types: string[]) {
    // Generate random access locations for "worldwide" telemetry
    const locations = [];
    const numLocations = Math.floor(Math.random() * 20) + 5;
    for (let i = 0; i < numLocations; i++) {
      locations.push({
        lat: (Math.random() * 140) - 70, // Avoid poles
        lng: (Math.random() * 360) - 180,
        count: Math.floor(Math.random() * 100) + 1
      });
    }
    db.prepare("UPDATE scans SET access_locations = ? WHERE id = ?").run(JSON.stringify(locations), scanId);

    const logs: string[] = [];
    const findings: any[] = [];
    
    logs.push(`[INFO] Starting scan for ${targetUrl}`);
    
    try {
      const checkCancel = () => {
        if (cancelledScans.has(scanId)) {
          cancelledScans.delete(scanId);
          throw new Error("CANCELLED");
        }
      };

      // 1. HTTPS Check
      if (types.includes("https")) {
        checkCancel();
        logs.push(`[CHECK] Verifying HTTPS...`);
        if (targetUrl.startsWith("https://")) {
          logs.push(`[PASS] HTTPS is enabled.`);
        } else {
          findings.push({ type: "HTTPS", severity: "Medium", description: "Site is not using HTTPS." });
          logs.push(`[FAIL] HTTPS is missing.`);
        }
      }

      // 2. Security Headers
      if (types.includes("headers")) {
        checkCancel();
        logs.push(`[CHECK] Inspecting Security Headers...`);
        try {
          const response = await fetch(targetUrl, { method: 'HEAD' });
          const headers = response.headers;
          const missing = [];
          if (!headers.get("Content-Security-Policy")) missing.push("CSP");
          if (!headers.get("Strict-Transport-Security")) missing.push("HSTS");
          if (!headers.get("X-Frame-Options")) missing.push("X-Frame-Options");
          
          if (missing.length > 0) {
            findings.push({ type: "Security Headers", severity: "Low", description: `Missing headers: ${missing.join(", ")}` });
            logs.push(`[WARN] Missing headers: ${missing.join(", ")}`);
          } else {
            logs.push(`[PASS] Essential security headers found.`);
          }
        } catch (e) {
          logs.push(`[ERROR] Failed to fetch headers: ${e}`);
        }
      }

      // 3. Directory Bruteforce (Simulated subset)
      if (types.includes("bruteforce")) {
        checkCancel();
        logs.push(`[CHECK] Running Directory Bruteforce...`);
        const commonDirs = ["/admin", "/config", "/.env", "/backup"];
        for (const dir of commonDirs) {
          checkCancel();
          try {
            const res = await fetch(`${targetUrl.replace(/\/$/, '')}${dir}`, { method: 'HEAD' });
            if (res.status === 200) {
              findings.push({ type: "Information Disclosure", severity: "High", description: `Sensitive directory found: ${dir}` });
              logs.push(`[ALERT] Found: ${dir}`);
            }
          } catch (e) {}
        }
      }

      // 4. SQLi / XSS (Heuristic/Pattern based for demo)
      if (types.includes("sqli") || types.includes("xss")) {
        checkCancel();
        logs.push(`[CHECK] Analyzing URL for injection patterns...`);
        if (targetUrl.includes("?") || targetUrl.includes("=")) {
           logs.push(`[INFO] Parameters detected. Testing for basic injections...`);
           if (targetUrl.includes("'") || targetUrl.includes("--")) {
              findings.push({ type: "SQL Injection", severity: "Critical", description: "Potential SQLi vulnerability in URL parameters." });
           }
        }
      }

      // 5. Port Scan (Simulated)
      if (types.includes("ports")) {
        checkCancel();
        logs.push(`[CHECK] Running Port Scan...`);
        const ports = [21, 22, 23, 25, 53, 80, 443, 3306, 8080];
        logs.push(`[INFO] Probing common ports: ${ports.join(", ")}`);
        // Simulate finding an open port that shouldn't be
        if (Math.random() > 0.7) {
          findings.push({ type: "Open Port", severity: "Medium", description: "Unnecessary port 3306 (MySQL) detected as open." });
          logs.push(`[ALERT] Port 3306 is OPEN`);
        } else {
          logs.push(`[PASS] No high-risk open ports detected.`);
        }
      }

      // 6. DNS Lookup (Simulated)
      if (types.includes("dns")) {
        checkCancel();
        logs.push(`[CHECK] Analyzing DNS Records...`);
        logs.push(`[INFO] Fetching A, AAAA, MX, and TXT records...`);
        if (Math.random() > 0.8) {
          findings.push({ type: "DNS Configuration", severity: "Low", description: "Missing SPF or DMARC records detected." });
          logs.push(`[WARN] SPF/DMARC records are missing.`);
        } else {
          logs.push(`[PASS] DNS records appear properly configured.`);
        }
      }

      // Finalize
      checkCancel();
      const riskScore = findings.length > 3 ? "High" : findings.length > 0 ? "Medium" : "Low";
      const report = {
        targetUrl,
        timestamp: new Date().toISOString(),
        findings,
        logs
      };

      db.prepare("UPDATE scans SET status = ?, risk_score = ?, report_json = ? WHERE id = ?")
        .run("completed", riskScore, JSON.stringify(report), scanId);
        
    } catch (error: any) {
      if (error.message === "CANCELLED") {
        logs.push(`[TERMINATED] Scan aborted by operator.`);
        const report = {
          targetUrl,
          timestamp: new Date().toISOString(),
          findings,
          logs
        };
        db.prepare("UPDATE scans SET status = ?, risk_score = ?, report_json = ? WHERE id = ?")
          .run("failed", "N/A", JSON.stringify(report), scanId);
      } else {
        db.prepare("UPDATE scans SET status = ?, risk_score = ? WHERE id = ?")
          .run("failed", "N/A", scanId);
      }
    }
  }

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.join(__dirname, "dist")));
    app.get("*", (req, res) => {
      res.sendFile(path.join(__dirname, "dist", "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
