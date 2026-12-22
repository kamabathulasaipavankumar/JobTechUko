// @vitest-environment happy-dom
import { createEmptyResume, type Resume } from "@jobtechuko/shared";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useRef } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { BasicsForm } from "./basics-form";
import { InlineEditor } from "./inline-editor";
import { inlineError, insertPlainText, type BasicField } from "./inline-text";
import { SectionRegistryProvider } from "./section-registry";
import { SummaryForm } from "./section-forms/simple-forms";
import { useSectionHandlers } from "./section-forms/section-forms";
import { useAutosave, type SaveResult } from "./use-autosave";
import { useEditorDocument } from "./use-editor-document";

afterEach(cleanup);

it.each([["fullName", 100], ["headline", 120], ["summary", 600]] as const)("validates %s at the schema boundary", (key, max) => {
  expect(inlineError(key, "a".repeat(max))).toBe("");
  expect(inlineError(key, "a".repeat(max + 1))).toContain(String(max));
});

it("rejects a blank name and line breaks outside summary, preserves plain pasted characters", () => {
  expect(inlineError("fullName", "  ")).toBeTruthy();
  expect(inlineError("headline", "a\nb")).toBeTruthy();
  expect(inlineError("summary", "a\nb")).toBe("");
  expect(insertPlainText("abc", 1, 2, "<i>\r\nx")).toEqual({ value: "a<i>\nxc", caret: 6 });
});

const initial = createEmptyResume({ fullName: "Demo Student", email: "student@example.test" });
function Editor({ save, field = "fullName" }: { save: (doc: Resume) => Promise<SaveResult>; field?: BasicField }) {
  const autosave = useAutosave(save, 5);
  const editor = useEditorDocument({initialData: initial, schedule: autosave.schedule});
  const handlers = useSectionHandlers(editor.update, editor.setValidity);
  const pages = useRef<HTMLDivElement>(null);
  const value = field === "summary" ? editor.doc.summary : editor.doc.personal[field];
  return (
    <SectionRegistryProvider value={editor.registry}>
      <div onInputCapture={() => editor.userInput("personal")}>
        <BasicsForm defaultValues={initial.personal} {...handlers.personal} />
      </div>
      <SummaryForm defaultValue="" {...handlers.summary} />
      <div ref={pages}>{value}</div>
      <InlineEditor bridge={editor} field={field} pages={pages} value={value ?? ""} finish={vi.fn()} />
      <output>{autosave.status.kind}</output>
      <button onClick={autosave.retry} disabled={autosave.status.kind !== "error"}>Retry</button>
    </SectionRegistryProvider>
  );
}
const control = () => screen.getByRole("textbox", { name: /on the page/ }) as HTMLTextAreaElement;
const success = async (): Promise<SaveResult> => ({ok: true, savedAt: new Date().toISOString()});

it("syncs both ways, rejects empty names, and retries the same failed save", async () => {
  const save = vi.fn(success).mockResolvedValueOnce({ok:false,error:"Offline"});
  render(<Editor save={save} />);
  const field = screen.getByLabelText(/Full name/) as HTMLInputElement;
  fireEvent.change(control(), {target:{value:""}});
  expect(screen.getByRole("alert").textContent).toContain("Enter your full name");
  expect(save).not.toHaveBeenCalled();
  fireEvent.keyDown(control(), {key:"Escape"});
  expect(field.value).toBe("Demo Student");
  fireEvent.change(control(), {target:{value:"Edited Student"}});
  expect(field.value).toBe("Edited Student");
  const retry = screen.getByText("Retry") as HTMLButtonElement;
  await waitFor(() => expect(retry.disabled).toBe(false));
  fireEvent.click(retry);
  await waitFor(() => expect(save).toHaveBeenCalledTimes(2));
  expect(save.mock.calls[1]).toEqual(save.mock.calls[0]);
  fireEvent.input(field,{target:{value:"Form Student"}});
  expect(control().value).toBe("Form Student");
});

it("keeps IME intermediate text out of the form and records typing immediately after undo once", () => {
  const save = vi.fn(success);
  render(<Editor save={save} field="summary" />);
  const summary = screen.getByLabelText(/Professional summary/) as HTMLTextAreaElement;
  fireEvent.compositionStart(control());
  fireEvent.change(control(), {target:{value:"途"}});
  fireEvent.keyDown(control(), {key:"Enter",ctrlKey:true});
  expect(summary.value).toBe("");
  expect(save).not.toHaveBeenCalled();
  fireEvent.compositionEnd(control(), {target:{value:"途中"}});
  expect(summary.value).toBe("途中");
  const undo = () => fireEvent.keyDown(control(), {key:"z",ctrlKey:true});
  undo();
  expect(summary.value).toBe("");
  fireEvent.change(control(), {target:{value:"New text"}});
  expect(summary.value).toBe("New text");
  undo();
  expect(summary.value).toBe("");
  fireEvent.keyDown(control(), {key:"z",ctrlKey:true,shiftKey:true});
  expect(control().value).toBe("New text");
});

it("pastes and drops only plain text, without truncating invalid input", () => {
  const save = vi.fn(success);
  render(<Editor save={save} field="headline" />);
  const transfer = (plain: string) => ({
    getData: (format: string) => format === "text/plain" ? plain : "<strong>Ignore this</strong>",
  });
  fireEvent.paste(control(), { clipboardData: transfer("Developer") });
  expect(control().value).toBe("Developer");
  control().select();
  fireEvent.drop(control(), { dataTransfer: transfer("a".repeat(121)) });
  expect(control().value).toHaveLength(121);
  expect(screen.getByRole("alert").textContent).toContain("120");
  fireEvent.keyDown(control(), {key:"Escape"});
  expect(control().value).toBe("Developer");
  control().select();
  fireEvent.paste(control(), {clipboardData:transfer("Two\nlines")});
  expect(control().value).toBe("Developer");
  expect(screen.getByRole("alert").textContent).toContain("one line");
});

it("a form keystroke after inline Undo survives the reset echo window", () => {
  render(<Editor save={vi.fn(success)} />);
  const name = screen.getByLabelText(/Full name/) as HTMLInputElement;
  fireEvent.change(control(), {target:{value:"Preview"}});
  fireEvent.keyDown(control(), {key:"z",ctrlKey:true});
  fireEvent.input(name, {target:{value:"Form"}});
  expect(control().value).toBe("Form");
  fireEvent.keyDown(control(), {key:"z",ctrlKey:true});
  expect(name.value).toBe("Demo Student");
});

it("keeps Saving until the newest edit finishes, including typing during a slow save", async () => {
  const complete: ((result: SaveResult) => void)[] = [];
  const save = vi.fn<(doc: Resume) => Promise<SaveResult>>(() => new Promise<SaveResult>(resolve => complete.push(resolve)));
  render(<Editor save={save} />);
  fireEvent.change(control(), {target:{value:"First edit"}});
  await screen.findByText("saving");
  fireEvent.change(control(), {target:{value:"Newest edit"}});
  expect(screen.getByText("saving")).toBeTruthy();
  complete[0]!(await success());
  await waitFor(() => expect(save).toHaveBeenCalledTimes(2));
  expect(save.mock.calls[1]![0].personal.fullName).toBe("Newest edit");
  expect(screen.getByText("saving")).toBeTruthy();
  complete[1]!(await success());
  await screen.findByText("saved");
});
