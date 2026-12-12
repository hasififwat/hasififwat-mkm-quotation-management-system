import Link from "next/link";
import { Button } from "~/components/ui/button";
import { Card, CardContent } from "~/components/ui/card";

export default function NotFound() {
	return (
		<main className="flex min-h-svh items-center justify-center px-4 py-8">
			<Card className="w-full max-w-md text-center">
				<CardContent>
					<p className="text-sm font-semibold text-muted-foreground">MKM Quotation</p>
					<h1 className="mt-2 text-xl font-bold tracking-tight md:text-2xl">
						404 · Page not found
					</h1>
					<Button asChild className="mt-6 h-11">
						<Link href="/">Go back home</Link>
					</Button>
				</CardContent>
			</Card>
		</main>
	);
}
