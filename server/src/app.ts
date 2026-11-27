
import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";

import parkingLotRoutes from "./routes/parkingLot.routes.js";
import parkingSlotRoutes from "./routes/parkingSlot.routes.js";
import iotRoutes from "./routes/iot.routes.js";

const app = express();

app.use(helmet());

app.use(
  cors({
    origin: process.env.CLIENT_URL || "http://localhost:5173",
  })
);

app.use(express.json({ limit: "10kb" }));
app.use(morgan("dev"));

app.get("/", (req, res) => {
  res.json({
    success: true,
    message: "Welcome to SmartPark API",
    version: "1.0.0",
  });
});

app.get("/api/health", (req, res) => {
  res.json({
    success: true,
    status: "healthy",
    application: "SmartPark",
    timestamp: new Date().toISOString(),
  });
});

app.use("/api/parking-lots", parkingLotRoutes);
app.use("/api/parking-slots", parkingSlotRoutes);
app.use("/api/iot", iotRoutes);

export default app;
