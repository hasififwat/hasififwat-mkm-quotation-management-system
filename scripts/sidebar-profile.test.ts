import type { ComponentProps } from "react";
import type { SidebarLayout } from "~/layout/SidebarLayout";

type Profile = ComponentProps<typeof SidebarLayout>["profile"];

const profile = {
	full_name: "Sample Staff",
	email: "staff@example.test",
	branch: null,
	unit: null,
} satisfies Profile;

export const sidebarProfiles = [
	profile,
	{ ...profile, full_name: null, email: null },
	null,
	undefined,
	// @ts-expect-error The avatar calls charAt on a populated name.
	{ ...profile, full_name: 42 },
	// @ts-expect-error The sidebar renders the email as text.
	{ ...profile, email: false },
] satisfies Profile[];
