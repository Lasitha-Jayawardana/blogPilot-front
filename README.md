# BlogPilot — Frontend

React + Vite app. The backend must be running first — see `../backend/README.md`.

## Requirements

- Node.js **20+**
- **pnpm** — install with `npm install -g pnpm`

## 1. Install

```bash
cd frontend
pnpm install
```

## 2. Run

```bash
pnpm dev
```

The app is now at **http://localhost:5174**. It proxies `/api/*` to the backend at `http://localhost:8000`.

To point at a different backend port, create `frontend/.env`:

```env
VITE_API_URL=http://localhost:8001
```

## Scripts

| Command | What it does |
|---|---|
| `pnpm dev` | Dev server on `:5174` |
| `pnpm build` | Type-check + production build to `dist/` |
| `pnpm preview` | Serve the built `dist/` locally |
| `pnpm lint` | Run ESLint |

## Troubleshooting

- **API calls fail / CORS errors** — the backend isn't running. Check `http://localhost:8000/docs`.
- **`pnpm: command not found`** — `npm install -g pnpm`.
- **Port 5174 in use** — Vite picks the next free port; update the GitHub/Google OAuth callback URLs to match.
