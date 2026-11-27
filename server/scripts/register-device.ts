
import { randomBytes, createHash } from "node:crypto";
import { prisma } from "../src/config/database.js";

const PARKING_LOT_ID = "cmwv6f4ft0000ysflit3z61hy";

async function registerDevice() {
  try {
    const parkingLot = await prisma.parkingLot.findUnique({
      where: { id: PARKING_LOT_ID },
      include: {
        slots: {
          orderBy: { slotNumber: "asc" },
        },
      },
    });

    if (!parkingLot) {
      throw new Error("SmartPark parking lot was not found.");
    }

    const requiredSlots = ["P1", "P2", "P3"];

    for (const slotNumber of requiredSlots) {
      if (!parkingLot.slots.some((slot) => slot.slotNumber === slotNumber)) {
        throw new Error(`Parking slot ${slotNumber} was not found.`);
      }
    }

    const slots = parkingLot.slots.filter((slot) =>
      requiredSlots.includes(slot.slotNumber)
    );

    const existingDevice = await prisma.device.findFirst({
      where: { parkingLotId: PARKING_LOT_ID },
    });

    if (existingDevice) {
      throw new Error(
        "A device already exists for this parking lot. Registration stopped."
      );
    }

    const existingSensor = await prisma.sensor.findFirst({
      where: { parkingSlotId: { in: slots.map((slot) => slot.id) } },
    });

    if (existingSensor) {
      throw new Error(
        "At least one slot already has a sensor. Registration stopped."
      );
    }

    // Generate a cryptographically secure 256-bit device key.
    const deviceKey = randomBytes(32).toString("hex");

    // Store only the SHA-256 hash in the database.
    const deviceKeyHash = createHash("sha256")
      .update(deviceKey)
      .digest("hex");

    const result = await prisma.$transaction(async (tx) => {
      const device = await tx.device.create({
        data: {
          parkingLotId: PARKING_LOT_ID,
          name: "SmartPark-ESP32-01",
          deviceKeyHash,
          status: "OFFLINE",
        },
      });

      const sensors = [];

      for (const slot of slots) {
        const sensor = await tx.sensor.create({
          data: {
            deviceId: device.id,
            parkingSlotId: slot.id,
            name: `IR-${slot.slotNumber}`,
            type: "IR",
          },
        });

        sensors.push({
          slot: slot.slotNumber,
          sensorId: sensor.id,
        });
      }

      return { device, sensors };
    });

    console.log("\n========== SMARTPARK DEVICE REGISTERED ==========");
    console.log("Device name:", result.device.name);
    console.log("Device ID:", result.device.id);
    console.log("Parking lot:", parkingLot.name);

    console.log("\nDEVICE SECRET KEY (SAVE THIS SAFELY):");
    console.log(deviceKey);

    console.log("\nSENSOR ASSIGNMENTS:");

    for (const sensor of result.sensors) {
      console.log(`${sensor.slot}: ${sensor.sensorId}`);
    }

    console.log("\nIMPORTANT:");
    console.log("The secret key is displayed only once.");
    console.log("The database stores only its SHA-256 hash.");
    console.log("=================================================\n");
  } catch (error) {
    console.error("Device registration failed:", error);
    process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
}

registerDevice();
