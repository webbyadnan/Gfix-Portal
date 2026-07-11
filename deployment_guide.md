# 🚀 GFix Portal — Production Deployment Guide

> **Architecture**: Frontend → **Vercel** | Backend (API + Socket.io) → **Render OR Railway**
>
> Vercel's serverless functions cannot keep WebSocket connections alive (they time out in 10s).
> Your app uses Socket.io for real-time chat, notifications, and presence — these MUST run on a persistent server. Render or Railway support this perfectly.

---

## STEP 1A — Option A: Deploy Backend on Render

> Render has a free tier and supports WebSockets. The `render.yaml` file is already in your repo.

### 1. Create a Render Account
Go to [render.com](https://render.com) → Sign up (use GitHub to connect your repo).

### 2. Create a New Web Service
1. Click **New → Web Service**
2. Connect your GitHub repo: `gfixdigital/Gfix-portal`
3. Render will auto-detect `render.yaml` — confirm the settings:
   - **Root Directory**: `server`
   - **Build Command**: `npm install && npm run build && npx prisma generate`
   - **Start Command**: `node dist/index.js`
   - **Region**: Singapore (closest to Pakistan)

### 3. Set Environment Variables
In Render Dashboard → Your Service → **Environment** tab, add:

| Key | Value |
|-----|-------|
| `NODE_ENV` | `production` |
| `PORT` | `10000` |
| `DATABASE_URL` | *(your Neon DB URL)* |
| `DIRECT_URL` | *(same as DATABASE_URL)* |
| `JWT_SECRET` | `change-me-in-production` ← **CHANGE THIS** |
| `CLIENT_URL` | `https://your-app.vercel.app` ← set AFTER Vercel deploy |
| `CORS_ORIGINS` | `https://your-app.vercel.app` ← same as CLIENT_URL |
| `RESEND_API_KEY` | *(your Resend key)* |
| `RESEND_FROM_EMAIL` | `notifications@gfixdigital.com` |
| `IMAGEKIT_PRIVATE_KEY` | *(your ImageKit private key)* |
| `NEXT_PUBLIC_IMAGEKIT_PUBLIC_KEY` | *(your ImageKit public key)* |
| `NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT` | `https://ik.imagekit.io/...` |

### 4. Deploy
Click **Deploy**. Wait ~3 minutes for the first build. Copy your backend URL:
```
https://gfix-portal-server.onrender.com
```

---

## STEP 1B — Option B: Deploy Backend on Railway (Recommended)

> Railway is highly recommended. It has no spin-downs/cold starts, has excellent performance, and easily handles WebSockets.

### 1. Create a Railway Account
Go to [railway.app](https://railway.app) → Sign up with GitHub.

### 2. Create a New Project
1. Click **New Project** → **Deploy from GitHub repo**
2. Select your repository: `gfixdigital/Gfix-portal`
3. **DO NOT DEPLOY YET** (it will try to build the root and fail). Once the service card appears:
   - Click on the service card.
   - Go to the **Settings** tab.
   - Find the **General** section → **Root Directory**.
   - Change it from `/` to `server`.
   - Click **Save**.

### 3. Set Environment Variables
Go to the **Variables** tab of the service and add:

| Key | Value |
|-----|-------|
| `NODE_ENV` | `production` |
| `PORT` | `4000` |
| `DATABASE_URL` | *(your Neon DB URL)* |
| `DIRECT_URL` | *(same as DATABASE_URL)* |
| `JWT_SECRET` | `change-me-in-production` ← **CHANGE THIS** |
| `CLIENT_URL` | `https://your-app.vercel.app` ← set AFTER Vercel deploy |
| `CORS_ORIGINS` | `https://your-app.vercel.app` ← same as CLIENT_URL |
| `RESEND_API_KEY` | *(your Resend key)* |
| `RESEND_FROM_EMAIL` | `notifications@gfixdigital.com` |
| `IMAGEKIT_PRIVATE_KEY` | *(your ImageKit private key)* |
| `NEXT_PUBLIC_IMAGEKIT_PUBLIC_KEY` | *(your ImageKit public key)* |
| `NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT` | `https://ik.imagekit.io/...` |

### 4. Deploy
1. Go to the **Deployments** tab.
2. Click **Redeploy** to build with the new Root Directory and environment variables.
3. Once deployed, go to the **Settings** tab.
4. Under **Environment** → **Networking** → Click **Generate Domain** (or set a custom domain).
5. Copy the generated domain (e.g., `https://gfix-portal-production.up.railway.app`).

> [!IMPORTANT]
> Copy this Railway URL — you need it for Vercel in the next step.

---

## STEP 2 — Deploy the Frontend on Vercel

### 2a. Create a Vercel Account
Go to [vercel.com](https://vercel.com) → Sign up with GitHub.

### 2b. Import the Project
1. Click **Add New → Project**
2. Import `gfixdigital/Gfix-portal`
3. In the project configure screen:
   - Find the **Root Directory** setting.
   - Click **Edit** and select the `client` directory (so Vercel builds the frontend).
   - *Vercel will automatically detect Vite and set the build command to `npm run build` and output directory to `dist`.*

### 2c. Set Environment Variables
In Vercel → Your Project → **Settings → Environment Variables**, add:

| Key | Value |
|-----|-------|
| `VITE_API_URL` | `https://your-backend-url.railway.app` (your Render or Railway URL from Step 1) |

### 2d. Deploy
Click **Deploy**. Your frontend will build successfully and be live at:
```
https://gfix-portal-[random].vercel.app
```

---

## STEP 3 — Connect the Two Together

After both are deployed:

1. Go back to your Backend hosting (Render or Railway) → **Environment Variables** / **Variables**
2. Update `CLIENT_URL` and `CORS_ORIGINS` to your **Vercel URL**:
   ```
   CLIENT_URL = https://gfix-portal-abc123.vercel.app
   CORS_ORIGINS = https://gfix-portal-abc123.vercel.app
   ```
3. Click **Save Changes** / **Redeploy**.

---

## STEP 4 — Custom Domain (Optional)

### For the frontend (Vercel):
Vercel → Project → Settings → Domains → Add `portal.gfixdigital.com`

### For the backend (Render/Railway):
Render/Railway → Service Settings → Custom Domains → Add `api.gfixdigital.com`

Then update `CLIENT_URL`, `CORS_ORIGINS`, and `VITE_API_URL` to use the custom domains.

---

## ✅ Verification Checklist

After deployment, test these:
- [ ] Login works → `https://your-app.vercel.app/login`
- [ ] Backend health → `https://your-backend-url/health` (should return `{"status":"ok"}`)
- [ ] Real-time chat works (WebSocket connection)
- [ ] Notifications appear without page refresh
- [ ] Email notifications arrive (test task creation)
- [ ] File uploads work (ImageKit)

---

## 🔧 Local Development (unchanged)

From the root of the project:
```bash
npm run dev          # starts both client and server
npm run dev:client   # starts only client on :5173
npm run dev:server   # starts only server on :4000
```
