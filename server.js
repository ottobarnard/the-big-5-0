// The big 5.0 — kleine server zonder dependencies.
// Serveert de pagina uit /public en mailt aanmeldingen via Resend (https://resend.com).
//
// Omgevingsvariabelen (in Railway → Variables):
//   RESEND_API_KEY  verplicht: API-key van je Resend-account
//   MAIL_TO         ontvanger van de aanmeldingen (standaard camilesmeets@gmail.com)
//   MAIL_FROM       afzender (standaard "The big 5.0 <onboarding@resend.dev>")
//   PORT            wordt door Railway zelf gezet

import http from "node:http";
import { readFile } from "node:fs/promises";
import { join, extname, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const PORT = process.env.PORT || 3000;
const MAIL_TO = process.env.MAIL_TO || "camilesmeets@gmail.com";
const MAIL_FROM = process.env.MAIL_FROM || "The big 5.0 <onboarding@resend.dev>";
const RESEND_API_KEY = process.env.RESEND_API_KEY;

const PUBLIC_DIR = join(fileURLToPath(new URL(".", import.meta.url)), "public");
const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
};

function json(res, status, body) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(body));
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

async function readBody(req, limit = 10_000) {
  let data = "";
  for await (const chunk of req) {
    data += chunk;
    if (data.length > limit) throw new Error("too large");
  }
  return data;
}

async function handleAanmelding(req, res) {
  let input;
  try {
    input = JSON.parse(await readBody(req));
  } catch {
    return json(res, 400, { ok: false, error: "Ongeldige aanvraag." });
  }

  // Honeypot: bots vullen dit veld in, mensen niet.
  if (input.website) return json(res, 200, { ok: true });

  const naam = String(input.naam || "").trim().slice(0, 100);
  const aantal = parseInt(input.aantal, 10);
  const email = String(input.email || "").trim().slice(0, 200);
  const slapen = ["Ja", "Nee", "Weet ik nog niet"].includes(input.slapen) ? input.slapen : "";
  const bericht = String(input.bericht || "").trim().slice(0, 2000);

  if (!naam) return json(res, 400, { ok: false, error: "Vul je naam even in." });
  if (!aantal || aantal < 1 || aantal > 50) return json(res, 400, { ok: false, error: "Met hoeveel personen kom je?" });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json(res, 400, { ok: false, error: "Vul een geldig e-mailadres in." });
  if (!slapen) return json(res, 400, { ok: false, error: "Laat even weten of je wilt blijven slapen." });

  // Altijd ook in de Railway-logs, als reservekopie.
  console.log("AANMELDING", JSON.stringify({ naam, aantal, email, slapen, bericht, tijd: new Date().toISOString() }));

  if (!RESEND_API_KEY) {
    console.error("RESEND_API_KEY ontbreekt: aanmelding niet gemaild.");
    return json(res, 500, { ok: false, error: "De mailinstelling op de server ontbreekt nog." });
  }

  const rows = [
    ["Naam", naam],
    ["Aantal personen", aantal],
    ["E-mail", email],
    ["Blijven slapen", slapen],
    ["Bericht", bericht || "-"],
  ];
  const html =
    `<h2>Nieuwe aanmelding voor The big 5.0</h2><table cellpadding="6" style="border-collapse:collapse">` +
    rows.map(([k, v]) => `<tr><td style="border:1px solid #ddd"><b>${k}</b></td><td style="border:1px solid #ddd">${escapeHtml(v)}</td></tr>`).join("") +
    `</table>`;
  const text = rows.map(([k, v]) => `${k}: ${v}`).join("\n");

  try {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: MAIL_FROM,
        to: [MAIL_TO],
        reply_to: email,
        subject: `Aanmelding The big 5.0: ${naam} (${aantal})`,
        html,
        text,
      }),
    });
    if (!r.ok) {
      console.error("Resend-fout", r.status, await r.text());
      return json(res, 502, { ok: false, error: "De mail kon niet worden verstuurd." });
    }
  } catch (err) {
    console.error("Resend onbereikbaar", err);
    return json(res, 502, { ok: false, error: "De mailservice is niet bereikbaar." });
  }

  return json(res, 200, { ok: true });
}

async function serveStatic(req, res) {
  let path = decodeURIComponent(new URL(req.url, "http://x").pathname);
  if (path.endsWith("/")) path += "index.html";
  const file = normalize(join(PUBLIC_DIR, path));
  if (!file.startsWith(PUBLIC_DIR)) {
    res.writeHead(403).end();
    return;
  }
  try {
    const data = await readFile(file);
    const type = TYPES[extname(file).toLowerCase()] || "application/octet-stream";
    const cache = type.startsWith("image/") ? "public, max-age=86400" : "no-cache";
    res.writeHead(200, { "Content-Type": type, "Cache-Control": cache });
    res.end(req.method === "HEAD" ? undefined : data);
  } catch {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" }).end("Niet gevonden");
  }
}

http
  .createServer((req, res) => {
    if (req.method === "POST" && req.url === "/api/aanmelding") return handleAanmelding(req, res);
    if (req.method === "GET" && req.url === "/health") return json(res, 200, { ok: true });
    if (req.method === "GET" || req.method === "HEAD") return serveStatic(req, res);
    res.writeHead(405).end();
  })
  .listen(PORT, () => console.log(`The big 5.0 draait op poort ${PORT}`));
