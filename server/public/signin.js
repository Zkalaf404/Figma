import { signInWithPassword, signInWithOAuth, getSession } from "/auth.js";
import { getSupabaseClient } from "/supabaseClient.js";

const form = document.getElementById("signin-form");
const submitBtn = document.getElementById("submit-btn");
const btnLabel = submitBtn.querySelector(".btn-label");
const spinner = submitBtn.querySelector(".spinner");
const errorBox = document.getElementById("auth-error");
const googleBtn = document.getElementById("google-btn");
const facebookBtn = document.getElementById("facebook-btn");
const forgotLink = document.getElementById("forgot-link");

function redirectTarget() {
  return new URLSearchParams(window.location.search).get("redirect") || "/dashboard.html";
}

function showError(message) {
  errorBox.textContent = message;
  errorBox.hidden = !message;
}

function setLoading(isLoading) {
  submitBtn.disabled = isLoading;
  spinner.hidden = !isLoading;
  btnLabel.textContent = isLoading ? "Signing in..." : "Sign in";
}

// If already signed in, skip the form entirely. Swallow errors here (e.g.
// Supabase not configured yet) — the form's own submit handler below will
// surface that same error clearly once the user tries to sign in.
getSession()
  .then((session) => {
    if (session) window.location.href = redirectTarget();
  })
  .catch(() => {});

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  showError("");
  setLoading(true);
  try {
    await signInWithPassword(
      document.getElementById("email").value.trim(),
      document.getElementById("password").value
    );
    window.location.href = redirectTarget();
  } catch (err) {
    showError(err.message || "Could not sign in.");
  } finally {
    setLoading(false);
  }
});

googleBtn.addEventListener("click", async () => {
  try {
    await signInWithOAuth("google");
  } catch (err) {
    showError(err.message || "Google sign-in failed.");
  }
});

facebookBtn.addEventListener("click", async () => {
  try {
    await signInWithOAuth("facebook");
  } catch (err) {
    showError(err.message || "Facebook sign-in failed.");
  }
});

forgotLink.addEventListener("click", async (e) => {
  e.preventDefault();
  const email = document.getElementById("email").value.trim();
  if (!email) {
    showError("Enter your email above first, then click Forgot?.");
    return;
  }
  try {
    const supabase = getSupabaseClient();
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: window.location.origin + "/signin.html",
    });
    if (error) throw error;
    showError("Password reset email sent — check your inbox.");
  } catch (err) {
    showError(err.message || "Could not send reset email.");
  }
});
