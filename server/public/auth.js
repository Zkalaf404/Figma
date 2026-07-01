// Shared auth helpers built on top of the Supabase client (supabaseClient.js).
// Used by signin.html, signup.html, dashboard.js, and index.html's nav.
import { getSupabaseClient } from "/supabaseClient.js";

export async function getSession() {
  const supabase = getSupabaseClient();
  const {
    data: { session },
  } = await supabase.auth.getSession();
  return session;
}

export async function signUpWithPassword(email, password) {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.auth.signUp({ email, password });
  if (error) throw error;
  return data;
}

export async function signInWithPassword(email, password) {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return data;
}

// provider: "google" | "facebook"
export async function signInWithOAuth(provider) {
  const supabase = getSupabaseClient();
  const redirectParam = new URLSearchParams(window.location.search).get("redirect");
  const redirectTo = window.location.origin + (redirectParam || "/dashboard.html");
  const { error } = await supabase.auth.signInWithOAuth({ provider, options: { redirectTo } });
  if (error) throw error;
}

export async function signOut() {
  const supabase = getSupabaseClient();
  await supabase.auth.signOut();
  window.location.href = "/index.html";
}

// Call at the top of any page that requires a signed-in user. Redirects to
// sign-in (preserving the current page as ?redirect=) if there's no session.
// Returns the session so callers can read session.user.
export async function requireSession() {
  const session = await getSession();
  if (!session) {
    const here = window.location.pathname;
    window.location.href = "/signin.html?redirect=" + encodeURIComponent(here);
    return null;
  }
  return session;
}
