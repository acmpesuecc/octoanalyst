import { createClient } from "@supabase/supabase-js";
import "dotenv/config";

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL) {
  console.warn("[supabase] SUPABASE_URL is not set. Backend DB routes will fail.");
}

// Public client (rarely used on server)
export const supabase = createClient(SUPABASE_URL || "", SUPABASE_ANON_KEY || "");

// Admin client for server-side operations (service role key has elevated privileges)
export const supabaseAdmin = createClient(
  SUPABASE_URL || "",
  SUPABASE_SERVICE_ROLE_KEY || "",
  {
    auth: { persistSession: false },
  }
);

// Helper to verify a bearer JWT and return user info
export async function getUserFromToken(token) {
  if (!token) return { user: null, error: new Error("Missing token") };
  try {
    const { data, error } = await supabaseAdmin.auth.getUser(token);
    if (error) return { user: null, error };
    return { user: data.user, error: null };
  } catch (err) {
    return { user: null, error: err };
  }
}
