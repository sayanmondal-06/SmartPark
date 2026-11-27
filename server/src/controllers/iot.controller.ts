
import { Request, Response } from "express";
import { createHash } from "crypto";
import { z } from "zod";
import { prisma } from "../config/database.js";

const sensorReadingSchema = z.object({
  sensorId: z.string().min(1),
  eventId: z.string().trim().min(1).max(100),
  occupied: z.boolean(),
}).strict();

export async function receiveSensorReading(
  req: Request,
  res: Response
) {
  try {
    const deviceKey = req.header("x-device-key");

    if (!deviceKey || deviceKey.length < 32) {
      return res.status(401).json({
        success: false,
        message: "Missing or invalid device key",
      });
    }

    const validation = sensorReadingSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid sensor reading",
        errors: validation.error.issues,
      });
    }

    const { sensorId, eventId, occupied } = validation.data;

    const deviceKeyHash = createHash("sha256")
      .update(deviceKey)
      .digest("hex");

    const device = await prisma.device.findUnique({
      where: { deviceKeyHash },
    });

    if (!device) {
      return res.status(401).json({
        success: false,
        message: "Device authentication failed",
      });
    }

    const result = await prisma.$transaction(async (tx) => {
      const sensor = await tx.sensor.findFirst({
        where: {
          id: sensorId,
          deviceId: device.id,
        },
        include: {
          parkingSlot: true,
        },
      });

      if (!sensor) {
        return {
          error: "SENSOR_NOT_FOUND",
        };
      }

      const existingReading = await tx.sensorReading.findUnique({
        where: {
          sensorId_eventId: {
            sensorId,
            eventId,
          },
        },
      });

      if (existingReading) {
        await tx.device.update({
          where: { id: device.id },
          data: {
            status: "ONLINE",
            lastSeenAt: new Date(),
          },
        });

        return {
          duplicate: true,
          slotNumber: sensor.parkingSlot.slotNumber,
        };
      }

      const slot = sensor.parkingSlot;

      await tx.device.update({
        where: { id: device.id },
        data: {
          status: "ONLINE",
          lastSeenAt: new Date(),
        },
      });

      await tx.sensorReading.create({
        data: {
          sensorId,
          eventId,
          occupied,
        },
      });

      if (
        slot.status === "MAINTENANCE" ||
        slot.status === "INACTIVE"
      ) {
        return {
          ignored: true,
          reason: "Slot is under maintenance or inactive",
          slotNumber: slot.slotNumber,
          status: slot.status,
        };
      }

      const newStatus = occupied ? "OCCUPIED" : "AVAILABLE";

      if (slot.status === newStatus) {
        return {
          updated: false,
          slotNumber: slot.slotNumber,
          status: slot.status,
        };
      }

      await tx.parkingSlot.update({
        where: { id: slot.id },
        data: { status: newStatus },
      });

      await tx.occupancyEvent.create({
        data: {
          parkingSlotId: slot.id,
          previousStatus: slot.status,
          newStatus,
          source: "SENSOR",
        },
      });

      return {
        updated: true,
        slotNumber: slot.slotNumber,
        previousStatus: slot.status,
        newStatus,
      };
    });

    if ("error" in result) {
      return res.status(404).json({
        success: false,
        message: "Sensor not found or not assigned to this device",
      });
    }

    return res.status(200).json({
      success: true,
      message: result.duplicate
        ? "Duplicate reading ignored"
        : result.ignored
          ? "Reading recorded, but slot status was protected"
          : result.updated
            ? "Parking slot updated successfully"
            : "Reading recorded; slot status unchanged",
      data: result,
    });
  } catch (error) {
    console.error("Sensor reading error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to process sensor reading",
    });
  }
}
