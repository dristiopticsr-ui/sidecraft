import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const siteRoot = path.join(repoRoot, "SIDECRAFT_Starter_Package");
const sitemapPath = path.join(siteRoot, "sitemap.xml");
const robotsPath = path.join(siteRoot, "robots.txt");
const redirectsPath = path.join(siteRoot, "_redirects");

const expectedPaths = [
  "/",
  "/about",
  "/agent",
  "/ai",
  "/creative-tools",
  "/creator",
  "/creator-growth-lab",
  "/explore",
  "/flow",
  "/games/",
  "/games/blox/",
  "/host",
  "/image-studio",
  "/labs",
  "/make",
  "/paper-ai",
  "/paras-sanjay-dhamanse.html",
  "/projects",
  "/tools",
  "/tools/gst-calculator",
  "/tools/image-compressor",
  "/tools/passport-photo",
  "/tools/pdf-toolkit",
  "/tools/photo-to-excel",
  "/tools/photo-to-pdf",
  "/tools/qr-code-generator",
  "/tools/smart-compare",
  "/tools/upi-qr-poster",
  "/tools/youtube-metadata-helper",
  "/unmess-ai",
  "/useful-links",
  "/voice",
  "/xray"
];
const forbiddenPaths = ["/login", "/register", "/admin", "/profile", "/vault", "/portfolio", "/work-os", "/compare"];

function fail(message) {
  console.error("BREVIMO SEO assets check failed: " + message);
  process.exitCode = 1;
}

const xml = fs.readFileSync(sitemapPath, "utf8");
const robots = fs.readFileSync(robotsPath, "utf8");
const redirects = fs.readFileSync(redirectsPath, "utf8");

if (!xml.trimStart().startsWith('<?xml version="1.0" encoding="UTF-8"?>')) fail("Sitemap XML declaration is missing.");
if (!xml.includes('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">') || !xml.includes("</urlset>")) {
  fail("Sitemap urlset root is missing or incomplete.");
}

const paths = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => {
  try {
    const url = new URL(match[1]);
    if (url.origin !== "https://brevimo.devs.li") fail("Non-canonical sitemap origin: " + url.origin);
    if (url.search || url.hash) fail("Sitemap URL must not include a query or fragment: " + url.href);
    return url.pathname;
  } catch {
    fail("Invalid sitemap URL: " + match[1]);
    return "";
  }
});

if (paths.length !== expectedPaths.length) fail("Sitemap URL count differs from the checked route inventory.");
if (new Set(paths).size !== paths.length) fail("Duplicate sitemap URLs found.");
for (const route of expectedPaths) {
  if (!paths.includes(route)) fail("Missing public route from sitemap: " + route);
}
for (const route of paths) {
  if (forbiddenPaths.includes(route)) fail("Private, noindex or duplicate route must not appear in sitemap: " + route);
  let relative = route === "/" ? "index.html" : route.endsWith(".html") ? route.slice(1) : route.replace(/\/$/, "") + ".html";
  if (route === "/games/") relative = "games/index.html";
  if (route === "/games/blox/") relative = "games/blox/index.html";
  const filePath = path.join(siteRoot, relative);
  if (!fs.existsSync(filePath)) {
    fail("Sitemap route has no corresponding static HTML page: " + route + " (" + relative + ")");
    continue;
  }
  const html = fs.readFileSync(filePath, "utf8");
  const canonical = html.match(/<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']+)/i)
    || html.match(/<link[^>]+href=["']([^"']+)["'][^>]+rel=["']canonical["']/i);
  const expectedCanonical = "https://brevimo.devs.li" + route;
  if (!canonical || canonical[1] !== expectedCanonical) {
    fail("Canonical mismatch for " + route + "; expected " + expectedCanonical);
  }
  const robotsTag = html.match(/<meta[^>]+name=["']robots["'][^>]+content=["']([^"']+)/i);
  if (robotsTag && /noindex/i.test(robotsTag[1])) fail("Noindex page appears in sitemap: " + route);
}

for (const route of forbiddenPaths) {
  if (paths.includes(route)) fail("Forbidden route is listed: " + route);
}
if (!robots.includes("Sitemap: https://brevimo.devs.li/sitemap.xml")) fail("robots.txt does not point to the canonical sitemap.");
if (!robots.includes("Disallow: /api/")) fail("robots.txt must disallow API routes from crawling.");
if (!/^\/compare\s+\/tools\/smart-compare\s+301\s*$/m.test(redirects)) {
  fail("Legacy /compare route must permanently redirect to /tools/smart-compare.");
}

if (process.exitCode) process.exit(1);
console.log("BREVIMO SEO assets check passed: " + paths.length + " canonical, public, indexable URLs validated.");
