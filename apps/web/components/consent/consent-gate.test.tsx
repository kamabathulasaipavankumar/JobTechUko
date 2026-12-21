// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import { requestConsent } from "./request-consent";

const enabled = vi.fn(() => false);
vi.mock("next/headers", () => ({ headers: async () => new Headers({ host: "app.example.test" }) }));
vi.mock("@/lib/google-auth", () => ({ googleEnabled: enabled }));
const state = vi.fn();
const agree = vi.fn();
const refresh = vi.fn();
vi.mock("@/lib/consent", () => ({ consentGateState: state }));
vi.mock("@/app/(app)/consent-actions", () => ({ acceptConsent: agree }));
vi.mock("@/app/(auth)/actions", () => ({ logout: vi.fn() }));
vi.mock("@/app/(app)/delete-account", () => ({ deleteAccount: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

const { ConsentGate } = await import("./consent-gate");
const user = { id: "student", email: "student@example.test" };
afterEach(() => { cleanup(); vi.clearAllMocks(); });

it.each(["needed", "unavailable"])("omits protected children from server HTML when %s", async status => {
  state.mockResolvedValue({ state: status, user });
  const Private = vi.fn(() => <main>Private resume</main>);
  const html = renderToStaticMarkup(await ConsentGate({ children: <Private /> }));
  expect(html).not.toContain("Private resume");
  expect(Private).not.toHaveBeenCalled();
});

it("offers only retry and logout when the profile cannot be read", async () => {
  state.mockResolvedValue({ state: "unavailable", user });
  render(await ConsentGate({}));
  const dialog = within(await screen.findByRole("alertdialog"));
  expect(dialog.getAllByRole("button").map(el => el.textContent)).toEqual(["Log out", "Retry"]);
  fireEvent.click(dialog.getByRole("button", { name: "Retry" }));
  expect(refresh).toHaveBeenCalledOnce();
});

it("keeps the gate until the server confirms acceptance and allows retry", async () => {
  state.mockResolvedValue({ state: "needed", user });
  agree.mockResolvedValueOnce({ ok: false, error: "Couldn’t save." }).mockResolvedValueOnce({ ok: true });
  const view = render(await ConsentGate({ children: <main>Private resume</main> }));
  fireEvent.click(await screen.findByRole("button", { name: "I agree" }));
  expect((await screen.findByRole("alert")).textContent).toBe("Couldn’t save.");
  const retry = await screen.findByRole("button", { name: "Retry" });
  await act(async () => { fireEvent.click(retry); });
  expect(agree).toHaveBeenCalledTimes(2);
  expect(screen.queryByText("Private resume")).toBeNull();
  state.mockResolvedValue({ state: "given", user });
  view.rerender(await ConsentGate({ children: <main>Private resume</main> }));
  expect(screen.getByText("Private resume")).toBeTruthy();
  act(() => { requestConsent("consent_required"); });
  expect(refresh).toHaveBeenCalledOnce();
  expect(await screen.findByRole("alertdialog")).toBeTruthy();
});

it.each([true, false])("shows the optional sign-in explanation on deletion when enabled=%s", async active => {
  enabled.mockReturnValueOnce(active);
  state.mockResolvedValue({ state: "needed", user });
  render(await ConsentGate({}));
  expect(enabled).toHaveBeenCalledWith("app.example.test");
  fireEvent.click(await screen.findByRole("button", { name: "Delete account" }));
  const dialog = await screen.findByRole("alertdialog", { name: "Delete account?" });
  expect(dialog.textContent).toContain("You cannot undo this.");
  expect(dialog.textContent?.includes("Your Google account is not affected.")).toBe(active);
  expect(dialog.textContent?.includes("however you sign in, with email or Google.")).toBe(active);
});
