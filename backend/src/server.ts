import express, { NextFunction, Request, Response } from "express";
import cors from "cors";
import dotenv from "dotenv";
import multer from "multer";
import documentRoutes from "./routes/documentRoutes";

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors({ origin: process.env.CLIENT_URL || "http://localhost:5173" }));
app.use(express.json({ limit: "1mb" }));

// Mount document and RAG routes
app.use("/api/documents", documentRoutes);

// Health check endpoint
app.get("/health", (_req, res) => {
  res.status(200).json({ status: "ok", service: "Axiom API Gateway" });
});

app.get("/", (_req, res) => {
  res.status(200).send("Axiom API Gateway Live & Running");
});

// Unified JSON error handler (handles Multer upload validation & unexpected errors)
app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof multer.MulterError) {
    const status = err.code === "LIMIT_FILE_SIZE" ? 413 : 400;
    return res.status(status).json({ success: false, error: err.message });
  }
  const message = err instanceof Error ? err.message : "Internal server error";
  return res.status(400).json({ success: false, error: message });
});

app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});
