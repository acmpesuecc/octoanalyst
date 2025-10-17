Supabase + Google Auth + DB setup

1) Create a Supabase project
- Note the Project URL and anon key (Settings -> API)
- Generate a Service Role key (copy from the same page)

2) Enable Google OAuth
- Settings -> Authentication -> Providers -> Google -> Enable
- Add redirect URL: http://localhost:5173 (and your production URL later)

3) Run SQL to create tables and policies
- Open SQL Editor and paste `backend/supabase_schema.sql`, run it

4) Configure environment variables
- backend/.env
  SUPABASE_URL=...
  SUPABASE_ANON_KEY=...
  SUPABASE_SERVICE_ROLE_KEY=...
  FRONTEND_ORIGIN=http://localhost:5173

- frontend/.env
  VITE_SUPABASE_URL=...
  VITE_SUPABASE_ANON_KEY=...
  VITE_BACKEND_URL=http://localhost:3000

5) Run apps
- Backend: npm i && npm run dev in backend/
- Frontend: npm i && npm run dev in frontend/
