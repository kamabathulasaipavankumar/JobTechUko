// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { BasicsForm } from "./basics-form";
import { createSectionRegistry, SectionRegistryProvider } from "./section-registry";

afterEach(cleanup);

it("keeps the imported phone on blur, validates the canonical value and accepts a replacement", () => {
  const registry = createSectionRegistry();
  const personal = { fullName: "Demo Student", phone: "+919876543210", email: "student@example.com", links: [] };
  render(
    <SectionRegistryProvider value={registry}>
      <BasicsForm defaultValues={personal} originalPhone="+91-9876543210" onValidChange={vi.fn()} onValidityChange={vi.fn()} />
    </SectionRegistryProvider>,
  );
  const input = screen.getByRole("textbox", { name: /Phone/ }) as HTMLInputElement;
  fireEvent.blur(input);
  expect(input.value).toBe("+91-9876543210");
  expect(registry.get("personal")!.read()).toEqual({ valid: true, value: personal });
  fireEvent.change(input, { target: { value: "87654 32109" } });
  fireEvent.blur(input);
  expect(registry.get("personal")!.read()).toMatchObject({ valid: true, value: { phone: "+918765432109" } });
  act(() => registry.get("personal")!.reset(personal));
  expect(input.value).toBe("+91-9876543210");
});
