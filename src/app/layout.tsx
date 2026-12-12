import { Inter } from "next/font/google";
import { ConvexAuthNextjsServerProvider } from "@convex-dev/auth/nextjs/server";
import type { Metadata } from "next";
import "./globals.css";

import { Providers } from "./providers";

// Self-hosted via next/font — no external Google Fonts requests,
// no layout shift, preloaded automatically (server-hoist-static-io).
const inter = Inter({
	subsets: ["latin"],
	variable: "--font-inter",
	display: "swap",
});

export const metadata: Metadata = {
	title: {
		default: "MKM Quotation",
		template: "%s - MKM Quotation",
	},
	description: "Umrah package & quotation management system",
};

export default function RootLayout({
	children,
}: Readonly<{
	children: React.ReactNode;
}>) {
	return (
		<html lang="en" className={inter.variable} suppressHydrationWarning>
			<head>
				<script
					dangerouslySetInnerHTML={{
						__html: `(() => {
							let theme;
							try { theme = localStorage.getItem("theme"); } catch {}
							const dark = theme === "dark" ||
								(theme !== "light" && matchMedia("(prefers-color-scheme: dark)").matches);
							document.documentElement.classList.toggle("dark", dark);
						})();`,
					}}
				/>
			</head>
			<body>
				<ConvexAuthNextjsServerProvider>
					<Providers>{children}</Providers>
				</ConvexAuthNextjsServerProvider>
			</body>
		</html>
	);
}
