// Creates the shared Supabase client used by auth.js and dashboard.js.
// Loaded as an ES module so the browser can import @supabase/supabase-js
// straight from a CDN — no bundler needed, matching the rest of this
// project's zero-build-step frontend.
//
// SUPABASE_URL / SUPABASE_ANON_KEY are injected at request time by the
// server (see server/index.js's /env.js route, or api/env.js on Vercel),
// not hardcoded here, so the same static files work across environments
// without a secret ever being committed to git.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

let client = null;

export function getSupabaseClient() {
  if (client) return client;

  const url = window.__SUPABASE_URL__;
  const anonKey = window.__SUPABASE_ANON_KEY__;

  if (!url || !anonKey) {
    throw new Error(
      "Supabase is not configured. Set SUPABASE_URL and SUPABASE_ANON_KEY " +
        "(see SUPABASE_SETUP.md) and restart the server."
    );
  }

  client = createClient(url, anonKey);
  return client;
}
