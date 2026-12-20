"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowUpRight, ChevronLeft, ChevronRight, Info, Minus, Plus, Save, Trash2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import {
	Controller,
	FormProvider,
	useController,
	useFieldArray,
	useForm,
	useFormContext,
	useWatch,
} from "react-hook-form";
import { useConvex, useQueries, useQuery, type RequestForQueries } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { api } from "convex/_generated/api";
import type { Id } from "convex/_generated/dataModel";
import { observeInquiry, type InquiryReview } from "./inquiry-review";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { SearchableDropdown } from "~/components/SearchableDropdown";
import { Button, buttonVariants } from "~/components/ui/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardFooter,
	CardHeader,
} from "~/components/ui/card";
import { LoginForm } from "~/features/authentication/components/LoginForm";
import { Dialog, DialogTrigger, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "~/components/ui/dialog";
import { Checkbox } from "~/components/ui/checkbox";
import {
	Field,
	FieldDescription,
	FieldError,
	FieldLabel,
	FieldLegend,
	FieldSet,
} from "~/components/ui/field";
import { Input } from "~/components/ui/input";
import { SeasonBadge } from "~/components/ui/season-badge";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "~/components/ui/select";
import { Separator } from "~/components/ui/separator";
import type { ClientSummary } from "~/features/clients/types";
import { CreateClientModal } from "./components/CreateClientModal";
import type { ClientsListResult, QuotationPackage } from "./loader-utils";
import type { QuotationFormInput, QuotationFormValues } from "./schema";
import { malaysiaDate, quotationPackages } from "~/domain/package-availability";
import { useMalaysiaDate } from "~/hooks/useMalaysiaDate";
import { draftPricing, quotationCents } from "~/domain/quotation-pricing";
import { priceError } from "~/domain/submission-validation";
import { quotationFormSchema } from "./schema";
import { formatCurrency } from "./utils";
import { formatStaleFields } from "./stale-labels";
import { beginRevisionAttempt, finishRevisionAttempt, type RevisionSource, type RevisionSaveSession, type RevisionAttempt } from "./revision-command";
import { saveRevisionAttempt } from "./save-quotation";
import { saveQuotation, type QuotationCreateAttempt } from "./save-quotation";
import { refreshQuotationSnapshot, type RefreshSnapshotState } from "./refresh-snapshot";

import { SNAPSHOT_REFRESH_CONFLICT, SNAPSHOT_REFRESH_CONFLICT_MESSAGE } from "~/domain/snapshot-refresh-review";
import { ConvexError } from "convex/values";

type Step = "basic" | "package" | "extras" | "review";

const STEPS: { id: Step; label: string; short: string; fields: (keyof QuotationFormInput)[] }[] = [
	{ id: "basic", label: "Client Details", short: "Client", fields: ["client_id", "pic_name", "branch", "notes"] },
	{ id: "package", label: "Package Selection", short: "Package", fields: ["package_id", "flight_id", "selected_rooms"] },
	{ id: "extras", label: "Add-ons & Discounts", short: "Extras", fields: ["adds_ons", "discounts"] },
	{ id: "review", label: "Review", short: "Review", fields: [] },
];

type PackageOption = QuotationPackage;

type QuotationBuilderLoaderData = {
	initialData: (QuotationFormValues & Pick<RevisionSource, "saved_document">) | null;
	allPackages: PackageOption[];
	allClients: ClientsListResult;
	stale_fields?: string[];
	snapshot_version_known?: boolean;
};

type QuotationLineItemPayload = {
	name: string;
	price: number;
	pax: number;
};

const sanitizeLineItems = (
	items: QuotationFormValues["adds_ons"] | QuotationFormValues["discounts"],
): QuotationLineItemPayload[] | undefined => {
	return items?.map(({ name, price, pax }) => ({
		name,
		price,
		pax,
	}));
};

function RoomPax({ index, id, label }: { index: number; id: string; label: string }) {
	const { control, watch } = useFormContext<QuotationFormValues>();
	const { field, fieldState } = useController({ control, name: `selected_rooms.${index}.pax` });
	const price = watch(`selected_rooms.${index}.price`);
	const pax = field.value;
	const valid = Number.isSafeInteger(pax) && pax >= 1;
	const cents = quotationCents([{ unit_price: price, quantity: pax }]);
	const total = valid && !priceError(price) && cents !== null
		? formatCurrency(cents / 100)
		: "Unavailable";
	const canDecrease = valid && pax > 1;

	return (
		<Field className="min-w-0 gap-2 @sm:w-52 @sm:shrink-0" data-invalid={fieldState.invalid}>
			<FieldLabel htmlFor={id}>Pax<span className="sr-only"> for {label}</span></FieldLabel>
			<div className="flex items-center gap-2">
				<Button
					type="button" variant="outline" size="icon" className="size-11 aria-disabled:opacity-50"
					aria-label={`Decrease pax for ${label}`}
					aria-disabled={!canDecrease}
					onClick={() => canDecrease && field.onChange(pax - 1)}
				>
					<Minus />
				</Button>
				<Input
					{...field}
					id={id}
					type="number" inputMode="numeric" min={1} step={1}
					className="h-11 px-1 text-center tabular-nums"
					value={Number.isFinite(pax) ? pax : ""}
					onChange={event => field.onChange(event.target.valueAsNumber)}
					aria-invalid={fieldState.invalid}
					aria-describedby={fieldState.invalid ? `${id}-error` : undefined}
				/>
				<Button
					type="button" variant="outline" size="icon" className="size-11"
					aria-label={`Increase pax for ${label}`}
					disabled={!valid || pax === Number.MAX_SAFE_INTEGER}
					onClick={() => field.onChange(pax + 1)}
				>
					<Plus />
				</Button>
			</div>
			{fieldState.error && <FieldError id={`${id}-error`} errors={[fieldState.error]} />}
			<output htmlFor={id} className="text-sm font-medium tabular-nums" aria-atomic="true">
				<span className="sr-only">{label} {valid && `${pax} pax`} </span>
				Room total {total}
			</output>
		</Field>
	);
}

function RoomRate({ index, label }: { index: number; label: string }) {
	const { control } = useFormContext<QuotationFormValues>();
	const id = `saved-price-${index}`;
	return (
		<Controller
			name={`selected_rooms.${index}.price`}
			control={control}
			render={({ field, fieldState }) => (
				<Field className="min-w-0 flex-1 gap-2" data-invalid={fieldState.invalid}>
					<FieldLabel htmlFor={id}>Price per pax (RM)<span className="sr-only"> for {label}</span></FieldLabel>
					<Input
						{...field}
						id={id}
						type="number" min="0" step="0.01" inputMode="decimal"
						className="h-11 tabular-nums"
						value={Number.isFinite(field.value) ? field.value : ""}
						onChange={event => field.onChange(event.target.valueAsNumber)}
						aria-invalid={fieldState.invalid}
						aria-describedby={fieldState.invalid ? `${id}-error` : undefined}
					/>
					{fieldState.error && <FieldError id={`${id}-error`} errors={[fieldState.error]} />}
				</Field>
			)}
		/>
	);
}

function SavedRoom({ index, name }: { index: number; name: string }) {
	const label = `${name}, room ${index + 1}`;
	return (
		<div className="@container rounded-lg border p-3 wrap-anywhere">
			<p className="mb-2 font-semibold">{name}</p>
			<div className="flex flex-col gap-4 @sm:flex-row">
				<RoomRate index={index} label={label} />
				<RoomPax index={index} id={`saved-pax-${index}`} label={label} />
			</div>
		</div>
	);
}

function HotelSelection({ selectedPackage, revisionEnabled }: { selectedPackage: QuotationPackage | null; revisionEnabled: boolean }) {
	const { control, watch } = useFormContext<QuotationFormValues>();
	const selectedRooms = watch("selected_rooms") ?? [];
	const { append, remove } = useFieldArray({ control, name: "selected_rooms" });
	if (!selectedPackage) return null;

	const availableRooms = selectedPackage.rooms.filter(room => room.enabled);
	const displayedRooms = [
		...availableRooms,
		...selectedRooms
			.filter(saved => !availableRooms.some(room => room.room_type === saved.room_type))
			.map(saved => ({ ...saved, enabled: false })),
	];

	return (
		<FieldSet className="col-span-full">
			<FieldLegend variant="label">Room Selection</FieldLegend>
			<FieldDescription>
				{displayedRooms.length ? "Select a room and enter the number of passengers. Uncheck a room to remove it." : "No rooms available for this package."}
			</FieldDescription>
			<div className="@container space-y-3">
				{displayedRooms.map(room => {
					const name = room.room_type;
					const key = encodeURIComponent(name);
					const index = selectedRooms.findIndex(item => item.room_type === name);
					const selected = selectedRooms[index];
					const rate = selected ? selected.price : room.price;

					return (
						<div
							key={`${selectedPackage._id}-${name}`}
							className={`flex min-w-0 flex-col gap-3 rounded-lg border p-3 wrap-anywhere @sm:flex-row @sm:justify-between @sm:gap-6 ${selected ? "border-primary bg-primary/5" : "border-border"}`}
						>
							<div className="min-w-0 space-y-2 text-sm">
								<div className="flex items-center gap-3">
									<Checkbox
										id={`room-${key}`}
										checked={!!selected}
										onCheckedChange={checked => {
											if (checked) append({ room_type: name, price: room.price, pax: 1 }, { shouldFocus: false });
											else remove(index);
										}}
									/>
									<label htmlFor={`room-${key}`} className="cursor-pointer font-semibold">
										{name}
									</label>
								</div>
								{selected && revisionEnabled && "source_item_id" in selected ? (
									<RoomRate index={index} label={name} />
								) : (
									<p className="text-muted-foreground tabular-nums">
										{priceError(rate) ? "Rate unavailable" : `${formatCurrency(rate)} per pax`}
									</p>
								)}
								{!room.enabled && (
									<>
										<p>Unavailable. Keep this saved rate or remove the room to select a replacement.</p>
										<Button type="button" variant="outline" className="h-auto min-h-11 max-w-full whitespace-normal" onClick={() => remove(index)}>
											Remove {name}
										</Button>
									</>
								)}
								{selected && room.enabled && !priceError(room.price) && selected.price !== room.price && (
									<p>Catalog rate {formatCurrency(room.price)} per pax. Remove and select this room again to use the current price.</p>
								)}
							</div>
							{selected && <RoomPax index={index} id={`pax-${key}`} label={name} />}
						</div>
					);
				})}
			</div>
			{displayedRooms.length > 0 && !selectedRooms.length && (
				<p className="text-sm text-destructive">Please select at least one room type.</p>
			)}
		</FieldSet>
	);
}

function ExtrasSection({ name }: { name: "adds_ons" | "discounts" }) {
	const { control } = useFormContext<QuotationFormValues>();
	const { fields, append, remove } = useFieldArray({ control, name });
	const addButton = useRef<HTMLButtonElement>(null);
	const discount = name === "discounts";
	const prefix = discount ? "discount" : "addon";
	const label = discount ? "discount" : "add-on";

	return (
		<div className="col-span-full space-y-4">
			<div className="flex flex-col sm:flex-row gap-2 items-center justify-between">
				<div className="space-y-0.5">
					<FieldLegend variant="label">{discount ? "Discounts" : "Add-ons"}</FieldLegend>
					<FieldDescription>
						{discount ? "Add discounts to the quotation." : "Add extra items or services to the quotation."}
					</FieldDescription>
				</div>
				<Button
					type="button"
					variant="outline"
					size="sm"
					ref={addButton}
					onClick={() => append({ name: "", price: 0, pax: 1 })}
					className="gap-2 w-full sm:w-auto"
				>
					<Plus className="h-4 w-4" />
					{discount ? "Add Discount" : "Add Item"}
				</Button>
			</div>

			<div className="space-y-4">
				{fields.map((field, index) => (
					<div
						key={field.id}
						role="group"
						aria-label={`${label} ${index + 1}`}
						className="grid grid-cols-12 gap-3 items-start animate-in fade-in slide-in-from-top-2 p-3 border rounded-lg lg:border-0 lg:p-0"
					>
						<div className="col-span-12 lg:col-span-6">
							<Controller
								control={control}
								name={`${name}.${index}.name`}
								render={({ field, fieldState }) => (
									<Field data-invalid={fieldState.invalid}>
										<FieldLabel
											htmlFor={`${prefix}-name-${index}`}
											className={index === 0 ? "" : "lg:sr-only"}
										>
											Description
										</FieldLabel>
										<Input
											{...field}
											id={`${prefix}-name-${index}`}
											placeholder={discount ? "e.g. Seasonal Discount, Member Discount" : "e.g. Extra Bed, Wheelchair"}
											aria-invalid={fieldState.invalid}
											aria-describedby={fieldState.invalid ? `${prefix}-name-${index}-error` : undefined}
										/>
										{fieldState.invalid && (
											<FieldError id={`${prefix}-name-${index}-error`} errors={[fieldState.error]} />
										)}
									</Field>
								)}
							/>
						</div>

						<div className="col-span-6 lg:col-span-3">
							<Controller
								control={control}
								name={`${name}.${index}.price`}
								render={({ field, fieldState }) => (
									<Field data-invalid={fieldState.invalid}>
										<FieldLabel
											htmlFor={`${prefix}-price-${index}`}
											className={index === 0 ? "" : "lg:sr-only"}
										>
											{discount ? "Amount (RM)" : "Price (RM)"}
										</FieldLabel>
										<Input
											type="number"
											min={0}
											step={0.01}
											{...field}
											id={`${prefix}-price-${index}`}
											value={Number.isNaN(field.value) ? "" : field.value}
											onChange={(e) => field.onChange(e.currentTarget.valueAsNumber)}
											aria-invalid={fieldState.invalid}
											aria-describedby={fieldState.invalid ? `${prefix}-price-${index}-error` : undefined}
										/>
										{fieldState.invalid && (
											<FieldError id={`${prefix}-price-${index}-error`} errors={[fieldState.error]} />
										)}
									</Field>
								)}
							/>
						</div>

						<div className="col-span-4 lg:col-span-2">
							<Controller
								control={control}
								name={`${name}.${index}.pax`}
								render={({ field, fieldState }) => (
									<Field data-invalid={fieldState.invalid}>
										<FieldLabel
											htmlFor={`${prefix}-pax-${index}`}
											className={index === 0 ? "" : "lg:sr-only"}
										>
											Pax
										</FieldLabel>
										<Input
											type="number"
											min={1}
											step={1}
											inputMode="numeric"
											{...field}
											id={`${prefix}-pax-${index}`}
											value={Number.isFinite(field.value) ? field.value : ""}
											onChange={(e) => field.onChange(e.currentTarget.valueAsNumber)}
											aria-invalid={fieldState.invalid}
											aria-describedby={fieldState.invalid ? `${prefix}-pax-${index}-error` : undefined}
										/>
										{fieldState.invalid && (
											<FieldError id={`${prefix}-pax-${index}-error`} errors={[fieldState.error]} />
										)}
									</Field>
								)}
							/>
						</div>

						<div
							className={`col-span-2 lg:col-span-1 flex justify-center items-end h-full lg:items-start ${
								index === 0 ? "lg:pt-6" : ""
							}`}
						>
							<Button
								type="button"
								variant="ghost"
								size="icon"
								className="text-destructive hover:text-destructive/90 h-9 w-9 mt-6 lg:mt-0"
								aria-label={`Remove ${label} ${index + 1}`}
								onClick={() => {
									remove(index);
									addButton.current?.focus();
								}}
							>
								<Trash2 className="h-4 w-4" />
							</Button>
						</div>
					</div>
				))}

				{fields.length === 0 && (
					<div className="text-sm text-muted-foreground text-center py-4 border-2 border-dashed rounded-lg">
						{discount ? "No discounts added yet" : "No add-ons added yet"}
					</div>
				)}
			</div>
		</div>
	);
}

function FlightSelection({
	selectedPackage,
}: {
	selectedPackage: QuotationPackage | null;
}) {
	const { control } = useFormContext<QuotationFormValues>();

	if (!selectedPackage) {
		return null;
	}

	return (
		<Controller
			name="flight_id"
			control={control}
			render={({ field, fieldState }) => (
				<Field data-invalid={fieldState.invalid}>
					<FieldLabel htmlFor="flight_id">Flight Selection</FieldLabel>
					<Select
						name={field.name}
						value={selectedPackage.flights.some(flight => flight._id === field.value) ? field.value : ""}
						onValueChange={value => { if (value) field.onChange(value); }}
					>
						<SelectTrigger
							id="flight_id"
							ref={field.ref}
							className="w-full data-[size=default]:h-auto min-h-9 whitespace-normal text-left wrap-anywhere"
							aria-invalid={fieldState.invalid}
							aria-describedby={fieldState.invalid ? "flight-error" : undefined}
						>
							<SelectValue placeholder="Select a flight" />
						</SelectTrigger>
						<SelectContent position="popper" className="w-(--radix-select-trigger-width) wrap-anywhere">
							{selectedPackage.flights.map((flight) => (
								<SelectItem key={String(flight._id)} value={String(flight._id)}>
									{flight.flight && `${flight.flight} · `}
									{flight.departure_date} ({flight.departure_sector}) to {flight.return_date} ({flight.return_sector})
								</SelectItem>
							))}
						</SelectContent>
					</Select>

					{fieldState.invalid && (
						<FieldError id="flight-error">
							{fieldState.error?.message}
						</FieldError>
					)}
				</Field>
			)}
		/>
	);
}

function DraftReview({ client, packageName, flight, onEdit }: {
	client?: string;
	packageName: string;
	flight: string;
	onEdit: (step: Step) => void;
}) {
	const { control } = useFormContext<QuotationFormInput>();
	const [pic, branch, notes, rooms, addons, discounts] = useWatch({
		control, name: ["pic_name", "branch", "notes", "selected_rooms", "adds_ons", "discounts"],
	});

	const heading = (step: Step, title: string) => (
		<div className="flex items-center justify-between gap-2">
			<h4 className="font-semibold">{title}</h4>
			<Button type="button" variant="outline" size="sm" onClick={() => onEdit(step)}>
				Edit<span className="sr-only"> {title}</span>
			</Button>
		</div>
	);
	const line = (name: string, pax: number, price: number, key: string) => (
		<li key={key} className="flex flex-wrap justify-between gap-x-3 py-1">
			<span>{name}</span>
			<span className="tabular-nums">{pax} × {formatCurrency(price)}</span>
		</li>
	);

	return (
		<div className="divide-y text-sm">
			<section className="space-y-2 pb-4">
				{heading("basic", "Client details")}
				<p>{client || "Client name unavailable"}</p>
				<p>PIC: {pic || "Not specified"} · Branch: {branch || "Not specified"}</p>
				<p className="whitespace-pre-wrap">Notes: {notes || "None"}</p>
			</section>
			<section className="space-y-2 py-4">
				{heading("package", "Package and rooms")}
				<p>{packageName}</p>
				<p className="text-muted-foreground">{flight}</p>
				<ul>{rooms.map(({ room_type, pax, price }, index) => line(room_type, pax, price, `room-${index}`))}</ul>
			</section>
			<section className="space-y-2 pt-4">
				{heading("extras", "Extras")}
				{!addons?.length && !discounts?.length ? <p>No add-ons or discounts.</p> : (
					<ul>
						{addons?.map(({ name, pax, price }, index) => line(name, pax, price, `addon-${index}`))}
						{discounts?.map(({ name, pax, price }, index) => line(name, pax, -price, `discount-${index}`))}
					</ul>
				)}
			</section>
		</div>
	);
}

export default function QuotationBuilder({
	initialData,
	initialClientId,
	allPackages,
	allClients,
	qid,
	stale_fields = [],
	snapshot_version_known = false,
	snapshot_refresh_token,
	revisionEnabled = false,
	revisionActor,
	revisionSource,
}: {
	initialData: QuotationBuilderLoaderData["initialData"];
	initialClientId?: string;
	allPackages: QuotationBuilderLoaderData["allPackages"];
	allClients: QuotationBuilderLoaderData["allClients"];
	qid?: string;
	stale_fields?: string[];
	snapshot_version_known?: boolean;
	snapshot_refresh_token?: string;
	revisionEnabled?: boolean;
	revisionActor?: string;
	revisionSource?: RevisionSource;
}) {
	const router = useRouter();
	const [revisionSession, setRevisionSession] = useState<RevisionSaveSession>({kind: "editing"});
	const revisionAlert = useRef<HTMLDivElement>(null);
	useEffect(() => {
		if (revisionSession.kind === "uncertain" || revisionSession.kind === "rejected") {
			const frame = requestAnimationFrame(() => revisionAlert.current?.focus());
			return () => cancelAnimationFrame(frame);
		}
	}, [revisionSession]);
	const revisionFlight = useRef(false);
	const [selectionMode, setSelectionMode] = useState<"retain" | "replace">(revisionSource ? "retain" : "replace");
	const [packageChange, setPackageChange] = useState<
		| { kind: "switch"; id: string }
		| { kind: "review"; catalog: QuotationPackage[]; id: string }
		| null
	>(null);
	const reviewTrigger = useRef<HTMLButtonElement | null>(null);
	const packageTrigger = useRef<HTMLButtonElement>(null);
	const [staleCurrentId, setStaleCurrentId] = useState<string | null>(null);
	const revisionLocked = revisionSession.kind === "pending" || revisionSession.kind === "uncertain" || revisionSession.kind === "saved";
	const convex = useConvex();
	const submissionPending = useRef(false);
	const [isSubmitting, setIsSubmitting] = useState(false);
	const [isReviewing, setIsReviewing] = useState(false);
	const [catalog, setCatalog] = useState(allPackages);
	const today = useMalaysiaDate();
	const [saveError, setSaveError] = useState<{ message: string; conflict?: "selection" | "stale" } | null>(null);
	const [reviewNotice, setReviewNotice] = useState("");
	const [refreshState, setRefreshState] = useState<RefreshSnapshotState>({ status: "idle" });
	const refreshUnconfirmed = refreshState.status === "uncertain";
	const refreshConflict = refreshState.status === "conflict";
	const checkSavedQuotation = useRef<HTMLAnchorElement>(null);
	const reviewLatestChanges = useRef<HTMLButtonElement>(null);
	const refreshReviewHeading = useRef<HTMLHeadingElement>(null);
	const refreshRequest = useRef(false);
	const loadedRefreshToken = useRef(snapshot_refresh_token);
	const createAttempt = useRef<QuotationCreateAttempt | null>(null);

	useEffect(() => {
		if (document.activeElement !== document.body) return;
		if (refreshState.status === "uncertain") checkSavedQuotation.current?.focus();
		if (refreshState.status === "conflict") reviewLatestChanges.current?.focus();
		if (refreshState.status === "review") refreshReviewHeading.current?.focus();
	}, [refreshState.status]);

	const openRefreshReview = async (latest = false) => {
		if (!qid || refreshRequest.current) return;
		refreshRequest.current = true;
		setRefreshState({ status: "reviewing" });
		try {
			const token = latest ? (await convex.query(api.quotations.getQuotationForEdit, { target_quotation_id: qid }))?.snapshot_refresh_token : loadedRefreshToken.current;
			if (!token) { setRefreshState({ status: "conflict", message: SNAPSHOT_REFRESH_CONFLICT_MESSAGE }); return; }
			const review = await convex.query(api.quotations.getSnapshotRefreshReview, { quotation_id: qid, expected_quotation_token: token });
			setRefreshState({ status: "review", review });
		} catch (error) {
			const code = error instanceof ConvexError && typeof error.data === "object" ? error.data?.code : undefined;
			setRefreshState(code === SNAPSHOT_REFRESH_CONFLICT ? { status: "conflict", message: SNAPSHOT_REFRESH_CONFLICT_MESSAGE } : code === "SNAPSHOT_REFRESH_UNAVAILABLE" ? { status: "unavailable", message: "The saved package or flight is no longer available. View the saved quotation to check its selection. Your entries are kept on this page." } : { status: "failure", message: "Could not load the snapshot review. Nothing was refreshed. Your entries are kept on this page. Check your sign-in and try again." });
		} finally { refreshRequest.current = false; }
	};

	const handleRefreshSnapshot = async () => {
		if (!qid || refreshRequest.current || refreshState.status !== "review") return;
		refreshRequest.current = true;
		const review = refreshState.review;
		setRefreshState({ status: "pending" });
		try {
			const result = await refreshQuotationSnapshot(qid, review);
			setRefreshState(result);
			if (result.status === "success") {
				if (result.snapshotRefreshToken && review.expected_quotation_token === loadedRefreshToken.current) {
					loadedRefreshToken.current = result.snapshotRefreshToken;
				}
				router.refresh();
			}
		} finally { refreshRequest.current = false; }
	};

	const profile = useQuery(api.profiles.getMyProfile);
	const [navigation, navigate] = useState<{ step: Step; invalid?: boolean }>({ step: "basic" });
	const currentStep = navigation.step;
	const setCurrentStep = (step: Step) => navigate({ step });
	const stepHeading = useRef<HTMLHeadingElement>(null);
	const form = useRef<HTMLFormElement>(null);
	const previousStep = useRef(currentStep);
	useEffect(() => {
		const { step, invalid } = navigation;
		if (previousStep.current === step && !invalid) return;
		previousStep.current = step;
		const section = form.current?.querySelector(`[data-step="${step}"]`);
		const target = invalid && (
			section?.querySelector<HTMLElement>('input:invalid, [aria-invalid="true"]:not(:disabled)') ??
			section?.querySelector<HTMLElement>('[role="checkbox"]') ??
			(step === "package" ? packageTrigger.current : null)
		);
		const focus = target || stepHeading.current;
		focus?.focus({ preventScroll: true });
		focus?.scrollIntoView({ block: target ? "center" : "start" });
	}, [navigation]);

	const [inlineClients, setInlineClients] = useState<Record<string, ClientSummary>>(
		{},
	);

	const methods = useForm<QuotationFormInput, unknown, QuotationFormValues>({
		resolver: zodResolver(quotationFormSchema),
		defaultValues: initialData ?? {
			package_id: "",
			flight_id: "",
			pic_name: profile?.full_name || "",
			branch: profile?.branch || "",
			client_id: initialClientId ?? "",
			notes: "",
		},
		mode: "onChange",
		shouldFocusError: false,
	});

	const { setValue, handleSubmit, trigger } = methods;
	const [rooms, addons, discounts] = useWatch({ control: methods.control, name: ["selected_rooms", "adds_ons", "discounts"] });
	const pricing = draftPricing(rooms, addons, discounts);
	const [showBreakdown, setShowBreakdown] = useState(false);
	const packageId = useWatch({ control: methods.control, name: "package_id" });
	const flightId = useWatch({ control: methods.control, name: "flight_id" });
	const unchangedLegacySelection = !revisionEnabled && qid && initialData &&
		packageId === initialData.package_id && flightId === initialData.flight_id ? initialData : undefined;
	const packageOptions = useMemo(() => today
		? quotationPackages(catalog, today, unchangedLegacySelection)
		: [], [catalog, today, unchangedLegacySelection]);
	const selectedPackage = packageOptions.find(pkg => pkg._id === packageId) ?? null;
	const catalogPackage = catalog.find(pkg => pkg._id === packageId) ?? null;
	const reviewCatalog = packageChange?.kind === "review" ? packageChange.catalog : null;
	const reviewOptions = useMemo(() => reviewCatalog && today
		? quotationPackages(reviewCatalog, today)
		: [], [reviewCatalog, today]);
	const target = packageChange?.kind === "review"
		? reviewOptions.find(pkg => pkg._id === packageChange.id)
		: packageOptions.find(pkg => pkg._id === packageChange?.id);
	const selectedClientId = useWatch({ control: methods.control, name: "client_id" });
	const reviewingInquiry = revisionEnabled && !qid && Boolean(selectedClientId);
	const [retryingInquiry, setRetryingInquiry] = useState(false);
	// Drop the failed subscription before subscribing again to the same client.
	useEffect(() => {
		if (!retryingInquiry) return;
		const frame = requestAnimationFrame(() => setRetryingInquiry(false));
		return () => cancelAnimationFrame(frame);
	}, [retryingInquiry]);
	const inquiryQueries = useMemo((): RequestForQueries => reviewingInquiry && !retryingInquiry ? {
		destination: {
			query: api.inquiries.destination,
			args: { client_id: selectedClientId as Id<"clients"> },
		},
	} : {}, [reviewingInquiry, selectedClientId, retryingInquiry]);
	const result: FunctionReturnType<typeof api.inquiries.destination> | Error | undefined =
		useQueries(inquiryQueries).destination;
	const inquiry = result instanceof Error ? undefined : result;
	const [previousInquiry, setPreviousInquiry] = useState<InquiryReview | null>(null);
	const destination = inquiry?.destination;
	const review = observeInquiry(previousInquiry, reviewingInquiry ? selectedClientId : "", destination);
	if (review !== previousInquiry) setPreviousInquiry(review);
	const inquiryBlocked = reviewingInquiry && (!destination || !review || review.needsConfirmation);
	const inquiryConflict = revisionSession.kind === "rejected" && revisionSession.conflict === "inquiry" && reviewingInquiry;
	const lockedClient = revisionSource?.revision_context.inquiry ? revisionSource.saved_document.client_name : null;

	const option = packageOptions.map((pkg) => ({
		id: String(pkg._id),
		name: pkg.name,
		value: String(pkg._id),
		season: pkg.season,
	}));

	const clientsById = new Map<string, ClientSummary>(
		allClients.map((client) => [client.id, client]),
	);
	if (revisionSource) clientsById.set(revisionSource.client_id, {
		id: revisionSource.client_id, name: revisionSource.saved_document.client_name,
	});
	for (const client of Object.values(inlineClients)) {
		clientsById.set(client.id, client);
	}
	const clientOptions = Array.from(clientsById.values(), (client) => ({
		id: client.id,
		name: client.name || "Unnamed Client",
		value: client.id,
	}));

	const currentStepIndex = STEPS.findIndex(s => s.id === currentStep);
	const handleStepClick = async (targetStep: Step) => {
		const targetIndex = STEPS.findIndex(s => s.id === targetStep);
		if (targetIndex > currentStepIndex) {
			for (const { id, fields } of STEPS.slice(0, targetIndex)) {
				const section = form.current?.querySelector(`[data-step="${id}"]`);
				if (!await trigger(fields) || section?.querySelector("input:invalid")) {
					navigate({ step: id, invalid: true });
					return;
				}
			}
		}
		setCurrentStep(targetStep);
	};

	const selectedFlight = selectedPackage?.flights.find(item => item._id === flightId);
	const staleSelection = today && selectionMode === "replace" && !unchangedLegacySelection &&
		packageId && (!selectedPackage || (flightId && !selectedFlight));
	const packageName = selectionMode === "retain"
		? revisionSource?.saved_document.package_snapshot?.name || "Package not recorded"
		: unchangedLegacySelection?.saved_document.package_snapshot?.name || catalogPackage?.name || "No package selected";
	const flight = selectionMode === "retain"
		? revisionSource?.saved_document.flight_snapshot
		: unchangedLegacySelection?.saved_document.flight_snapshot ?? selectedFlight;
	const isNewClientStep = !qid && currentStep === "basic";
	const footerGroup = isNewClientStep
		? "flex gap-2 max-lg:contents"
		: "flex flex-wrap justify-between gap-2 max-lg:w-full";
	const canSave = Boolean(qid) || currentStep === "extras" || currentStep === "review";
	const saveLabel = !qid ? (revisionEnabled ? "Save as Draft" : "Save new quotation") : revisionEnabled ? "Save new revision" : "Save changes";

	const reviewLatestPackage = async (event: React.MouseEvent<HTMLButtonElement>) => {
		reviewTrigger.current = event.currentTarget;
		setIsReviewing(true);
		try {
			const latestPackages = await convex.query(api.packages.listWithRooms, {});
			const currentId = methods.getValues("package_id");
			setSaveError(null);
			if (revisionEnabled) {
				setPackageChange({ kind: "review", catalog: latestPackages, id: currentId });
				return;
			}
			const latest = quotationPackages(latestPackages, malaysiaDate(Date.now()), unchangedLegacySelection)
				.find(pkg => pkg._id === currentId);
			setCatalog(latestPackages);
			setCurrentStep("package");
			if (!latest) {
				setValue("package_id", "");
				setValue("flight_id", "");
				setValue("selected_rooms", []);
				setReviewNotice("The selected package is no longer available. Choose another package. Your client details, notes, add-ons, and discounts are retained.");
			} else {
				const rooms = methods.getValues("selected_rooms") ?? [];
				const available = rooms.filter((room) => latest.rooms.some((option) => option.enabled && option.room_type === room.room_type));
				const removedRooms = rooms.filter((room) => !available.includes(room)).map((room) => room.room_type);
				setValue("selected_rooms", available);
				const flightRemoved = !latest.flights.some((flight) => String(flight._id) === methods.getValues("flight_id"));
				if (flightRemoved) setValue("flight_id", "");
				setReviewNotice(`Review the latest itinerary and room prices below. Your entered prices and other draft details are retained.${removedRooms.length > 0 ? ` Unavailable rooms removed: ${removedRooms.join(", ")}. Select replacements before saving.` : ""}${flightRemoved ? " The selected flight is no longer available and has been cleared. Choose another flight." : ""}`);
			}
		} catch {
			setSaveError({ message: "Could not load the latest package. Your draft is retained. Try reviewing again.", conflict: "selection" });
		} finally {
			setIsReviewing(false);
		}
	};

	const resumeAfterSignIn = () => {
		setRevisionSession(session => {
			if (session.kind === "rejected" && session.reauthenticate) return { kind: "editing" };
			if (session.kind !== "uncertain" || !session.reauthenticate) return session;
			return {
				kind: "uncertain",
				attempt: session.attempt,
				message: "Signed in. Retry this save to check the original result.",
			};
		});
		if (revisionSession.kind === "rejected") stepHeading.current?.focus();
	};

	const commitRevision = async (attempt: RevisionAttempt, recovering = false) => {
		if (revisionFlight.current) return;
		revisionFlight.current = true;
		setRevisionSession({kind: "pending", attempt});
		try {
			const result = await saveRevisionAttempt(attempt);
			setRevisionSession(finishRevisionAttempt(attempt, result, recovering));
			if (result.kind === "rejected") {
				if (result.conflict === "inquiry" && !qid) {
					setPreviousInquiry(previous => previous && { ...previous, needsConfirmation: true });
					setRetryingInquiry(true);
				}
				if (result.conflict === "stale" && qid) {
					try { const current = await convex.query(api.quotations.getQuotationFullDetails, {target_quotation_id: qid}); setStaleCurrentId(current?.revision_context.current_revision_id ?? null); } catch {}
				}
			} else if (result.kind === "saved") {
				router.push(`/quotations/review/${encodeURIComponent(result.id)}?saved=1`);
			}
		} finally { revisionFlight.current = false; }
	};

	const applyPackage = (pkg: QuotationPackage) => {
		const samePackage = methods.getValues("package_id") === pkg._id;
		if (!samePackage) {
			setValue("package_id", pkg._id, { shouldValidate: true, shouldDirty: true });
			setValue("selected_rooms", []);
			setValue("flight_id", "");
		}
		if (packageChange?.kind === "review") {
			reviewTrigger.current = null;
			if (samePackage) {
				const rooms = methods.getValues("selected_rooms") ?? [];
				setValue("selected_rooms", rooms.filter(room =>
					pkg.rooms.some(option => option.enabled && option.room_type === room.room_type)
				));
				if (!pkg.flights.some(flight => flight._id === methods.getValues("flight_id"))) {
					setValue("flight_id", "");
				}
			}
			setCatalog(packageChange.catalog);
			setSelectionMode("replace");
			if (revisionSession.kind === "rejected" && revisionSession.conflict === "selection") {
				setRevisionSession({ kind: "editing" });
			}
			setCurrentStep("package");
			setReviewNotice("Reviewed catalog selected for this draft. Check the flight, room quantities and entered prices. Save creates a new draft revision; earlier revisions stay unchanged.");
		}
		setPackageChange(null);
	};

	const onSubmit = async (data: QuotationFormValues) => {
		if (revisionEnabled) {
			if (revisionLocked || revisionFlight.current) return;
			try {
				if (!qid && (inquiryBlocked || review?.clientId !== data.client_id)) {
					throw new Error("Review the Inquiry destination before saving. Your draft is kept.");
				}
				const attempt = beginRevisionAttempt(data, revisionSource, selectionMode === "retain" ? {mode: "retain"} : {mode: "replace", catalog: catalogPackage}, crypto.randomUUID(), revisionActor ?? "", qid ? undefined : review?.destination);
				await commitRevision(attempt);
			} catch (error) { setRevisionSession({kind: "rejected", message: error instanceof Error ? error.message : "Your draft is retained. Review its details before saving."}); }
			return;
		}
		if (!qid && !createAttempt.current) {
			createAttempt.current = { requestKey: crypto.randomUUID() };
		}
		const basePayload = {
			pic_name: data.pic_name ?? "",
			branch: data.branch ?? "",
			client_id: data.client_id,
			package_id: data.package_id,
			flight_id: data.flight_id,
			notes: data.notes ?? "",
			status: data.status,
			selected_rooms: data.selected_rooms,
			adds_ons: sanitizeLineItems(data.adds_ons) ?? [],
			discounts: sanitizeLineItems(data.discounts) ?? [],
		};
		const reviewed_context = catalogPackage && catalogPackage._id === data.package_id
			? catalogPackage.creation_context
			: undefined;
		const payload = qid ? {
			...basePayload, id: data.id ?? qid, expected_quotation_token: loadedRefreshToken.current, reviewed_context,
		} : { ...basePayload, request_key: createAttempt.current?.requestKey, reviewed_context };

		setIsSubmitting(true);
		setSaveError(null);
		const result = await saveQuotation(payload, qid);
		if (!result.ok) {
			setIsSubmitting(false);
			setSaveError({
				message: result.message,
				conflict: result.staleEditor ? "stale" : result.selectionConflict ? "selection" : undefined,
			});
			return;
		}
		router.push(`/quotations/review/${encodeURIComponent(result.id)}`);
	};

	const inquiryNotice = reviewingInquiry && (
		<div id="client-inquiry" ref={inquiryConflict ? revisionAlert : undefined} tabIndex={-1}
			className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-muted-foreground">
			{result instanceof Error || inquiry === null ? <>
				<span role="alert">Couldn’t check this client’s inquiry. Your draft is safe.</span>
				<Button type="button" size="sm" variant="outline" onClick={() => setRetryingInquiry(true)}>Retry</Button>
			</> : !inquiry || !review ? <span role="status">Checking for an open inquiry…</span> : <>
				{review.needsConfirmation && (
					<p role="alert" className="w-full font-medium text-foreground">
						The inquiry for {inquiry.client_name} changed. Confirm where to save this draft.
					</p>
				)}
				<span role="status" className="flex min-w-0 flex-1 basis-60 items-start gap-2">
					<Info aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-primary" />
					{review.destination.inquiry_id
						? "This quote will be added to the client’s open inquiry."
						: "A new inquiry will be created when you save."}
				</span>
				{review.destination.inquiry_id && (
					<Link className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
						href={`/clients/${review.destination.canonical_client_id}#inquiry-${review.destination.inquiry_id}`}
						target="_blank" rel="noopener noreferrer">
						View inquiry <ArrowUpRight aria-hidden="true" className="size-4" />
						<span className="sr-only">(opens in a new tab)</span>
					</Link>
				)}
				{review.needsConfirmation && (
					<Button type="button" variant="outline" size="sm" disabled={revisionLocked} onClick={() => {
						setPreviousInquiry({ ...review, needsConfirmation: false });
						if (inquiryConflict) setRevisionSession({ kind: "editing" });
					}}>
						{review.destination.inquiry_id ? "Add to open inquiry" : "Start new inquiry"}
					</Button>
				)}
			</>}
		</div>
	);

	return (
		<div className={`workspace-page max-w-7xl space-y-4 wrap-anywhere animate-slideIn [&_:focus]:scroll-mt-24 xl:[&_:focus]:scroll-mb-24 ${
			showBreakdown && pricing.status === "ready" ? "max-xl:[&_:focus]:scroll-mb-64" : "max-xl:[&_:focus]:scroll-mb-32"
		}`}>
			<div className="flex items-center gap-4">
				<Button asChild variant="ghost" size="icon">
					<Link href="/quotations" aria-label="Back to quotations">
						<ChevronLeft aria-hidden="true" />
					</Link>
				</Button>
				<h2 className="wrap-anywhere text-xl font-bold tracking-tight md:text-2xl">
					{qid ? "Edit Quotation" : "Create Quotation"}
				</h2>
			</div>

			{revisionEnabled && qid && <p className="rounded-lg border bg-muted p-4 text-sm">{revisionSource ? `Editing ${revisionSource.reference_number}. ` : ""}Every save creates a new draft revision, even without changes. Earlier revisions and issued PDFs stay unchanged. Cancel creates no revision.</p>}
			{revisionSession.kind === "uncertain" || (revisionSession.kind === "rejected" && !inquiryConflict) ? <div ref={revisionAlert} tabIndex={-1} role="alert" className="space-y-3 rounded-lg border border-destructive p-4 text-sm"><p>{revisionSession.message}</p>
				{revisionSession.kind === "uncertain" && <Button type="button" onClick={() => { if (revisionSession.kind === "uncertain") void commitRevision(revisionSession.attempt, true); }}>Retry this save</Button>}
				{revisionSession.kind === "rejected" && revisionSession.conflict === "selection" && <Button type="button" variant="outline" onClick={reviewLatestPackage}>Review latest package</Button>}
				{revisionSession.kind === "rejected" && revisionSession.conflict === "stale" && qid && <Link className="block underline" target="_blank" rel="noopener noreferrer" href={staleCurrentId ? `/quotations/review/${staleCurrentId}` : `/quotations/${qid}/history`}>View current revision in a new tab</Link>}
				{revisionSession.reauthenticate && (
					<Dialog>
						<DialogTrigger render={<Button type="button" variant="outline" />}>Sign in again</DialogTrigger>
						<DialogContent className="max-h-[85dvh] overflow-y-auto">
							<DialogHeader>
								<DialogTitle>Sign in again</DialogTitle>
								<DialogDescription>Use the original editor’s account. Signing in keeps this draft open and does not submit it.</DialogDescription>
							</DialogHeader>
							<LoginForm onSignedIn={resumeAfterSignIn} />
						</DialogContent>
					</Dialog>
				)}
			</div> : null}
			<Dialog open={packageChange !== null} onOpenChange={open => { if (!open) setPackageChange(null); }}>
				<DialogContent
					className="max-h-[85dvh] overflow-y-auto wrap-anywhere sm:max-w-lg"
					showCloseButton={false}
					finalFocus={() => reviewTrigger.current?.isConnected ? reviewTrigger.current : packageTrigger.current ?? stepHeading.current ?? true}
				>
					<DialogHeader>
						<DialogTitle>
							{packageChange?.kind === "switch"
								? target ? `Switch to ${target.name}?` : "Package no longer available"
								: "Review catalog replacement"}
						</DialogTitle>
						<DialogDescription>
							{packageChange?.kind === "switch" && !target
								? "This package has no upcoming departures. Cancel and choose another package."
								: target && target._id !== packageId
								? "Switching packages clears the flight and all room selections, including prices and passenger counts. Notes, add-ons and discounts stay in this draft."
								: "Using the current catalog replaces saved details and removes unavailable flights and rooms. Compatible rooms keep their entered prices and passenger counts."}
						</DialogDescription>
					</DialogHeader>
					{packageChange?.kind === "review" && (
						<label className="min-w-0 text-sm">
							Current catalog package
							<select
								className="mt-1 block w-full rounded-md border border-input bg-background p-2"
								value={target?._id ?? ""}
								onChange={event => setPackageChange({ ...packageChange, id: event.target.value })}
							>
								<option value="">{reviewOptions.length ? "Choose a package" : "No packages available"}</option>
								{reviewOptions.map(pkg => <option key={pkg._id} value={pkg._id}>{pkg.name}</option>)}
							</select>
						</label>
					)}
					{target && packageChange?.kind === "review" && (
						<div className="space-y-2 text-sm">
							<p className="font-medium">{target.name} · {target.duration}</p>
							{target.flights.map(flight => <p key={flight._id}>{flight.departure_date} {flight.departure_sector} to {flight.return_date} {flight.return_sector}</p>)}
							{target.rooms.filter(room => room.enabled).map(room => <p key={room.room_type}>{room.room_type} · Catalog RM {room.price.toFixed(2)}</p>)}
						</div>
					)}
					<DialogFooter>
						<DialogClose render={<Button type="button" variant="outline" />}>
							{packageChange?.kind === "review" ? "Cancel replacement review" : "Cancel"}
						</DialogClose>
						<Button type="button" disabled={!target || revisionLocked} onClick={() => target && applyPackage(target)}>
							{packageChange?.kind === "review" ? "Use reviewed selection" : "Switch package"}
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>
			{saveError && (
				<div role="alert" className="space-y-3 rounded-lg border border-destructive bg-destructive/5 p-4 text-sm">
					<p>{saveError.message}{saveError.conflict && " No quotation was saved. Your draft is retained."}</p>
					<div className={qid ? undefined : "grid w-full grid-cols-1 sm:w-64"}>
						{saveError.conflict === "selection" ? (
							<Button type="button" variant="outline" onClick={reviewLatestPackage} disabled={isReviewing}>
								{isReviewing ? "Loading latest package..." : "Review latest package"}
							</Button>
						) : (
							<Link
								href={saveError.conflict === "stale" && qid ? `/quotations/edit/${encodeURIComponent(qid)}` : "/quotations"}
								target="_blank"
								rel="noopener noreferrer"
								className={qid ? "inline-block underline" : buttonVariants({ variant: "outline" })}
							>
								{saveError.conflict === "stale" ? "Open the latest quotation in a new tab" : "Check Quotations in a new tab"}
							</Link>
						)}
					</div>
				</div>
			)}
			{staleSelection && !revisionLocked && (
				<div role="alert" className="space-y-2 rounded-lg border border-destructive p-4 text-sm">
					<p>{selectedPackage
						? "The selected flight is no longer available. Choose another departure."
						: "The selected package has no available departures. Choose another package."} Your other entries are still here.</p>
					{currentStep !== "package" && (
						<Button type="button" variant="outline" onClick={() => setCurrentStep("package")}>Review package selection</Button>
					)}
				</div>
			)}
			{reviewNotice && <p role="status" className="rounded-lg border bg-muted p-4 text-sm">{reviewNotice}</p>}

			{!revisionEnabled && qid && stale_fields.length > 0 && (
				refreshState.status === "idle" || refreshState.status === "failure" ||
				refreshState.status === "unavailable" || refreshUnconfirmed
			) && (
				<div className="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
					<span className="mt-0.5 text-base">⚠</span>
					<div className="flex-1">
						<p className="font-medium">Verify this quotation&apos;s saved details.</p>
						<p className="text-amber-700 mt-0.5">
							Details requiring verification:{" "}
							<span className="font-medium">
								{formatStaleFields(stale_fields)}
							</span>.
							The PDF uses saved snapshot values where available.
						</p>
					</div>
					{!refreshUnconfirmed && <button
						type="button"
						className="shrink-0 rounded px-3 py-1.5 text-xs font-medium bg-amber-100 hover:bg-amber-200 text-amber-900 transition-colors"
						onClick={() => openRefreshReview()}
					>
						Refresh snapshot
					</button>}
				</div>
			)}

			{!revisionEnabled && qid && (
				<div className={refreshUnconfirmed || refreshConflict ? "space-y-3 rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-100" : "sr-only"}>
					<div role="alert" aria-atomic="true">
						{refreshConflict && (
							<>
								<h3 className="mb-1 font-semibold">Saved details changed</h3>
								<p>The saved quotation or package changed. This refresh attempt did not apply any updates. Your unsaved edits are still in the editor.</p>
								{stale_fields.length > 0 && <p className="mt-2"><strong>Details requiring verification:</strong> {formatStaleFields(stale_fields)}.</p>}
							</>
						)}
						{refreshState.status === "uncertain" && (
							<>
								<h3 className="mb-1 font-semibold">We couldn’t confirm the refresh</h3>
								<p>The saved quotation may already include the update. Your unsaved edits are still on this page. Check the saved quotation before trying again.</p>
								<p className="mt-2">
									Look for {stale_fields.length ? formatStaleFields(stale_fields) : "the affected items"} under <strong>Details requiring verification</strong> in the saved quotation. The quoted prices and total stay the same after a refresh.
								</p>
							</>
						)}
					</div>
					{refreshConflict && (
						<div className="flex flex-wrap gap-2">
							<Button ref={reviewLatestChanges} type="button" onClick={() => openRefreshReview(true)}>
								Review latest changes
							</Button>
							<Button asChild variant="outline" className="h-auto min-h-9 max-w-full whitespace-normal text-center">
								<Link href={`/quotations/review/${qid}`} prefetch={false} target="_blank" rel="noopener noreferrer">
									Open saved quotation (opens in a new tab)
								</Link>
							</Button>
						</div>
					)}
					{refreshState.status === "uncertain" && (
						<>
							<div className="flex flex-wrap gap-2">
								<Button asChild className="h-auto min-h-9 max-w-full whitespace-normal text-center">
									<Link ref={checkSavedQuotation} href={`/quotations/review/${qid}`} prefetch={false} target="_blank" rel="noopener noreferrer">
										Check saved quotation (opens in a new tab)
									</Link>
								</Button>
								<Button type="button" variant="outline" onClick={() => openRefreshReview()}>
									Review refresh again
								</Button>
							</div>
							{refreshState.httpStatus && <p className="text-xs">The server reported HTTP {refreshState.httpStatus}.</p>}
						</>
					)}
				</div>
			)}

			{!revisionEnabled && qid && refreshState.status !== "idle" && refreshState.status !== "uncertain" && refreshState.status !== "conflict" && (
				<div
					role={refreshState.status === "failure" || refreshState.status === "unavailable" ? "alert" : refreshState.status === "review" ? undefined : "status"}
					className="rounded-lg border bg-muted p-4 text-sm space-y-2"
				>
					{refreshState.status === "review" && (
						<h3 ref={refreshReviewHeading} tabIndex={-1} className="rounded-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
							Review snapshot changes
						</h3>
					)}
					<p>
						{refreshState.status === "pending"
							? "Refreshing the saved snapshot. Your entries are kept on this page."
							: refreshState.status === "success"
								? "Snapshot refreshed. Existing quoted prices, passenger counts, add-ons, discounts, and totals were kept."
								: refreshState.status === "reviewing" ? "Loading the saved quotation and current catalog for review. Nothing has been refreshed." : refreshState.status === "review" ? "Review the saved selection and current details. Your draft stays on this page." : refreshState.message}
					</p>
					{refreshState.status === "review" && <div className="space-y-3">
						<p><strong>Saved package:</strong> {refreshState.review.saved_package}<br /><strong>Saved flight:</strong> {refreshState.review.saved_flight}</p>
						<p><strong>Current package:</strong> {refreshState.review.current_package}<br /><strong>Current flight:</strong> {refreshState.review.current_flight}</p>
						{refreshState.review.changes.length ? <ul className="space-y-2">{refreshState.review.changes.map(change => <li key={change.label}><strong>{change.label}</strong><p className="whitespace-pre-wrap">Saved: {change.saved}</p><p className="whitespace-pre-wrap">Current: {change.current}</p></li>)}</ul> : <p>No material snapshot differences found.</p>}
						<p>Confirming refresh updates these details on the saved quotation immediately. It preserves quoted prices, passenger counts, add-ons, discounts, and totals.</p>
						<div className="flex flex-wrap gap-2">
							<Button type="button" onClick={handleRefreshSnapshot}>Confirm refresh</Button>
							<Button type="button" variant="outline" onClick={() => setRefreshState({ status: "idle" })}>Cancel</Button>
						</div>
					</div>}
					{(refreshState.status === "failure" || refreshState.status === "unavailable" || refreshState.status === "success") && (
						<p>
							<Link href={`/quotations/review/${qid}`} target="_blank" rel="noopener noreferrer" className="underline font-medium">
								View saved quotation (opens in a new tab)
							</Link>
							{" "}to verify its details. Unsaved entries on this page are not included.
						</p>
					)}
				</div>
			)}

			{!revisionEnabled && qid && !snapshot_version_known && (
				<div className="flex items-center gap-2 rounded-lg border border-gray-200 bg-gray-50 px-4 py-2 text-xs text-gray-500">
					<span>🕐</span>
					Some saved snapshot values are unavailable. Verify the current details.
				</div>
			)}

			<form
				id="quotation-form"
				className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_19rem] xl:gap-x-6"
				onFocus={(event) => {
					if (event.currentTarget.contains(event.target) && event.target.matches(":focus-visible")) {
						event.target.scrollIntoView({ block: "nearest" });
					}
				}}
				ref={form}
				onInvalid={event => {
					if (!(event.target instanceof HTMLInputElement) || event.target.form !== event.currentTarget) return;
					event.preventDefault();
					const first = event.currentTarget.querySelector("input:invalid");
					if (first !== event.target) return;
					const id = first.closest<HTMLElement>("[data-step]")?.dataset.step;
					const step = STEPS.find(s => s.id === id);
					if (step) navigate({ step: step.id, invalid: true });
				}}
				onSubmit={async event => {
					event.preventDefault();
					if (!canSave || inquiryBlocked || submissionPending.current || revisionLocked || isSubmitting) return;
					submissionPending.current = true;
					try {
						await handleSubmit(onSubmit, errors => {
							const step = STEPS.find(s => s.fields.some(field => errors[field]));
							if (step) navigate({ step: step.id, invalid: true });
						})(event);
					} finally {
						submissionPending.current = false;
					}
				}}
			>
				<nav aria-label="Quotation steps" className="grid grid-cols-4 rounded-xl border bg-card p-1 shadow-(--shadow-card)">
					{STEPS.map((step, index) => (
						<button
							key={step.id}
							type="button"
							aria-current={step.id === currentStep ? "step" : undefined}
							aria-label={step.id === "extras" ? undefined : `${index + 1}. ${step.label}`}
							disabled={revisionLocked || isSubmitting}
							onClick={() => handleStepClick(step.id)}
							className="flex min-h-11 cursor-pointer flex-col items-center justify-center gap-1 rounded-lg px-1 text-xs font-medium text-muted-foreground hover:bg-surface-hover aria-[current=step]:font-semibold aria-[current=step]:bg-accent aria-[current=step]:text-accent-foreground sm:flex-row sm:gap-2 sm:text-sm"
						>
							<span className="tabular-nums">{`${index + 1}.`}</span>
							<span className="lg:hidden">
								{step.short}
								{step.id === "extras" && <span className="sr-only"> ({step.label})</span>}
							</span>
							<span className="hidden lg:inline">{step.label}</span>
						</button>
					))}
				</nav>
				<fieldset
					disabled={revisionLocked || isSubmitting}
					className="min-w-0 [&_[role=combobox]]:h-auto [&_[role=combobox]]:min-h-9 [&_[role=combobox]]:whitespace-normal"
					onKeyDown={(event) => {
						if (
							event.key === "Enter" &&
							!event.nativeEvent.isComposing &&
							event.target instanceof HTMLInputElement &&
							event.target.form === event.currentTarget.form
						) {
							event.preventDefault();
						}
					}}
				>
				<FormProvider {...methods}>
					<Card className={isNewClientStep ? "max-sm:gap-4 max-sm:py-4" : undefined}>
						<CardHeader className="max-sm:px-4">
							<h3 ref={stepHeading} tabIndex={-1} className="scroll-mt-24 rounded-sm text-lg font-semibold">
								{STEPS[currentStepIndex].label}
							</h3>
							<CardDescription className={isNewClientStep ? "max-sm:hidden" : undefined}>
								{currentStep === "basic" &&
									"Enter the client and person in charge details."}
								{currentStep === "package" &&
									"Select a travel package and room configuration."}
								{currentStep === "extras" &&
									"Add optional items and discounts."}
								{currentStep === "review" && "Check the draft before saving. You can edit any section."}
							</CardDescription>
						</CardHeader>
						<CardContent className="space-y-6 max-sm:px-4">
							{/* Step 1: Basic Details */}
							<div
								data-step="basic"
								className={
									currentStep === "basic"
										? "grid grid-cols-1 md:grid-cols-2 gap-4"
										: "hidden"
								}
							>
								{/* Client Name */}
								<Controller
									name="client_id"
									control={methods.control}
									render={({ field, fieldState }) => (
										<Field
											data-invalid={fieldState.invalid}
											className="col-span-full"
										>
											<div className="flex flex-wrap items-center justify-between gap-2">
												<FieldLabel htmlFor="client_id">Client Name</FieldLabel>
												{lockedClient === null && (
													<CreateClientModal
														onSuccess={(client) => {
															setInlineClients((clients) => ({
																...clients,
																[client.id]: client,
															}));
															if (inquiryConflict) setRevisionSession({ kind: "editing" });
															field.onChange(client.id);
														}}
													/>
												)}
											</div>
											{lockedClient !== null ? <>
												<Input id="client_id" value={lockedClient} readOnly />
												<FieldDescription>To correct the client, close this option and create a quotation for the correct client.</FieldDescription>
											</> : <SearchableDropdown
												triggerProps={{
													id: "client_id",
													ref: field.ref,
													"aria-invalid": fieldState.invalid,
													"aria-describedby": fieldState.invalid ? "client-error" : reviewingInquiry && currentStep === "basic" ? "client-inquiry" : undefined,
												}}
												options={clientOptions}
												placeholder="Select a client"
												optionValueKey="id"
												optionsLabelKey="name"
												value={field.value}
												handleSelect={(selectedId) => {
													if (inquiryConflict) setRevisionSession({ kind: "editing" });
													field.onChange(selectedId);
												}}
											/>}
											{currentStep === "basic" && inquiryNotice}
											{fieldState.invalid && (
												<FieldError id="client-error" errors={[fieldState.error]} />
											)}
										</Field>
									)}
								/>
								{/* PIC Name */}
								<Controller
									name="pic_name"
									control={methods.control}
									render={({ field, fieldState }) => (
										<Field data-invalid={fieldState.invalid}>
											<FieldLabel htmlFor="pic_name">PIC Name</FieldLabel>
											<Input
												{...field}
												id="pic_name"
												aria-invalid={fieldState.invalid}
												placeholder="Enter PIC Name"
												autoComplete="off"
											/>
											{fieldState.invalid && (
												<FieldError errors={[fieldState.error]} />
											)}
										</Field>
									)}
								/>

								<Controller
									name="branch"
									control={methods.control}
									render={({ field, fieldState }) => (
										<Field data-invalid={fieldState.invalid}>
											<FieldLabel htmlFor="branch">Branch</FieldLabel>
											<Input
												{...field}
												id="branch"
												aria-invalid={fieldState.invalid}
												placeholder="Enter Branch"
												autoComplete="off"
											/>
											{fieldState.invalid && (
												<FieldError errors={[fieldState.error]} />
											)}
										</Field>
									)}
								/>

								{/* Notes */}
								<Controller
									name="notes"
									control={methods.control}
									render={({ field, fieldState }) => (
										<Field
											data-invalid={fieldState.invalid}
											className="col-span-full"
										>
											<FieldLabel htmlFor="notes">Notes</FieldLabel>
											<Input
												{...field}
												id="notes"
												aria-invalid={fieldState.invalid}
												placeholder="Optional notes"
												autoComplete="off"
											/>
										</Field>
									)}
								/>
							</div>

							{/* Step 2: Package Selection */}
							<div
								data-step="package"
								className={currentStep === "package" ? "space-y-6" : "hidden"}
							>
								{selectionMode === "retain" && revisionSource ? <div className="space-y-4">
									<p className="font-medium">Retained saved selection</p><p>{revisionSource.saved_document.package_snapshot?.name || "Package not recorded"}</p>
									<p className="text-sm">{revisionSource.saved_document.flight_snapshot ? `${revisionSource.saved_document.flight_snapshot.departure_date} ${revisionSource.saved_document.flight_snapshot.departure_sector} to ${revisionSource.saved_document.flight_snapshot.return_date} ${revisionSource.saved_document.flight_snapshot.return_sector}` : "Flight details not recorded"}</p>
									{revisionSource.selected_rooms.map((room, index) => (
										<SavedRoom key={room.source_item_id} index={index} name={room.room_type} />
									))}
									<Button type="button" variant="outline" className="h-auto max-w-full whitespace-normal" onClick={reviewLatestPackage} disabled={isReviewing}>{isReviewing ? "Loading catalog..." : "Review catalog to replace selection"}</Button>
								</div> : <>
								{unchangedLegacySelection && today && !selectedPackage && (
									<p className="text-sm"><strong>Saved selection</strong> · {packageName}{flight && ` · ${flight.departure_date} to ${flight.return_date}`}</p>
								)}
								<Controller
									name="package_id"
									control={methods.control}
									render={({ field, fieldState }) => (
										<Field
											data-invalid={fieldState.invalid}
											className="col-span-full"
										>
											<FieldLabel htmlFor="package_id">
												Select Package
											</FieldLabel>

											<SearchableDropdown
												triggerProps={{
													id: "package_id",
													ref: node => {
														field.ref(node);
														packageTrigger.current = node;
													},
													"aria-invalid": fieldState.invalid,
													"aria-describedby": fieldState.invalid ? "package-error" : undefined,
												}}
												options={option}
												placeholder={today && !packageOptions.length ? "No packages available" : "Select a package"}
												disabled={!packageOptions.length}
												optionValueKey="id"
												optionsLabelKey="name"
												value={field.value}
												renderOption={(pkgOption) => (
													<div className="flex min-w-0 items-center justify-between w-full gap-2">
														<span className="truncate">{pkgOption.name}</span>
														<SeasonBadge
															season={String(pkgOption.season ?? "")}
														/>
													</div>
												)}
												renderSelected={(pkgOption) => (
													<div className="flex min-w-0 items-center justify-between w-full gap-2">
														<span className="truncate">
															{pkgOption?.name ?? "Select a package"}
														</span>
														<SeasonBadge
															season={String(pkgOption?.season ?? "")}
														/>
													</div>
												)}
												handleSelect={(selectedId) => {
													const pkg = packageOptions.find(option => option._id === selectedId);
													if (!pkg || pkg._id === field.value) return;
													if (field.value) {
														reviewTrigger.current = null;
														setPackageChange({ kind: "switch", id: pkg._id });
													} else {
														applyPackage(pkg);
													}
												}}
											/>
											{fieldState.invalid && (
												<FieldError id="package-error">Select a package to continue.</FieldError>
											)}
										</Field>
									)}
								/>

								<FlightSelection selectedPackage={selectedPackage} />

								<HotelSelection selectedPackage={selectedPackage} revisionEnabled={revisionEnabled} />
								{revisionEnabled && <Button type="button" variant="outline" className="h-auto max-w-full whitespace-normal" onClick={reviewLatestPackage} disabled={isReviewing}>Review latest catalog</Button>}
								</>}
							</div>

							{/* Step 3: Add-ons & Discounts */}
							<div
								data-step="extras"
								className={currentStep === "extras" ? "space-y-8" : "hidden"}
							>
								<ExtrasSection name="adds_ons" />
								<Separator />
								<ExtrasSection name="discounts" />
							</div>
							{currentStep === "review" && (
								<DraftReview
									client={clientsById.get(selectedClientId)?.name}
									packageName={packageName}
									flight={flight ? [flight.flight, flight.departure_date, flight.departure_sector, "to", flight.return_date, flight.return_sector].filter(Boolean).join(" ") : "Flight details not recorded"}
									onEdit={setCurrentStep}
								/>
							)}
							{currentStep !== "basic" && inquiryBlocked && inquiryNotice}
						</CardContent>

						<CardFooter className="flex flex-wrap justify-between gap-3 border-t max-sm:px-4">
							<div className={footerGroup}>
								<Button
									type="button"
									variant="outline"
									onClick={() => setCurrentStep(STEPS[currentStepIndex - 1].id)}
									className={currentStep === "basic" ? "hidden" : undefined}
									disabled={currentStep === "basic"}
								>
									<ChevronLeft aria-hidden="true" />
									Previous
								</Button>
								{currentStep !== "review" && (
									<Button type="button" variant="outline" onClick={() => handleStepClick("review")}>
										Review now
									</Button>
								)}
							</div>
							<div className={footerGroup}>
								<Button asChild variant="ghost" className="px-3 lg:px-4">
									<Link href={qid ? `/quotations/review/${qid}` : "/quotations"}>
										Cancel
									</Link>
								</Button>
								<Button
									type="button"
									variant={qid ? "outline" : "default"}
									className={currentStep === "extras" || currentStep === "review" ? "hidden" : undefined}
									onClick={() => handleStepClick(STEPS[currentStepIndex + 1].id)}
								>
									Next
									<ChevronRight aria-hidden="true" />
								</Button>
								<Button
									type="submit"
									className={!canSave ? "hidden" : "ml-auto lg:ml-0"}
									hidden={!canSave}
									disabled={isSubmitting || revisionLocked || inquiryBlocked}
								>
									{isSubmitting || revisionSession.kind === "pending" ? (
										<>
											<svg
												className="animate-spin h-4 w-4"
												xmlns="http://www.w3.org/2000/svg"
												fill="none"
												viewBox="0 0 24 24"
												aria-hidden="true"
											>
												<circle
													className="opacity-25"
													cx="12"
													cy="12"
													r="10"
													stroke="currentColor"
													strokeWidth="4"
												/>
												<path
													className="opacity-75"
													fill="currentColor"
													d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
												/>
											</svg>
											Saving...
										</>
									) : (
										<>
											<Save aria-hidden="true" />
											{saveLabel}
										</>
									)}
								</Button>
							</div>
						</CardFooter>
					</Card>
				</FormProvider>
				</fieldset>
				<aside aria-label="Quotation summary" className={`${isNewClientStep ? (pricing.status === "empty" ? "max-xl:hidden" : "") : "sticky bottom-0"} xl:sticky z-5 self-end rounded-xl border bg-card p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-(--shadow-card) xl:col-start-2 xl:row-start-1 xl:row-span-2 xl:top-20 xl:bottom-auto xl:self-start xl:space-y-4 xl:p-5`}>
					<div className="hidden space-y-3 xl:block">
						<h3 className="font-semibold">Quotation summary</h3>
						<Separator />
						<p className="wrap-anywhere text-sm">{clientsById.get(selectedClientId)?.name || "No client selected"}</p>
						<p className="text-sm text-muted-foreground">
							{packageName}
						</p>
					</div>
					<div className="space-y-2 text-sm wrap-anywhere tabular-nums">
						<div id="draft-breakdown" className={showBreakdown ? "block" : "hidden xl:block"}>
							{pricing.status === "ready" && (
								<dl className="space-y-2 pb-2">
									<div className="flex justify-between gap-2"><dt>Rooms · {pricing.pax} pax</dt><dd>{formatCurrency(pricing.rooms)}</dd></div>
									<div className="flex justify-between gap-2"><dt>Add-ons</dt><dd>{formatCurrency(pricing.addons)}</dd></div>
									<div className="flex justify-between gap-2"><dt>Discounts</dt><dd>{formatCurrency(pricing.discounts)}</dd></div>
								</dl>
							)}
						</div>
						{initialData && (
							<p className="flex justify-between gap-2 text-muted-foreground">
								<span>Saved total</span>
								<span>{formatCurrency(initialData.saved_document.total_amount)}</span>
							</p>
						)}
						<div className="flex items-center justify-between gap-2 xl:rounded-lg xl:bg-accent xl:p-4 xl:text-accent-foreground">
							<div role="status" aria-atomic="true">
								Draft total
								<strong className="block xl:text-lg">
									{pricing.status === "ready" ? formatCurrency(pricing.total)
										: pricing.status === "empty" ? "Select a room" : "Check prices and quantities"}
								</strong>
							</div>
							{pricing.status === "ready" && (
								<Button type="button" variant="outline" className="min-h-11 xl:hidden" aria-controls="draft-breakdown"
									aria-expanded={showBreakdown} onClick={() => setShowBreakdown(!showBreakdown)}>
									{showBreakdown ? "Hide details" : "Breakdown"}
								</Button>
							)}
						</div>
					</div>
				</aside>
			</form>
		</div>
	);
}
