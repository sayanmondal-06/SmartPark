
import { randomBytes, createHash } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { prisma } from "../src/config/database.js";

const DEVICE_ID = "cmwxciwcc0000qwflrc4w1l6z";

async function rotateDeviceKey() {
  try {
    const device = await prisma.device.findUnique({
      where: { id: DEVICE_ID },
    });

    if (!device) {
      throw new Error("ESP32 device not found.");
    }

    const newKey = randomBytes(32).toString("hex");

    const newKeyHash = createHash("sha256")
      .update(newKey)
      .digest("hex");

    await prisma.device.update({
      where: { id: DEVICE_ID },
      data: { deviceKeyHash: newKeyHash },
    });

    await writeFile(".device-key", newKey + "\n", {
      flag: "w",
      mode: 0o600,
    });

    console.log("Device key successfully rotated.");
    console.log("New key saved locally in server/.device-key");
    console.log("Do not share this file or commit it to Git.");
  } catch (error) {
    console.error("Key rotation failed:", error);
    process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
}

rotateDeviceKey();
