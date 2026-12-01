import { AppHeader } from "@/components/layout/app-header";

/** Signed-in area: sticky app header + main landmark (skip-link target). */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <AppHeader />
      <main id="main" tabIndex={-1} className="flex flex-1 flex-col py-8 outline-none sm:py-10">
        {children}
      </main>
    </>
  );
}
