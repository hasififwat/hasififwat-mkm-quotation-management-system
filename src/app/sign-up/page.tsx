import { RegistrationForm } from "~/features/authentication/components/RegistrationForm";
import { ThemeToggle } from "~/features/theme/components/ThemeToggle";

export const metadata = {
	title: "Sign Up",
	description: "Create a new account",
};

export default function SignUp() {
	return (
		<main className="mx-auto flex min-h-svh max-w-xl flex-col justify-center gap-4 px-4 py-6">
			<div className="flex items-center justify-between text-sm font-semibold">
				MKM Quotation
				<ThemeToggle />
			</div>
			<RegistrationForm />
		</main>
	);
}
