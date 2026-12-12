"use client";

import { Moon, Sun } from "lucide-react";
import { Button } from "~/components/ui/button";
import { useTheme } from "~/features/theme/provider/ThemeProvider";

export function ThemeToggle() {
	const { toggleTheme } = useTheme();

	return (
		<Button
			variant="ghost"
			size="icon"
			onClick={toggleTheme}
			aria-label="Toggle theme"
		>
			<Moon className="size-5 dark:hidden" />
			<Sun className="hidden size-5 dark:block" />
		</Button>
	);
}
