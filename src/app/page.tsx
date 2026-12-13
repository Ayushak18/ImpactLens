import { ProgrammeSetup } from "@/features/programme/components/programme-setup";
import { Landscape } from "@/components/landscape";

export default function Home() {
  return (
    <div className="relative isolate min-h-svh">
      <div className="mx-auto max-w-[1500px] px-6 sm:px-12">
        <ProgrammeSetup landscape={<Landscape />}>
          <p className="flex items-center gap-4 text-xs font-bold tracking-[0.22em] uppercase before:h-1 before:w-12 before:bg-teal-400">
            Programme setup
          </p>
          <h1 className="mt-6 text-[clamp(2.25rem,9.5vw,5rem)] leading-none font-bold tracking-[-0.055em] lg:text-[min(5.25vw,5rem)]">
            Measure what <em className="block font-display text-[1.25em] font-normal text-primary">matters.</em>
          </h1>
          <p className="mt-6 max-w-sm text-lg text-muted-foreground">
            Add your programme details and monthly data to get started.
          </p>
        </ProgrammeSetup>
      </div>
    </div>
  );
}
