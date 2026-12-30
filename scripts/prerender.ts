/**
 * Static prerender for GitHub Pages deployment.
 *
 * The control plane renders deterministic HTML from static sample data, so we
 * snapshot every route to a flat set of .html files (plus JSON for the API
 * surface) under ./site. Absolute nav links are rewritten to relative .html
 * links so the build works identically on the github.io project URL and on a
 * custom domain root.
 *
 * Deploy infra (Claude Code / Platform-SRE lane) — does not modify src/.
 */
import { copyFileSync, existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import {
  renderClauseLane,
  renderDocs,
  renderObligationGraph,
  renderOverview,
  renderReviewPosture,
  renderVerification
} from "../src/services/render";
import {
  clauseLane,
  obligationGraph,
  payload,
  reviewPosture,
  summary,
  verification
} from "../src/services/contractClauseService";

const OUT = join(process.cwd(), "site");
const SITE = "https://clauses.kineticgain.com";

const pages: Record<string, string> = {
  "index.html": renderOverview(),
  "clause-lane.html": renderClauseLane(),
  "obligation-graph.html": renderObligationGraph(),
  "review-posture.html": renderReviewPosture(),
  "verification.html": renderVerification(),
  "docs.html": renderDocs()
};

// Rewrite server-absolute nav hrefs to flat relative links (host-agnostic).
const linkMap: Array<[string, string]> = [
  ['href="/"', 'href="index.html"'],
  ['href="/clause-lane"', 'href="clause-lane.html"'],
  ['href="/obligation-graph"', 'href="obligation-graph.html"'],
  ['href="/review-posture"', 'href="review-posture.html"'],
  ['href="/verification"', 'href="verification.html"'],
  ['href="/docs"', 'href="docs.html"']
];

function relativize(html: string): string {
  return linkMap.reduce((acc, [from, to]) => acc.split(from).join(to), html);
}

const api: Record<string, unknown> = {
  "api/dashboard/summary.json": summary(),
  "api/clause-lane.json": clauseLane(),
  "api/obligation-graph.json": obligationGraph(),
  "api/review-posture.json": reviewPosture(),
  "api/verification.json": verification(),
  "api/sample.json": payload()
};

rmSync(OUT, { recursive: true, force: true });
mkdirSync(join(OUT, "api", "dashboard"), { recursive: true });

for (const [file, html] of Object.entries(pages)) {
  const url = `${SITE}/${file === "index.html" ? "" : file}`;
  const page = relativize(html)
    .replace(`rel="canonical" href="${SITE}/"`, `rel="canonical" href="${url}"`)
    .replace(`property="og:url" content="${SITE}/"`, `property="og:url" content="${url}"`);
  writeFileSync(join(OUT, file), page, "utf8");
}
writeFileSync(join(OUT, "robots.txt"), `User-agent: *\nAllow: /\nSitemap: ${SITE}/sitemap.xml\n`, "utf8");
const locs = Object.keys(pages)
  .map((file) => `  <url><loc>${SITE}/${file === "index.html" ? "" : file}</loc></url>`)
  .join("\n");
writeFileSync(
  join(OUT, "sitemap.xml"),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${locs}\n</urlset>\n`,
  "utf8"
);
for (const [file, data] of Object.entries(api)) {
  writeFileSync(join(OUT, file), `${JSON.stringify(data, null, 2)}\n`, "utf8");
}
writeFileSync(join(OUT, ".nojekyll"), "");

const cnameSrc = join(process.cwd(), "CNAME");
if (existsSync(cnameSrc)) {
  copyFileSync(cnameSrc, join(OUT, "CNAME"));
}

console.log(
  `prerendered ${Object.keys(pages).length} pages + ${Object.keys(api).length} api files -> site/`
);
