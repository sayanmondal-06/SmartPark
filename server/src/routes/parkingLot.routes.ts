
import { Router } from "express";
import {
  getParkingLots,
  createParkingLot,
} from "../controllers/parkingLot.controller.js";

const router = Router();

router.get("/", getParkingLots);
router.post("/", createParkingLot);

export default router;
