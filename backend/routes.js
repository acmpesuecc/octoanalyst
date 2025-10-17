import { Router } from "express";
import { NseIndia } from "./index.js";

import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import {
  createJob,
  getBus,
  getState,
  setState,
  finishJob,
  failJob,
} from "./jobs.js";
import "dotenv/config";
import { runPythonJson, runGeminiJson, downloadPdfOrZip } from "./helpers.js";
import { supabaseAdmin, getUserFromToken } from "./supabase.js";

const mainRouter = Router();
const nseIndia = new NseIndia();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const VENV_PY = path.resolve(__dirname, "../parse_trials/.venv/bin/python3");
const PARSER = path.resolve(__dirname, "./python_helpers/parse.py");
const SEARCH = path.resolve(__dirname, "./python_helpers/semantic_search.py");
const TOPICS_JSON = path.resolve(__dirname, "./rules.json");

function safeUpdate(id, bus, status, payload = {}) {
  try {
    bus.emit("progress", {
      step: status.toLowerCase().replace(/\s+/g, "_"), //replace every whitespaces with underscores
      message: status,
      ...payload,
    });
    setState(id, { status, ...payload });
  } catch (err) {
    console.error("Safe update failed:", err);
    failJob(id, err);
  }
}

// Auth middleware for API routes
async function authMiddleware(req, res, next) {
  try {
    const authHeader = req.headers.authorization || "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : null;
    const { user, error } = await getUserFromToken(token);
    if (error || !user) return res.status(401).json({ error: "Unauthorized" });
    req.user = user; // attach for downstream
    next();
  } catch (e) {
    return res.status(401).json({ error: "Unauthorized" });
  }
}

// Ensure user profile exists in public.profiles on first access
async function ensureProfile(user) {
  if (!user) return;
  const { id, email, user_metadata } = user;
  const full_name = user_metadata?.full_name || null;
  const avatar_url = user_metadata?.avatar_url || null;
  await supabaseAdmin
    .from("profiles")
    .upsert({ id, email, full_name, avatar_url }, { onConflict: "id" })
    .throwOnError();
}

