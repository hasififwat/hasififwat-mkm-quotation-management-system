"use client";

import Link from "next/link";
import { Button } from "~/components/ui/button";
import { Card } from "~/components/ui/card";

export function SavedQuotationUnavailable({ retry }: { retry?: () => void }) {
  return (
    <section className="workspace-page max-w-7xl">
      <Card className="items-start gap-3 p-5">
        <h1 className="text-xl font-bold tracking-tight">
          {retry ? "Could not load the saved quotation" : "Saved quotation not found"}
        </h1>
        <p className="text-sm text-muted-foreground">
          {retry ? "Try again or return to Quotations." : "Check the link or find the reference in Quotations."}
        </p>
        <div className="flex flex-wrap gap-2">
          {retry && <Button onClick={retry}>Try again</Button>}
          <Button variant="outline" asChild><Link href="/quotations">Back to Quotations</Link></Button>
        </div>
      </Card>
    </section>
  );
}
