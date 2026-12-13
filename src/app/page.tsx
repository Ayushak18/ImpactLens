import { Download } from "lucide-react";
import { AppHeader } from "@/components/app-header";
import { Landscape } from "@/components/landscape";
import { Button } from "@/components/ui/button";

export default function Home() {
  return (
    <div className="relative isolate min-h-svh">
      <Landscape />
      <div className="mx-auto max-w-[1500px] px-6 sm:px-12">
        <AppHeader />
        <main className="grid items-start gap-10 pt-10 pb-52 lg:grid-cols-[4fr_5fr] lg:pt-[9vh] lg:pb-96">
          <div>
            <p className="flex items-center gap-4 text-xs font-bold tracking-[0.22em] uppercase before:h-1 before:w-12 before:bg-teal-400">
              Programme setup
            </p>
            <h1 className="mt-6 text-[clamp(2.25rem,9.5vw,5rem)] leading-none font-bold tracking-[-0.055em] lg:text-[min(5.25vw,5rem)]">
              Measure what <em className="block font-display text-[1.25em] font-normal text-primary">matters.</em>
            </h1>
            <p className="mt-6 max-w-sm text-lg text-muted-foreground">
              Add your programme details and monthly data to get started.
            </p>
          </div>
          <section className="rounded-3xl bg-card p-6 shadow-xl shadow-slate-900/5 sm:p-10">
            <h2 className="text-3xl font-bold tracking-tight">Monthly data</h2>
            <p className="my-5 text-muted-foreground">
              Use the CSV template to prepare your programme data. Keep the column headings and add one row per reporting month.
            </p>
            <Button asChild>
              <a href="/templates/programme-template.csv" download>
                <Download aria-hidden="true" /> Download CSV template
              </a>
            </Button>
          </section>
        </main>
      </div>
    </div>
  );
}
