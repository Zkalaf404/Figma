// Vercel serverless equivalent of server/index.js's /env.js route: serves
// the Supabase URL/anon key as a small script the hosted frontend loads
// before supabaseClient.js. Configure SUPABASE_URL / SUPABASE_ANON_KEY as
// Vercel project environment variables (see SUPABASE_SETUP.md) — this file
// never contains the values itself.
export default function handler(req, res) {
  res.setHeader("Content-Type", "text/javascript; charset=utf-8");
  res
    .status(200)
    .send(
      `window.__SUPABASE_URL__ = ${JSON.stringify(process.env.SUPABASE_URL || "")};\n` +
        `window.__SUPABASE_ANON_KEY__ = ${JSON.stringify(process.env.SUPABASE_ANON_KEY || "")};\n`
    );
}
