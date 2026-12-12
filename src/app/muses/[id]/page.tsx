import { Suspense } from "react";
import MuseProfileClient from "./MuseProfileClient";

export default function MusePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <main className="grid min-h-screen place-items-center bg-obsidian p-6 text-sm text-muted-rose">
          Loading muse profile...
        </main>
      }
    >
      <MuseContent params={params} />
    </Suspense>
  );
}

async function MuseContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <MuseProfileClient id={id} />;
}
