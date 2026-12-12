"use client";

import { useMutation } from "convex/react";
import { api } from "convex/_generated/api";
import { useState } from "react";
import Link from "next/link";
import { Button } from "~/components/ui/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
} from "~/components/ui/card";
import {
	Field,
	FieldDescription,
	FieldGroup,
	FieldLabel,
} from "~/components/ui/field";
import { Input } from "~/components/ui/input";

export function RegistrationForm() {
	const createUserAccount = useMutation(api.profiles.createUserAccount);

	const [loading, setLoading] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [success, setSuccess] = useState(false);

	const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
		e.preventDefault();
		setLoading(true);
		setError(null);
		setSuccess(false);

		const formData = new FormData(e.currentTarget);
		const email = formData.get("email") as string;
		const password = formData.get("password") as string;
		const confirmPassword = formData.get("confirmPassword") as string;
		const fullName = formData.get("fullName") as string;
		const branch = formData.get("branch") as string;
		const unit = (formData.get("unit") as string) || undefined;

		if (password !== confirmPassword) {
			setError("Passwords do not match");
			setLoading(false);
			return;
		}

		if (password.length < 8) {
			setError("Password must be at least 8 characters long");
			setLoading(false);
			return;
		}

		try {
			await createUserAccount({ email, password, fullName, branch, unit });
			setSuccess(true);
			(e.target as HTMLFormElement).reset();
		} catch (err) {
			setError(err instanceof Error ? err.message : "Failed to create account");
		} finally {
			setLoading(false);
		}
	};

	return (
		<Card>
			<CardHeader>
				<h1 className="text-xl font-bold tracking-tight md:text-2xl">Create Agent Account</h1>
				<CardDescription>
					Only administrators can create accounts. Use at least 8 characters for the password.
				</CardDescription>
			</CardHeader>
			<CardContent>
				<form method="post" onSubmit={handleSubmit} aria-busy={loading}>
					<FieldGroup className="grid grid-cols-1 gap-4 sm:grid-cols-2">
						<Field className="gap-2 sm:col-span-2">
							<FieldLabel htmlFor="fullName">Full Name</FieldLabel>
							<Input
								id="fullName"
								name="fullName"
								type="text"
								placeholder="Ahmad bin Ali"
								className="h-11"
								required
								disabled={loading}
							/>
						</Field>
						<Field className="gap-2">
							<FieldLabel htmlFor="branch">Branch</FieldLabel>
							<Input
								id="branch"
								name="branch"
								type="text"
								placeholder="KL"
								className="h-11"
								required
								disabled={loading}
							/>
						</Field>
						<Field className="gap-2">
							<FieldLabel htmlFor="unit">Unit (optional)</FieldLabel>
							<Input
								id="unit"
								name="unit"
								type="text"
								placeholder="Unit A"
								className="h-11"
								disabled={loading}
							/>
						</Field>
						<Field className="gap-2 sm:col-span-2">
							<FieldLabel htmlFor="email">Email</FieldLabel>
							<Input
								id="email"
								name="email"
								type="email"
								placeholder="agent@example.com"
								className="h-11"
								required
								disabled={loading}
							/>
						</Field>
						<Field className="gap-2">
							<FieldLabel htmlFor="password">Password</FieldLabel>
							<Input
								id="password"
								name="password"
								type="password"
								autoComplete="new-password"
								className="h-11"
								required
								disabled={loading}
								minLength={8}
							/>
						</Field>
						<Field className="gap-2">
							<FieldLabel htmlFor="confirmPassword">Confirm Password</FieldLabel>
							<Input
								id="confirmPassword"
								name="confirmPassword"
								type="password"
								autoComplete="new-password"
								className="h-11"
								required
								disabled={loading}
								minLength={8}
							/>
						</Field>

						{error && (
							<div role="alert" className="text-destructive rounded-lg border border-destructive/30 bg-destructive/8 px-3 py-2.5 text-sm leading-relaxed font-medium wrap-anywhere sm:col-span-2">
								{error}
							</div>
						)}
						{success && (
							<div role="status" className="rounded-lg border border-emerald-600/30 bg-emerald-600/10 px-3 py-2.5 text-sm leading-relaxed font-medium text-emerald-800 sm:col-span-2 dark:border-emerald-400/25 dark:bg-emerald-400/10 dark:text-emerald-200">
								Account created successfully! The agent can now sign in.
							</div>
						)}

						<Field className="gap-2 pt-1 sm:col-span-2">
							<Button
								type="submit"
								disabled={loading}
								className="h-11 w-full"
							>
								{loading ? "Creating account..." : "Create Account"}
							</Button>
							<FieldDescription className="text-center">
								<Link
									href="/packages"
									className="inline-flex min-h-11 items-center rounded-md px-3 font-medium text-primary"
								>
									Back to Packages
								</Link>
							</FieldDescription>
						</Field>
					</FieldGroup>
				</form>
			</CardContent>
		</Card>
	);
}
