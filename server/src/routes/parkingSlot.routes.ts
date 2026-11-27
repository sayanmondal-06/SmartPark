
import { Router } from "express";

import {
  getParkingSlots,
  createParkingSlots,
  updateParkingSlotStatus,
  getSlotEvents,
} from "../controllers/parkingSlot.controller.js";

const router = Router();

router.get("/", getParkingSlots);
router.post("/", createParkingSlots);
router.patch("/:slotId/status", updateParkingSlotStatus);
router.get("/:slotId/events", getSlotEvents);

export default router;
