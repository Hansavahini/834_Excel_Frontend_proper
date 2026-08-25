# Frontend — 834 Conversion Portal

React 19, Vite, plain CSS. No component library; everything is styled from
`src/index.css`.

```bash
npm install
npm run dev      # http://localhost:5173
npm run build
npm run preview
npm run lint
```

The dev server proxies `/api` and `/media` to `http://127.0.0.1:8000`. Set
`VITE_BACKEND_URL` in a `.env` to point somewhere else. Both origins must appear
in the backend's `FRONTEND_ORIGINS` for the session cookie to survive.

## Screens

`Login` — Admin and Client tabs. The tab is a hint, not a grant; the role comes
back from the server.

`ConversionDashboard` — upload, map columns, convert, download.

`ArchiveHistory` — previous runs.

`MemberSearch` — one member by SSN or member id, with their full file and
eligibility history.

`MemberInfo` — admin only, at `/info`. The roster for one 834 file date with
presence resolved per member. See the root README for why "In this 834" and
"Status" are separate columns.

## Auth

`context/AuthContext.jsx` holds the session. It calls `/api/users/csrf/` before
the first unsafe request, `/api/users/login/`, and `/api/users/me/` on mount so a
browser refresh does not drop you. Only the client display name is kept in local
storage; the identity itself is whatever the server says on `me/`.

`isAdmin` gates the Info nav item and the `/info` route. That is a convenience.
The backend enforces the same rule with `IsAdminUser`, which is the actual
control.
