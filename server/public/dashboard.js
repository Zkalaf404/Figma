import { requireSession, signOut } from "/auth.js";
import { getSupabaseClient } from "/supabaseClient.js";

let session;
try {
  session = await requireSession();
} catch (err) {
  // Supabase isn't configured yet (see SUPABASE_SETUP.md) — show that clearly
  // instead of silently leaving the extractor form's handlers unregistered.
  document.querySelector("main.card").innerHTML =
    '<header><h1>Configuration needed</h1><p class="subtitle"></p></header>';
  document.querySelector(".subtitle").textContent = err.message || "Supabase is not configured.";
  throw err;
}
if (!session) {
  // requireSession() is already redirecting to /signin.html; stop here so
  // the rest of this module doesn't wire up a page that's about to navigate away.
  throw new Error("Redirecting to sign-in.");
}

document.getElementById("user-email").textContent = session.user.email || session.user.id;
document.getElementById("signout-btn").addEventListener("click", signOut);

const form = document.getElementById("extract-form");
const submitBtn = document.getElementById("submit-btn");
const btnLabel = submitBtn.querySelector(".btn-label");
const spinner = submitBtn.querySelector(".spinner");

const resultSection = document.getElementById("result");
const resultSuccess = document.getElementById("result-success");
const resultError = document.getElementById("result-error");
const resultCount = document.getElementById("result-count");
const resultSize = document.getElementById("result-size");
const downloadBtn = document.getElementById("download-btn");

let lastLayers = null;
let lastUrl = null;

function countNodes(nodes) {
  if (!Array.isArray(nodes)) return 0;
  let total = 0;
  for (const node of nodes) {
    total += 1;
    if (node && Array.isArray(node.children)) {
      total += countNodes(node.children);
    }
  }
  return total;
}

function setLoading(isLoading) {
  submitBtn.disabled = isLoading;
  spinner.hidden = !isLoading;
  btnLabel.textContent = isLoading ? "Extracting..." : "Extract layers";
}

// Best-effort usage log — a failure here must never block the user from
// seeing their extraction result, so errors are swallowed (and logged).
async function logExtraction(url, nodeCount) {
  if (!session) return;
  try {
    const supabase = getSupabaseClient();
    await supabase
      .from("extractions")
      .insert({ user_id: session.user.id, url, node_count: nodeCount });
  } catch (err) {
    console.warn("Could not log extraction to Supabase:", err);
  }
}

function showResult({ success, layers, error }) {
  resultSection.hidden = false;
  resultSuccess.hidden = !success;
  resultError.hidden = success;

  if (success) {
    lastLayers = layers;
    const json = JSON.stringify(layers, null, 2);
    const nodeCount = countNodes(layers);
    resultCount.textContent = `${nodeCount}`;
    resultSize.textContent = `${(json.length / 1024).toFixed(1)} KB`;
    logExtraction(lastUrl, nodeCount);
  } else {
    resultError.textContent = error || "Something went wrong.";
  }
}

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  setLoading(true);
  resultSection.hidden = true;

  const payload = {
    url: document.getElementById("url").value.trim(),
    width: Number(document.getElementById("width").value) || 1440,
    height: Number(document.getElementById("height").value) || 900,
    wait: Number(document.getElementById("wait").value) || 0,
    selector: document.getElementById("selector").value.trim() || "body",
  };
  lastUrl = payload.url;

  const cookiesRaw = document.getElementById("cookies").value.trim();
  if (cookiesRaw) {
    try {
      const parsed = JSON.parse(cookiesRaw);
      if (!Array.isArray(parsed)) throw new Error("Cookies must be a JSON array.");
      payload.cookies = parsed;
    } catch (err) {
      showResult({ success: false, error: "Invalid cookies JSON: " + err.message });
      setLoading(false);
      return;
    }
  }

  try {
    const res = await fetch("/api/extract", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok || data.error) {
      showResult({ success: false, error: data.error });
    } else {
      showResult(data);
    }
  } catch (err) {
    showResult({ success: false, error: err.message });
  } finally {
    setLoading(false);
  }
});

downloadBtn.addEventListener("click", () => {
  if (!lastLayers) return;
  const blob = new Blob([JSON.stringify(lastLayers, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "layers.json";
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
});
