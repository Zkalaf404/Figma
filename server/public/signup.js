import { signUpWithPassword, signInWithOAuth, getSession } from "/auth.js";

const form = document.getElementById("signup-form");
const submitBtn = document.getElementById("submit-btn");
const btnLabel = submitBtn.querySelector(".btn-label");
const spinner = submitBtn.querySelector(".spinner");
const errorBox = document.getElementById("auth-error");
const successBox = document.getElementById("auth-success");
const googleBtn = document.getElementById("google-btn");
const facebookBtn = document.getElementById("facebook-btn");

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
  btnLabel.textContent = isLoading ? "Creating account..." : "Create account";
}

getSession()
  .then((session) => {
    if (session) window.location.href = redirectTarget();
  })
  .catch(() => {});

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  showError("");
  successBox.hidden = true;
  setLoading(true);
  try {
    const data = await signUpWithPassword(
      document.getElementById("email").value.trim(),
      document.getElementById("password").value
    );
    if (data.session) {
      // Email confirmation disabled in the Supabase project -> signed in immediately.
      window.location.href = redirectTarget();
      return;
    }
    successBox.textContent = "Account created — check your email to confirm, then sign in.";
    successBox.hidden = false;
    form.reset();
  } catch (err) {
    showError(err.message || "Could not create account.");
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
