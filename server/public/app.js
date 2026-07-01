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

const logDetails = document.getElementById("log-details");
const logEl = document.getElementById("log");

let lastLayers = null;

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

function showResult({ success, layers, error, log }) {
  resultSection.hidden = false;
  resultSuccess.hidden = !success;
  resultError.hidden = success;

  if (success) {
    lastLayers = layers;
    const json = JSON.stringify(layers, null, 2);
    resultCount.textContent = `${countNodes(layers)}`;
    resultSize.textContent = `${(json.length / 1024).toFixed(1)} KB`;
  } else {
    resultError.textContent = error || "Something went wrong.";
  }

  if (log) {
    logDetails.hidden = false;
    logEl.textContent = log;
  }
}

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  setLoading(true);
  resultSection.hidden = true;
  logDetails.hidden = true;

  const payload = {
    url: document.getElementById("url").value.trim(),
    width: Number(document.getElementById("width").value) || 1440,
    height: Number(document.getElementById("height").value) || 900,
    wait: Number(document.getElementById("wait").value) || 0,
    selector: document.getElementById("selector").value.trim() || "body",
  };

  try {
    const res = await fetch("/api/extract", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok || data.error) {
      showResult({ success: false, error: data.error, log: data.log });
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
