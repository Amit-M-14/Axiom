import { Request, Response } from "express";
import { spawn } from "child_process";
import path from "path";
import fs from "fs";

const ENGINE_DIR = path.resolve(process.cwd(), "../engine");
const UPLOADS_DIR = path.resolve(process.cwd(), "uploads");
const PYTHON_BIN = process.env.PYTHON_PATH || "python";

function cleanupFile(filePath: string) {
  try {
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  } catch {
    // Ignore cleanup errors
  }
}

// Upload & Ingest PDF documents
export const uploadandIngest = async (req: Request, res: Response) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: "No PDF file uploaded" });
    }

    const filePath = path.resolve(req.file.path);
    const ingestScript = path.join(ENGINE_DIR, "ingest.py");

    console.log(`[BACKEND]: Triggering ingestion for ${filePath}`);

    const pythonProcess = spawn(PYTHON_BIN, ["-u", ingestScript, filePath], {
      cwd: ENGINE_DIR,
      env: { ...process.env, PYTHONIOENCODING: "utf-8" },
    });

    let stdoutData = "";
    let stderrData = "";
    let responded = false;

    pythonProcess.stdout.on("data", (data) => {
      const chunk = data.toString();
      stdoutData += chunk;
      console.log(`[PYTHON INGEST]: ${chunk.trim()}`);
    });

    pythonProcess.stderr.on("data", (data) => {
      const chunk = data.toString();
      stderrData += chunk;
      console.error(`[PYTHON INGEST ERROR]: ${chunk.trim()}`);
    });

    pythonProcess.on("error", (err) => {
      if (responded) return;
      responded = true;
      cleanupFile(filePath);
      return res.status(500).json({
        success: false,
        error: "Failed to start ingestion engine.",
        details: err.message,
      });
    });

    pythonProcess.on("close", (code) => {
      if (responded) return;
      responded = true;
      if (code === 0) {
        return res.status(200).json({
          success: true,
          message:
            "Filing successfully chunked and indexed in vector database.",
          filename: req.file?.originalname,
          storedPath: req.file?.filename,
          logs: stdoutData.split("\n").map((l) => l.trim()).filter(Boolean),
        });
      }

      cleanupFile(filePath);
      return res.status(500).json({
        success: false,
        error: "Vector ingestion pipeline failed.",
        details: stderrData.trim() || stdoutData.trim(),
      });
    });
  } catch (error: unknown) {
    console.error("[SERVER ERROR]:", error);
    const message =
      error instanceof Error ? error.message : "Internal server error during upload.";
    res.status(500).json({ error: message });
  }
};

// Serve the raw PDF bytes for a previously ingested filing, so the
// frontend can render the actual page a citation points to.
export const serveDocumentFile = (req: Request, res: Response) => {
  const rawFilename = Array.isArray(req.params.filename)
    ? req.params.filename[0]
    : req.params.filename;

  if (!rawFilename) {
    return res.status(400).json({ error: "Filename parameter is required" });
  }

  const filename = path.basename(rawFilename);
  if (!filename.toLowerCase().endsWith(".pdf")) {
    return res.status(400).json({ error: "Only PDF files can be served" });
  }

  const uploadPath = path.resolve(UPLOADS_DIR, filename);
  const enginePath = path.resolve(ENGINE_DIR, filename);

  const isInsideUploads = uploadPath.startsWith(UPLOADS_DIR + path.sep);
  const isInsideEngine = enginePath.startsWith(ENGINE_DIR + path.sep);

  const targetPath =
    isInsideUploads && fs.existsSync(uploadPath)
      ? uploadPath
      : isInsideEngine && fs.existsSync(enginePath)
        ? enginePath
        : null;

  if (!targetPath) {
    return res.status(404).json({ error: "Filing not found" });
  }

  res.setHeader("Content-Type", "application/pdf");
  res.sendFile(targetPath);
};

// Query Audited Financial Filing RAG Pipeline
export const queryDocument = async (req: Request, res: Response) => {
  try {
    const { query } = req.body as { query?: unknown };

    if (typeof query !== "string" || query.trim().length === 0) {
      return res.status(400).json({ error: "A valid text query is required." });
    }

    const trimmedQuery = query.trim();
    const ragScript = path.join(ENGINE_DIR, "rag_pipeline.py");

    const pythonProcess = spawn(PYTHON_BIN, ["-u", ragScript, trimmedQuery], {
      cwd: ENGINE_DIR,
      env: { ...process.env, PYTHONIOENCODING: "utf-8" },
    });

    let stdoutData = "";
    let stderrData = "";
    let responded = false;

    pythonProcess.stdout.on("data", (data) => {
      stdoutData += data.toString();
    });

    pythonProcess.stderr.on("data", (data) => {
      stderrData += data.toString();
    });

    pythonProcess.on("error", (err) => {
      if (responded) return;
      responded = true;
      return res.status(500).json({
        success: false,
        error: "Failed to start RAG retrieval engine.",
        details: err.message,
      });
    });

    pythonProcess.on("close", (code) => {
      if (responded) return;
      responded = true;
      if (code === 0) {
        const answerMatch = stdoutData.match(
          /--- AXIOM AUDITED ANSWER ---\s*([\s\S]*?)\s*--- RETRIEVED SOURCES ---/,
        );
        const citationsMatch = stdoutData.match(
          /--- RETRIEVED SOURCES ---\s*([\s\S]*)$/,
        );

        const answer = answerMatch ? answerMatch[1].trim() : stdoutData.trim();
        let citations: unknown[] = [];

        if (citationsMatch) {
          try {
            citations = JSON.parse(citationsMatch[1].trim()) as unknown[];
          } catch {
            console.warn("[BACKEND]: Failed to parse citations JSON string");
          }
        }

        return res.status(200).json({
          success: true,
          query: trimmedQuery,
          answer,
          citations,
        });
      }

      return res.status(500).json({
        success: false,
        error: "RAG retrieval pipeline failed.",
        details: stderrData.trim() || stdoutData.trim(),
      });
    });
  } catch (error: unknown) {
    console.error("[SERVER ERROR]:", error);
    const message =
      error instanceof Error ? error.message : "Internal server error during query.";
    res.status(500).json({ error: message });
  }
};
