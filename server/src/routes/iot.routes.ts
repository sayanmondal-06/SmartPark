
import { Router } from "express";
import { receiveSensorReading } from "../controllers/iot.controller.js";

const router = Router();

router.post("/readings", receiveSensorReading);

export default router;
