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
