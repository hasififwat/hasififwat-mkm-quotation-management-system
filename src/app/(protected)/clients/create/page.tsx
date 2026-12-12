"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";

import { Button } from "~/components/ui/button";
import { Card, CardContent } from "~/components/ui/card";
import { CreateClientForm } from "~/features/clients/CreateClientForm";

export default function ClientCreatePage() {
	const router = useRouter();

	return (
		<div className="workspace-page max-w-xl space-y-4">
			<div className="flex items-center justify-between gap-3">
				<h1 className="wrap-anywhere text-xl font-bold tracking-tight md:text-2xl">New Client</h1>
				<Button asChild variant="outline" size="sm">
					<Link href="/clients">Cancel</Link>
				</Button>
			</div>
			<Card className="py-4 sm:py-6">
				<CardContent className="px-4 sm:px-6">
					<CreateClientForm
						onSuccess={() => {
							router.push("/clients");
							router.refresh();
						}}
					/>
				</CardContent>
			</Card>
		</div>
	);
}
