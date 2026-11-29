import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import { resolveClientIp } from "./middleware/ipResolver.js";
import authRoutes from "./routes/auth.js";
import profileRoutes from "./routes/profile.js";

dotenv.config();

const app = express();
const PORT = process.env.PORT || 4000;

// Enable proxy header parsing so req.ip reflects forwarded client IPs in production
app.set("trust proxy", true);

app.use(
  cors({
    origin: ["http://localhost:5173", "http://localhost:5174"],
    allowedHeaders: ["Content-Type", "Authorization", "X-Demo-Client-IP"],
  }),
);
app.use(express.json());
app.use(resolveClientIp);

app.get("/api/health", (req, res) => {
  res.json({
    status: "ok",
    securityMode: process.env.SECURITY_BRANCH || "vulnerable",
    effectiveIp: req.effectiveClientIp,
  });
});

app.use("/api/auth", authRoutes);
app.use("/api/profile", profileRoutes);

app.listen(PORT, () => {
  console.log(`[SERVER] Target app listening on http://localhost:${PORT}`);
});
