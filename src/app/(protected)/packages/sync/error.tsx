"use client";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export default function SyncUnavailable({ retry }: { retry: () => void }) {
  return (
    <section className="workspace-page max-w-6xl">
      <Card role="alert" className="items-start gap-3 p-5">
        <h1 className="text-xl font-bold tracking-tight">Package sync unavailable</h1>
        <p>Check saved records before retrying if you already selected Apply.</p>
        <Button onClick={retry}>Try again</Button>
      </Card>
    </section>
  );
}
