
import { Request, Response } from "express";
import { z } from "zod";
import { prisma } from "../config/database.js";

// Validation for creating parking slots
const createSlotsSchema = z.object({
  parkingLotId: z.string().min(1),
  slotNumbers: z
    .array(z.string().trim().min(1).max(20))
    .min(1)
    .max(100),
}).strict();

// Validation for updating slot status
const updateSlotStatusSchema = z.object({
  status: z.enum([
    "AVAILABLE",
    "OCCUPIED",
    "MAINTENANCE",
    "INACTIVE",
  ]),
}).strict();

// GET: Retrieve all slots of a parking lot
export async function getParkingSlots(
  req: Request,
  res: Response
) {
  try {
    const parkingLotId = req.query.parkingLotId;

    if (!parkingLotId || typeof parkingLotId !== "string") {
      return res.status(400).json({
        success: false,
        message: "parkingLotId is required",
      });
    }

    const parkingLot = await prisma.parkingLot.findUnique({
      where: { id: parkingLotId },
    });

    if (!parkingLot) {
      return res.status(404).json({
        success: false,
        message: "Parking lot not found",
      });
    }

    const slots = await prisma.parkingSlot.findMany({
      where: { parkingLotId },
      orderBy: { slotNumber: "asc" },
    });

    return res.status(200).json({
      success: true,
      count: slots.length,
      data: slots,
    });
  } catch (error) {
    console.error("Error fetching parking slots:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch parking slots",
    });
  }
}

// POST: Create multiple parking slots
export async function createParkingSlots(
  req: Request,
  res: Response
) {
  try {
    const validation = createSlotsSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid parking slot data",
        errors: validation.error.issues,
      });
    }

    const { parkingLotId, slotNumbers } = validation.data;

    // Prevent duplicate slot numbers in the same request
    const uniqueSlotNumbers = new Set(slotNumbers);

    if (uniqueSlotNumbers.size !== slotNumbers.length) {
      return res.status(400).json({
        success: false,
        message: "Duplicate slot numbers in request",
      });
    }

    const parkingLot = await prisma.parkingLot.findUnique({
      where: { id: parkingLotId },
    });

    if (!parkingLot) {
      return res.status(404).json({
        success: false,
        message: "Parking lot not found",
      });
    }

    // Check whether any requested slots already exist
    const existingSlots = await prisma.parkingSlot.findMany({
      where: {
        parkingLotId,
        slotNumber: {
          in: slotNumbers,
        },
      },
      select: {
        slotNumber: true,
      },
    });

    if (existingSlots.length > 0) {
      return res.status(409).json({
        success: false,
        message: "Some parking slots already exist",
        existingSlots: existingSlots.map(
          (slot) => slot.slotNumber
        ),
      });
    }

    await prisma.parkingSlot.createMany({
      data: slotNumbers.map((slotNumber) => ({
        parkingLotId,
        slotNumber,
      })),
    });

    const createdSlots = await prisma.parkingSlot.findMany({
      where: {
        parkingLotId,
        slotNumber: {
          in: slotNumbers,
        },
      },
      orderBy: {
        slotNumber: "asc",
      },
    });

    return res.status(201).json({
      success: true,
      message: "Parking slots created successfully",
      count: createdSlots.length,
      data: createdSlots,
    });
  } catch (error) {
    console.error("Error creating parking slots:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to create parking slots",
    });
  }
}

// PATCH: Update parking slot status
export async function updateParkingSlotStatus(
  req: Request,
  res: Response
) {
  try {
    const validation = updateSlotStatusSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid status",
        allowedStatuses: [
          "AVAILABLE",
          "OCCUPIED",
          "MAINTENANCE",
          "INACTIVE",
        ],
      });
    }

    const { status: newStatus } = validation.data;

    // Express 5: validate route parameter before passing it to Prisma
    const slotIdParam = req.params.slotId;

    if (typeof slotIdParam !== "string") {
      return res.status(400).json({
        success: false,
        message: "Invalid parking slot ID",
      });
    }

    const slotId = slotIdParam;

    const slot = await prisma.parkingSlot.findUnique({
      where: { id: slotId },
    });

    if (!slot) {
      return res.status(404).json({
        success: false,
        message: "Parking slot not found",
      });
    }

    if (slot.status === newStatus) {
      return res.status(200).json({
        success: true,
        message: "Slot already has this status",
        data: slot,
      });
    }

    const updatedSlot = await prisma.$transaction(async (tx) => {
      const updated = await tx.parkingSlot.update({
        where: { id: slotId },
        data: { status: newStatus },
      });

      await tx.occupancyEvent.create({
        data: {
          parkingSlotId: slotId,
          previousStatus: slot.status,
          newStatus,
          source: "MANUAL",
        },
      });

      return updated;
    });

    return res.status(200).json({
      success: true,
      message: "Parking slot status updated successfully",
      data: updatedSlot,
    });
  } catch (error) {
    console.error("Error updating parking slot status:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update parking slot status",
    });
  }
}

// GET: Retrieve occupancy event history for a slot
export async function getSlotEvents(
  req: Request,
  res: Response
) {
  try {
    // Express 5: validate route parameter before passing it to Prisma
    const slotIdParam = req.params.slotId;

    if (typeof slotIdParam !== "string") {
      return res.status(400).json({
        success: false,
        message: "Invalid parking slot ID",
      });
    }

    const slotId = slotIdParam;

    const slot = await prisma.parkingSlot.findUnique({
      where: { id: slotId },
    });

    if (!slot) {
      return res.status(404).json({
        success: false,
        message: "Parking slot not found",
      });
    }

    const events = await prisma.occupancyEvent.findMany({
      where: {
        parkingSlotId: slotId,
      },
      orderBy: {
        createdAt: "desc",
      },
    });

    return res.status(200).json({
      success: true,
      count: events.length,
      data: events,
    });
  } catch (error) {
    console.error("Error fetching slot events:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch occupancy events",
    });
  }
}
