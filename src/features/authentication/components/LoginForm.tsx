"use client";

import { useAuthActions } from "@convex-dev/auth/react";
import { useConvexAuth } from "convex/react";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "~/components/ui/button";
import { Field, FieldGroup, FieldLabel } from "~/components/ui/field";
import { Input } from "~/components/ui/input";

export function LoginForm({ onSignedIn }: { onSignedIn?: () => void }) {
	const { signIn } = useAuthActions();
	const { isAuthenticated } = useConvexAuth();
	const { push: navigate } = useRouter();
	const [error, setError] = useState<string | null>(null);
	const [isSubmitting, setIsSubmitting] = useState(false);

	useEffect(() => {
		if (isAuthenticated && !onSignedIn) {
			navigate("/packages");
		}
	}, [isAuthenticated, navigate, onSignedIn]);

	const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
		e.preventDefault();
		setError(null);
		setIsSubmitting(true);

		const formData = new FormData(e.currentTarget);
		const email = formData.get("email") as string;
		const password = formData.get("password") as string;

		try {
			const result = await signIn("password", { email, password, flow: "signIn" });
			if (result.signingIn) onSignedIn?.();
			else setIsSubmitting(false);
		} catch {
			setError("Invalid email or password.");
			setIsSubmitting(false);
		}
	};

	return (
		<>
			{!onSignedIn && (
				<>
					<h1 className="text-xl font-bold tracking-tight md:text-2xl">
						Login to your account
					</h1>
					<p className="mt-2 text-sm text-muted-foreground">Use your MKM agent account.</p>
				</>
			)}
			<form method="post" className="mt-6" onSubmit={handleSubmit} aria-busy={isSubmitting}>
				<FieldGroup className="gap-5">
					<Field className="gap-2">
						<FieldLabel htmlFor="email">Email</FieldLabel>
						<Input
							id="email"
							name="email"
							type="email"
							autoComplete="username"
							placeholder="m@example.com"
							className="h-11"
							required
							disabled={isSubmitting}
						/>
					</Field>

					<Field className="gap-2">
						<FieldLabel htmlFor="password">Password</FieldLabel>
						<Input
							id="password"
							name="password"
							type="password"
							autoComplete="current-password"
							className="h-11"
							required
							disabled={isSubmitting}
						/>
					</Field>

					{error && (
						<div role="alert" className="text-destructive rounded-lg border border-destructive/30 bg-destructive/8 px-3 py-2.5 text-sm leading-relaxed font-medium wrap-anywhere">
							{error}
						</div>
					)}

					<Field>
						<Button
							type="submit"
							disabled={isSubmitting}
							className="h-11 w-full"
						>
							{isSubmitting ? "Logging in..." : "Login"}
						</Button>
					</Field>
				</FieldGroup>
			</form>
		</>
	);
}
