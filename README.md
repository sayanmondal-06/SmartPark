# SmartPark – Smart Parking Management System

SmartPark is an IoT-based parking management system that detects parking slot occupancy using ESP32 and IR sensors.

## Features

- Real-time parking slot occupancy detection
- ESP32-based IR sensor integration
- Automatic slot status updates
- Dashboard showing parking availability
- Parking activity history
- Manual parking slot status updates

## Technologies Used

- **Frontend:** React, TypeScript, Vite
- **Backend:** Node.js, Express.js
- **Database:** PostgreSQL
- **ORM:** Prisma
- **Hardware:** ESP32-WROOM-32, IR sensors

## Hardware Connections

| IR Sensor | ESP32 GPIO |
|---|---:|
| P1 | 27 |
| P2 | 26 |
| P3 | 25 |

The IR sensors use active-LOW logic:
- LOW = Occupied
- HIGH = Available

## How It Works

1. IR sensors detect whether a vehicle is present.
2. ESP32 reads the sensor values.
3. ESP32 sends readings to the backend through an HTTP POST request.
4. The backend validates the device and sensor.
5. PostgreSQL stores the readings and updates parking slot status.
6. The dashboard displays the latest parking information.

## Project Structure

- `client/` – Frontend application
- `server/` – Backend application and database
- `firmware/` – ESP32 Arduino firmware

## Running the Project

Start the backend:

```bash
cd server
npm install
npm run dev
```

Start the frontend in another terminal:

```bash
cd client
npm install
npm run dev
```

Open the frontend at:

http://localhost:5173

## Project Status

ESP32 sensor integration and automatic parking occupancy updates have been tested successfully.
