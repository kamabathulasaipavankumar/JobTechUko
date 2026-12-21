import { AlignmentType, Document, LineRuleType, Packer, Paragraph, TextRun } from "docx";
import type { letterForResume } from "@jobtechuko/templates";

export function renderWord(letter: ReturnType<typeof letterForResume>, size = 11) {
  const children = letter.blocks.map(block => {
    return new Paragraph({
      alignment: AlignmentType.LEFT,
      spacing: { before: block.gap * 20, after: 0, line: 276, lineRule: LineRuleType.AUTO },
      children: [new TextRun({
        text: block.kind === "contacts" ? block.text.replaceAll(" ", "\u00a0").replaceAll("|\u00a0", "| ") : block.text,
        font: "Calibri", bold: block.bold, color: "000000",
        size: 2 * (block.kind === "name" ? 18 : block.kind === "subject" ? 11 : size),
      })],
    });
  });
  return Packer.toBuffer(new Document({ sections: [{
    properties: { page: {
      size: { width: 11906, height: 16838 },
      margin: { top: 1080, right: 1080, bottom: 1080, left: 1080 },
    } },
    children,
  }] }));
}