// CRUD: contents
mainRouter.get("/api/contents", authMiddleware, async (req, res) => {
  try {
    await ensureProfile(req.user);
    const { data, error } = await supabaseAdmin
      .from("contents")
      .select("id, title, company, created_at, updated_at")
      .eq("user_id", req.user.id)
      .order("updated_at", { ascending: false });
    if (error) throw error;
    res.json(data || []);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

mainRouter.get("/api/contents/:id", authMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    const { data, error } = await supabaseAdmin
      .from("contents")
      .select("*")
      .eq("id", id)
      .eq("user_id", req.user.id)
      .single();
    if (error) throw error;
    res.json(data);
  } catch (e) {
    res.status(404).json({ error: e.message });
  }
});

mainRouter.post("/api/contents", authMiddleware, async (req, res) => {
  try {
    const { title, company, summary, map } = req.body || {};
    const payload = {
      user_id: req.user.id,
      title: title || company || "Untitled",
      company: company || null,
      summary: summary || null,
      map: map || null,
    };
    const { data, error } = await supabaseAdmin
      .from("contents")
      .insert(payload)
      .select("*")
      .single();
    if (error) throw error;
    res.status(201).json(data);
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

mainRouter.put("/api/contents/:id", authMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    const updates = req.body || {};
    const { data, error } = await supabaseAdmin
      .from("contents")
      .update({ ...updates, updated_at: new Date().toISOString() })
      .eq("id", id)
      .eq("user_id", req.user.id)
      .select("*")
      .single();
    if (error) throw error;
    res.json(data);
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

mainRouter.delete("/api/contents/:id", authMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    const { error } = await supabaseAdmin
      .from("contents")
      .delete()
      .eq("id", id)
      .eq("user_id", req.user.id);
    if (error) throw error;
    res.json({ ok: true });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

// ---- START JOB ----
mainRouter.post("/api/equity/annualReports/:symbol/start", async (req, res) => {
  const { symbol } = req.params;
  const { id, bus } = createJob();
  setState(id, { status: "created", symbol });

  res.json({ jobId: id });

  const checkpath = path.join("uploads", `PDF/${symbol}.pdf`);
  const pagesJsonPath = path.join("uploads", `JSON/${symbol}.json`);
  const searchResultsPath = path.join(
    "uploads",
    `JSON/${symbol}_search_results.json`
  );
  const checkGeminiOutputPath = path.join(
    "outputs",
    `${symbol}_openrouter.json`
  );

  (async () => {
    try {
      // STEP 1: Fetch URL
      safeUpdate(id, bus, "Fetching PDF URL from NSE", symbol);

      const content = await nseIndia.getAnnualReports(symbol);
      const pdfUrl = content.data[0].fileName;
      console.log("PDF URL:", pdfUrl);

      // STEP 2: Download
      safeUpdate(id, bus, "Downloading PDF or ZIP");

      let localPDF;
      if (fs.existsSync(checkpath)) {
        console.log("exits");
        localPDF = checkpath;
      } else {
        localPDF = await downloadPdfOrZip(pdfUrl, symbol);
        console.log("Saved to:", localPDF);
      }

      // STEP 3: Parse
      safeUpdate(id, bus, "Parsing PDF");

      if (!fs.existsSync(pagesJsonPath)) {
        const parsed = await runPythonJson(VENV_PY, [PARSER, localPDF]);
        fs.writeFileSync(pagesJsonPath, JSON.stringify(parsed, null, 2));
      }

      // STEP 4: Semantic search
      safeUpdate(id, bus, "Collecting relevant topics via semantic search");

      if (fs.existsSync(searchResultsPath)) {
        console.log("search result exits");
      } else {
        const searchOut = await runPythonJson(VENV_PY, [
          SEARCH,
          pagesJsonPath,
          TOPICS_JSON,
          "0.55",
          "title",
          "5",
        ]);
        const searchResultsPath = path.join(
          "uploads",
          `JSON/${symbol}_search_results.json`
        );
        fs.writeFileSync(searchResultsPath, JSON.stringify(searchOut, null, 2));
      }

      //STEP 7: AI ANALYSIS
      safeUpdate(id, bus, "Analysing topics using AI");

      if (fs.existsSync(checkGeminiOutputPath)) {
        console.log("gemini analysis exits");
      } else {
        await runGeminiJson(symbol);
      }

      // STEP 6: Map
      bus.emit("progress", {
        step: "done",
        message: "Creating map",
      });
      setState(id, {
        status: "done",
        files: { pagesJsonPath, searchResultsPath },
      });
      finishJob(id);
    } catch (e) {
      console.error("Job failed:", e);
      failJob(id, e);
    }
  })();
});

mainRouter.get("/api/summary/:ticker", (req, res) => {
  const { ticker } = req.params;
  const file = path.join(process.cwd(), "outputs", `${ticker}_openrouter.json`);
  try {
    const json = JSON.parse(fs.readFileSync(file, "utf8"));
    res.json(json);
  } catch (e) {
    res.status(404).json({ error: `Summary not found for ${ticker}` });
  }
});

// ---- STREAM ----
function sseHeaders(res) {
  res.set({
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    Connection: "keep-alive",
  });
  res.flushHeaders?.();
}
function send(res, event, data) {
  res.write(`event: ${event}\n`);
  res.write(`data: ${JSON.stringify(data)}\n\n`);
}
mainRouter.get("/api/jobs/:id/stream", (req, res) => {
  const { id } = req.params;
  const bus = getBus(id);
  const st = getState(id);

  sseHeaders(res);

  if (!bus) {
    send(res, "error", { message: "Unknown jobId" });
    return res.end();
  }

  // send current state
  send(res, "status", st);

  const onProgress = (payload) => send(res, "status", payload);
  const onEnd = () => {
    send(res, "done", getState(id));
    res.end();
  };
  const onErr = (msg) => {
    send(res, "error", { message: msg });
    res.end();
  };

  bus.on("progress", onProgress);
  bus.once("end", onEnd);
  bus.once("error", onErr);

  req.on("close", () => {
    bus.off("progress", onProgress);
  });
});

export { mainRouter };
