import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import Contact from "./contact/page";
import Privacy from "./privacy/page";
import Terms from "./terms/page";

it.each([Contact, Privacy, Terms])("renders the support address and mail link on page %#", (Page) => {
  const html = renderToStaticMarkup(<Page />);
  expect(html).toContain('href="mailto:jobtechuko.support@gmail.com"');
  expect(html).toContain(">jobtechuko.support@gmail.com<");
  expect(html).not.toContain("not available yet");
});

it("always renders the owner-approved Google disclosure immediately after account collection", () => {
  const approved = readFileSync("../../docs/google-sign-in.md", "utf8")
    .split("\n").find(line => line.startsWith("> Signing in with Google. "))?.slice(2);
  const html = renderToStaticMarkup(<Privacy />);
  const headings = Array.from(html.matchAll(/<h2[^>]*>(.*?)<\/h2>/g), match => match[1]);
  expect(headings.slice(0, 2)).toEqual(["What we collect", "Signing in with Google"]);
  const paragraph = html.split("Signing in with Google</h2>")[1].split("</p>")[0]
    .replace(/<[^>]+>/g, "").replaceAll("&#x27;", "'").trim();
  expect("Signing in with Google. " + paragraph).toBe(approved);
});

it("keeps the Jobs disclosure public even with the rollout disabled", () => {
  const html = renderToStaticMarkup(<Privacy />);
  expect(html).toContain("Jobs you save.");
  expect(html).toContain("Your notes stay out of AI requests.");
  expect(html).toContain("Deleting your account removes your tracker records.");
});

it("Terms states the Free plan's limits without chat, under the current consent version", async () => {
  const { CURRENT_CONSENT_VERSION } = await import("@jobtechuko/shared");
  const html = renderToStaticMarkup(<Terms />);
  expect(html).toContain("The Free plan includes monthly limits for AI features. Limits reset at midnight India time.");
  expect(html.toLowerCase()).not.toContain("chat");
  expect(html).toContain(`version ${CURRENT_CONSENT_VERSION}`);
});

