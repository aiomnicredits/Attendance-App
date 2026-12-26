# PulseAttend — Smart Employee Attendance Management PWA

A modern, mobile-first Employee Attendance Management Web App built with a clean, **card-based dashboard format** (avoiding clunky table-heavy layouts), visual shift timelines, quick-action tiles, and zero-dependency Node.js backend security.

---

## Key Features

1. **Mandatory Authentication & Onboarding**
   - Mobile Phone Number + **6-digit SMS OTP** login with resend countdown timer and country code selector (defaulting to `+91`).
   - Cryptographically random OTPs hashed with HMAC-SHA256, 5-minute expiry, 30s resend cooldown, attempt throttling, and IP/phone rate limits.
   - **First-Time Face Enrollment:** Captures 3 live front-camera angles (`Front`, `Turn Left`, `Turn Right`) and stores an **AES-256-GCM encrypted** 128-D biometric face template.
   - **Role-Based Access Control (RBAC):** `Employee`, `Manager/Team Lead`, and `Admin/HR` enforced server-side and in the UI.

2. **Live Attendance Check-In / Check-Out**
   - Opens the **front camera directly inside the app** (`facingMode: 'user'`). **No gallery uploads allowed.**
   - Real-time **poor lighting detection** (luminance, backlight, and low-contrast checks).
   - Real **liveness detection** using 68 facial landmarks (`@vladmandic/face-api`): **Eye Aspect Ratio (EAR) blink detection** and **head-turn yaw check**.
   - **Metadata Capture:** Exact timestamp, GPS coordinates with Haversine **office geofence radius check**, and selfie snapshot thumbnail linked to the log.
   - Immediate status feedback: **On Time**, **Late**, **Half-Day**, or **Outside Geofence**.

3. **Employee Portal (Card-Based)**
   - **Home Screen:** Large live digital clock, prominent Check-In / Check-Out button, assigned shift timings, live working-hours timer, visual shift timeline, and quick-action tiles.
   - **Attendance Calendar:** Monthly color-coded grid (`Present`, `Late`, `Half-Day`, `Absent`, `Leave`, `Holiday`, `Weekly Off`, `Outside Geofence`) with tap-to-inspect day detail modal.
   - **Requests & Regularization:** Leave requests, missed punch regularization, and live approval status cards.
   - **Profile & Shift Details:** Employee ID, department, shift, verified mobile number, biometric status, and **Request Face Re-Scan**.

4. **Admin / HR Dashboard**
   - **Overview Bento Cards:** Total Employees, Present Today, Late Arrivals, On Leave, Absent, and Pending Approvals + Coverage Donut Chart + Hourly Arrival Timeline + 7-Day Pulse + Department Coverage Bars.
   - **Live Attendance Feed:** Card-based filterable log with selfie thumbnails (click to enlarge), department chips, punch-in/out times, radial **face-match confidence badges**, and GPS location tags.
   - **Employee Management:** Add/edit/deactivate employees, assign shifts, create departments, and reset face enrollment.
   - **Approvals Queue:** Approve/reject leaves, missed punch regularizations, and face re-scan requests.
   - **Reports & Export:** Daily, weekly, and monthly summaries exportable to **CSV**, **Excel (`.xls`)**, and **PDF** (printable report).
   - **Settings:** Office geofence coordinates & radius slider (with "Use My Current GPS"), late grace period, half-day rules, shift creation, holiday calendar, and SMS OTP provider configuration.

5. **Production Security Guarantee**
   - `NODE_ENV` defaults to **`production`**.
   - **No mocked or bypassed OTPs or camera checks in production mode.** If no SMS provider is configured in production, `/api/auth/otp/send` returns HTTP `503` (`SMS_PROVIDER_NOT_CONFIGURED`).
   - Liveness checks and live 128-D face descriptor matching are strictly enforced server-side.

---

## Quick Start

### Prerequisites
- **Node.js 18+** (zero external `npm install` packages required!)
- Modern browser (Chrome / Edge / Safari / Firefox) over `http://localhost` or **HTTPS** (required by browsers for camera, GPS, and PWA Service Workers).

### 1. Configure Environment
```bash
cp .env.example .env
```
Generate secure secrets:
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```
Configure one real SMS provider in `.env` (or later in Admin → Settings):
- **MSG91** (recommended for India `+91`)
- **Twilio** (international)
- **Fast2SMS** (India)
- **Custom HTTPS Webhook**

### 2. Run the Server
**Production Mode (default):**
```bash
npm start
# or on Windows: double-click start-app.bat
```
**Development Mode (prints random OTPs to server console only when `ALLOW_DEV_OTP_CONSOLE=true`):**
```bash
NODE_ENV=development ALLOW_DEV_OTP_CONSOLE=true node server.js
```

Open `http://localhost:3000`.

### Initial Seeded Directory
| Role | Name | Phone | Employee ID |
| --- | --- | --- | --- |
| Admin / HR | Ananya Sharma | `+919876543210` (or `BOOTSTRAP_ADMIN_PHONE`) | `EMP-1001` |
| Manager | Rohan Kulkarni | `+919876543211` | `EMP-1002` |
| Employee | Priya Nair | `+919876543212` | `EMP-1003` |
| Employee | Arjun Mehta | `+919876543213` | `EMP-1004` |
| Employee | Sneha Reddy | `+919876543214` | `EMP-1005` |
| Employee | Vikram Rao | `+919876543215` | `EMP-1006` |

> **Note:** No seeded account has a bypassed OTP or pre-enrolled face template. Every user authenticates via SMS OTP and enrolls their face live on first sign-in.

---

## Deploying with Docker
```bash
docker build -t pulseattend .
docker run -d -p 3000:3000 --env-file .env -v pulseattend-data:/data pulseattend
```

---

## Biometric Model Loading
The app dynamically loads `@vladmandic/face-api` (`tinyFaceDetector`, `faceLandmark68Net`, `faceRecognitionNet`) from jsDelivr CDN on first camera scan and caches the weights inside the Service Worker for fast repeat check-ins. For fully air-gapped intranets, mirror those files locally and update `FACE_API_CDN` / `MODEL_URI` in `public/js/camera.js`.
