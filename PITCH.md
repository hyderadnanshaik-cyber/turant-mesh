# TURANT: Tactical Emergency Mesh Network
## Technical Deep-Dive & Judge Presentation Guide

> [!IMPORTANT]
> **The Core Thesis:** We have built a "Zero-Infrastructure" communication system. It assumes the internet is dead, servers are gone, and identity is a liability. It turns the human population into a walking, moving data packet network.

---

## 1. The "No Backend" Decision (The "Why")
**Judge Question:** "Why didn't you use a backend or a database like Firebase/MongoDB?"
**The Answer:**
*   **Survivability:** In a disaster, the first things to go are cell towers and ISP backbones. If an app requires a `POST` request to a server to work, it is a "dead app" in a crisis.
*   **Zero-Trust Security:** Centralized databases are "Honey Pots" for data surveillance. By keeping data on the device, we ensure that the system cannot be shut down by attacking a single server.
*   **Offline-First is not "Offline-Also":** We didn't build an app that syncs when it gets internet. We built an app that **does not need internet to fulfill its primary mission.**

---

## 2. Technical Workflow: From Typing to Scanning
**Step 1: Input & Media Capture**
*   **Logic:** When you type a message and take a photo/audio, we use the browser's **MediaDevices API**.
*   **The "Fusion":** We use the **HTML5 Canvas API**. We draw the camera frame onto the canvas, then we programmatically generate a QR code containing the message metadata and overlay it onto the image. This "fuses" the evidence and the data into one single JPEG.

**Step 2: Local Persistence (The "Local DB")**
*   **Logic:** Instead of an API call, we use **IndexedDB** via the `idb` library.
*   **Why?** Unlike `localStorage` (which is capped at 5MB and blocks the main thread), IndexedDB is an asynchronous, transactional database built into the browser. It allows us to store large Blobs (Photos/Audio) and query them instantly for the "Tactical Radar."

**Step 3: Data Encoding (The "Packet")**
*   **Logic:** We compress the message (Text + GPS + Timestamp) into a **Base64** string. This string is what gets turned into the QR code.
*   **Technique:** We use `zxing` (Zebra Crossing) for ultra-fast decoding of these packets from the camera feed.

**Step 4: Propagation (The "Multi-Hop")**
*   **Logic:** When Person B scans Person A, the `messageStore.addUnique()` function checks the `Message ID`. If it's new, it saves it.
*   **The Mesh:** Person B now carries that message. When Person C scans Person B, the message has "hopped." This is **Delay-Tolerant Networking (DTN)**—using human movement as the network carrier.

---

## 3. The "Tactical Radar" Implementation
**Judge Question:** "How are you showing distances without Google Maps?"
*   **The Math:** We use the **Haversine Formula**. It calculates the shortest distance between two points on a sphere (the Earth) using their Latitude and Longitude. 
*   **The Hardware:** We query the device's **Magnetometer API** (Compass) and **Geolocation API**. By comparing your current GPS to the GPS stored in the message packet, we calculate the `bearing` (direction) and `distance`.
*   **Zero Map Dependency:** The "Radar" view is purely mathematical and rendered via CSS/SVG—it works in the middle of the ocean with zero maps loaded.

---

## 4. PWA & Vercel: The Hosting Paradox
**Judge Question:** "If it's offline, why is it hosted on Vercel?"
*   **The Delivery:** Vercel serves the **initial payload**. Think of Vercel as the "Digital Aircraft" that drops the app into the user's phone.
*   **The Service Worker:** Once the app is opened, our **Workbox Service Worker** intercepts all future requests. It caches every JS, CSS, and Image file.
*   **The result:** After the first visit, you can delete the internet connection. The "App" now lives entirely in the browser's **Cache Storage** as a persistent entity.

---

## 5. Privacy & Ethics
*   **Pseudonymity:** There is no "Login." We don't use IDs like "User123." We use randomized **UUIDs** for messages.
*   **Limited Exposure:** The system only shows "Recent" data. The **TTL (Time To Live)** system automatically deletes old messages (e.g., after 24 hours), so if a device is seized, it doesn't contain a permanent record of past movements.

---

## 6. Future Scope (What's Next?)
*   **Steganographic Embedding:** Hiding the QR data inside the image pixels themselves so it looks like a normal photo to a human but carries data to a scanner.
*   **Web Bluetooth LE:** Implementing background "Beaconing" where phones automatically exchange small text packets just by passing each other in the street (zero interaction required).
*   **LORA Integration:** Connecting the web app to $20 LORA radio modules via **Web Serial API** to extend the range from 2 meters (QR) to 20 kilometers (Radio).

---

## 📝 Cheat Sheet for Q&A
| Question | Short Answer |
| :--- | :--- |
| "What if the user clears their browser cache?" | The IndexedDB persists even if the tab is closed. Only a manual "Clear Browser Data" wipes it. |
| "Is it secure?" | It is resilient. It's not "Encrypted" in this MVP, but it's physically secure because data only moves through direct interaction. |
| "Why not use Bluetooth?" | Bluetooth pairing is unreliable between high-end iPhones and budget Androids. QR and Web-Share are universal across all modern browsers. |
| "Does it need a SIM card?" | No. It only needs a functional Wi-Fi/Bluetooth chip and a Camera. No active cell service required. |
