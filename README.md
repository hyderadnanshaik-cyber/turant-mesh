# TURANT: Ultra-Resilient Emergency Mesh Protocol

[![Vercel Deployment](https://img.shields.io/badge/Deployed-Vercel-black?style=for-the-badge&logo=vercel)](https://turant-sand.vercel.app)
[![Offline First](https://img.shields.io/badge/Protocol-Offline--First-green?style=for-the-badge)](https://turant-sand.vercel.app)

**TURANT** is a decentralized, zero-infrastructure web application designed for civilians in total network blackout environments. It transforms standard smartphones into resilient communication nodes that can share, relay, and access critical information without internet, cellular networks, or centralized servers.

## 🚀 The Mission

In a crisis—whether natural or man-made—isolation is a tool of control and a threat to life. TURANT breaks the silence by enabling **Proximity-Based Information Propagation**. If you can see someone, or if you can reach a physical "Information Node," you can sync with the mesh.

## ✨ Key Features

- **📡 Zero-Infrastructure Communication**: Works in 100% Airplane Mode using Service Workers and IndexedDB.
- **📷 Fused Evidence Mode**: Snap a photo or record 5s of audio; the app "bakes" a QR beacon and timestamp directly into the media pixels using HTML5 Canvas.
- **🗺️ Tactical Safe Routes**: Create and share multi-point navigation paths with step-by-step instructions.
- **📰 Local News Categories**: Organize life-saving updates into categories like Food, Water, Medical, and Shelter.
- **🖨️ Communal Node Posters**: Generate high-contrast, printable A4 posters with embedded QR beacons to turn physical walls into digital data drops.
- **🛡️ Ephemeral Security**: No accounts, no persistent identity, and auto-purging TTL (Time-To-Live) logic to protect users if a device is seized.

## 🛠️ Technical Stack

- **Core**: React + TypeScript + Vite
- **Routing**: TanStack Router (Type-safe navigation)
- **Styling**: Tailwind CSS (Tactical Dark Mode)
- **Offline Engine**: 
  - **Vite PWA**: Service Workers for offline asset hosting.
  - **IndexedDB**: High-performance local NoSQL database.
- **Propagation**: 
  - **Optical Mesh**: Base64/Compressed JSON serialized QR Beacons.
  - **Web Share API**: D2D relay via Bluetooth/Wi-Fi Direct.
- **Animation**: Framer Motion (High-performance micro-interactions).

## 📂 Project Structure

- `/src/routes`: Type-safe application pages (Home, Hub, Radar, Create, etc.)
- `/src/lib`: Core protocol logic (QR encoding, Database management, Messaging).
- `/src/components`: UI components (SOS Capture, Map HUD, Poster Generator).
- `TECHNICAL_REPORT.md`: Detailed judge's brief on the protocol engineering.

## 🏃 Getting Started

```bash
# Clone the repository
git clone https://github.com/mohammedfurqancbit12-hue/turant.git

# Install dependencies
npm install

# Start development server
npm run dev

# Build for production (PWA)
npm run build
```

## 📜 Judging & Presentation

For a detailed breakdown of the system design, trade-offs, and tactical engineering, please refer to [TECHNICAL_REPORT.md](./TECHNICAL_REPORT.md).

---

**Lead Developer:** Shaik Adnan Hyder  
**Built for the Offline Mesh Communication Hackathon.**  
*No bars, no servers. Just the Mesh.*
