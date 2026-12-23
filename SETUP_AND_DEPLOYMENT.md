# Fankeenna Film Festival — Setup, Security & Deployment Guide

## 1. Architecture Overview

- **Frontend**: React 19, TypeScript, Tailwind CSS v4, Lucide Icons, Recharts, Motion
- **Backend & Database**:
  - **Firebase Authentication** (Google Sign-In for administrators)
  - **Cloud Firestore** (`ai-studio-6f58d68a-808c-492f-a351-4ba51d84f400` in project `civil-apricot-fgt36`)
  - **Firebase Storage** (`storage.rules`) with automatic Express server upload fallback (`/api/posters/upload`)
  - **Express Server (`server.ts`)**: Cryptographically secure server-side random winner draw (`POST /api/winners/draw` using `crypto.randomInt`) and Firebase ID token verification.
  - **Optional Firebase Cloud Functions (`functions/src/index.ts`)**: Included if you later upgrade to Firebase Blaze and deploy directly to Cloud Functions.

## 2. Public vs. Private Separation

- **Public Website (`/`, `/schedule`, `/films`, `/rate`, `/winners`)**:
  - Public navigation displays ONLY: `Home`, `Schedule`, `Films`, `Rate Films`.
  - No admin links, analytics, participant codes, or vote statistics are exposed publicly.
  - Future Thursday films are hidden at the Firestore security-rule level (`published == true && sessionActive == true`).
- **Private Admin Area (`/admin/login`, `/admin/dashboard`)**:
  - Protected by verified Google Sign-In + Firestore `isAdmin()` security rules.
  - Primary bootstrapped super admin: `ekranahmet63@gmail.com`.
  - Additional co-administrators can be added from **Settings -> Authorized Administrators** using their Firebase Auth UID.

## 3. Billing & Free-Tier Guidance

- **Current AI Studio / Spark Runtime**: Firestore, Firebase Authentication, and the Node/Express CSPRNG draw API run on the free tier with **no paid services required**.
- **Services Requiring Billing (Optional)**:
  - Deploying `functions/src/index.ts` directly to **Firebase Cloud Functions** requires upgrading your Firebase project to the **Blaze (pay-as-you-go)** plan. You do **not** need to enable Blaze while running this Node/Express + Firestore application.

## 4. Local Development & Testing

```bash
npm install
npm run lint
npm run build
npm run dev
```

### Verification Checklist
1. Visit `/` — confirm the real Fankeenna venue photo, logo, schedule overview, and public-only navigation (`Home`, `Schedule`, `Films`, `Rate Films`).
2. Navigate directly to `/admin/login` and sign in with `ekranahmet63@gmail.com`.
3. In **Films**, add up to 3 films for Thursday 1 (`thursday-1`), upload posters, and mark them **Published**.
4. In **Screenings**, click **Activate Thursday** for Thursday 1, then **Open Voting**.
5. In **Participants**, add attendees individually, bulk-generate codes, or import a CSV (`name,code`).
6. Open `/films` and `/rate` in an incognito window: verify only Thursday 1's published films appear, verify a participant code, submit 1–5 star ratings, and confirm duplicate votes are blocked and scores are hidden post-submission.
7. Return to `/admin/dashboard -> Rating Analytics` to view private Recharts graphs and rankings.
8. In **Screenings**, click **Close Voting** on Thursday 1, then go to **Winners & Draw -> DRAW RANDOM WINNER**, trigger the reveal animation, and toggle **Publish Winner Publicly**.

## 5. Exporting & Publishing

- **AI Studio Publishing**: Build succeeds via `npm run build` and starts via `npm run start` (`node server.ts`).
- **GitHub Export / Self-Hosting**: Ensure `firebase-applet-config.json` and `firestore.rules` are included. Run `npm run build && NODE_ENV=production npm start` on Port 3000 (or `PORT` env var).
