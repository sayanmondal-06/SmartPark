
import type { Request, Response } from "express";
import { z } from "zod";
import { prisma } from "../config/database.js";

// Get all parking lots
export async function getParkingLots(
  req: Request,
  res: Response
) {
  try {
    const parkingLots = await prisma.parkingLot.findMany({
      include: {
        slots: true,
        organization: {
          select: {
            id: true,
            name: true,
          },
        },
      },
      orderBy: {
        createdAt: "desc",
      },
    });

    return res.status(200).json({
      success: true,
      count: parkingLots.length,
      data: parkingLots,
    });
  } catch (error) {
    console.error("Error fetching parking lots:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch parking lots",
    });
  }
}

// Validation schema for creating a parking lot
const createParkingLotSchema = z.object({
  name: z.string().trim().min(3).max(100),
  address: z.string().trim().min(5).max(250),
  description: z.string().trim().max(500).optional(),
  organizationId: z.string().min(1),
}).strict();

// Create a new parking lot
export async function createParkingLot(
  req: Request,
  res: Response
) {
  try {
    const validation = createParkingLotSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid input data",
        errors: validation.error.issues,
      });
    }

    const {
      name,
      address,
      description,
      organizationId,
    } = validation.data;

    // Check whether the organization exists
    const organization = await prisma.organization.findUnique({
      where: {
        id: organizationId,
      },
    });

    if (!organization) {
      return res.status(404).json({
        success: false,
        message: "Organization not found",
      });
    }

    // Create the parking lot
    const parkingLot = await prisma.parkingLot.create({
      data: {
        name,
        address,
        description,
        organizationId,
      },
      include: {
        organization: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    });

    return res.status(201).json({
      success: true,
      message: "Parking lot created successfully",
      data: parkingLot,
    });
  } catch (error) {
    console.error("Error creating parking lot:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to create parking lot",
    });
  }
}
