"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUpRight, FileText, Pencil, Sparkles } from "lucide-react";
import { BrandLogo } from "@/components/brand/brand-logo";
import {
  AppDialog, AppDialogBody, AppDialogFooter, AppDialogHeader, DialogDescription, DialogTitle,
} from "@/components/ui/app-dialog";
import editor from "./editor.png";
import "./lab.css";

const directions = ["Editorial", "Bright", "Product"] as const;
type Direction = typeof directions[number];

function Samples({ direction }: { direction: Direction }) {
  const samples = useRef<HTMLElement>(null);
  const [title, setTitle] = useState("Graduate developer");
  const [draft, setDraft] = useState(title);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const node = samples.current;
    if (!node || !window.IntersectionObserver) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) {
        node.dataset.revealed = "true";
        observer.disconnect();
      }
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  function rename() {
    setDraft(title);
    setOpen(true);
  }

  return (
    <>
      <header className="vzero-hero">
        <div className="vzero-intro">
          <span className="vzero-tag"><Sparkles size={16} aria-hidden />Free for students</span>
          <h1>Build your first <em>resume.</em></h1>
          <p>Turn your projects, internships and education into an ATS-friendly resume. Review every suggestion before you use it.</p>
          <a className="vzero-action" href="#workspace">Explore the workspace <ArrowDown size={17} aria-hidden /></a>
        </div>
        <figure id="preview" className="vzero-preview">
          <Image unoptimized priority src={editor} alt="JobTechUko editor with the Basics form beside a live resume preview" />
          <figcaption>Live preview in the editor · Sample resume</figcaption>
        </figure>
      </header>

      <section ref={samples} className="vzero-samples" id="workspace" aria-label="Workspace examples">
        <h2>My resumes</h2>
        <article className="vzero-resume">
          <FileText className="vzero-paper" aria-hidden />
          <div><h3>{title}</h3><p>Base resume</p></div>
          <a className="vzero-action" href="#toolbar">Edit resume <ArrowDown size={16} aria-hidden /></a>
        </article>
        <h2>Resume editor</h2>
        <div className="vzero-toolbar" id="toolbar">
          <button onClick={rename} aria-label="Rename resume"><span>{title}</span><Pencil size={16} aria-hidden /></button>
          <a href="#preview">Preview <ArrowUpRight size={16} aria-hidden /></a>
        </div>
        <p className="vzero-note">Try renaming the sample. Changes stay in this preview until you switch designs or reload.</p>
      </section>

      <AppDialog size="sm" open={open} onOpenChange={setOpen}>
        <AppDialogHeader className="vzero-modal" data-direction={direction}>
          <DialogTitle>Rename resume</DialogTitle>
          <DialogDescription>Choose a title you’ll recognise on your dashboard.</DialogDescription>
        </AppDialogHeader>
        <AppDialogBody>
          <form id="rename" onSubmit={event => {
            event.preventDefault();
            if (draft.trim()) {
              setTitle(draft.trim());
              setOpen(false);
            }
          }}>
            <label>Resume title
              <input className="vzero-input" required value={draft} onChange={e => setDraft(e.target.value)} />
            </label>
          </form>
        </AppDialogBody>
        <AppDialogFooter>
          <button type="button" onClick={() => setOpen(false)}>Cancel</button>
          <button form="rename" className="vzero-action" disabled={!draft.trim()}>Save title</button>
        </AppDialogFooter>
      </AppDialog>
    </>
  );
}

export default function Lab() {
  const [direction, setDirection] = useState<Direction>("Editorial");
  return (
    <main className="vzero-lab" data-direction={direction}>
      <nav aria-label="Design lab">
        <BrandLogo size="header" />
        <div role="group" aria-label="Design direction">
          {directions.map(name => (
            <button key={name} aria-pressed={direction === name} onClick={() => setDirection(name)}>{name}</button>
          ))}
        </div>
      </nav>
      <Samples key={direction} direction={direction} />
    </main>
  );
}
