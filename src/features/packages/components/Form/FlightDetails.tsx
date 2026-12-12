"use client";

import { ChevronLeft, ChevronRight, Plane, Plus, Trash2 } from "lucide-react";
import { Controller, useFieldArray, useFormContext } from "react-hook-form";
import { DatePicker } from "~/components/DatePicker";
import { Button } from "~/components/ui/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardFooter,
	CardHeader,
	CardTitle,
} from "~/components/ui/card";
import { Field } from "~/components/ui/field";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";

import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "~/components/ui/select";
import type { IPackageDetailsForm } from "../../schema";

const AIRLINES = [
	{ value: "MALAYSIA AIRLINES", label: "Malaysia Airlines" },
	{ value: "SAUDI AIRLINES", label: "Saudi Airlines" },
	{ value: "OMAN AIR", label: "Oman Air" },
	{ value: "EMIRATES", label: "Emirates" },
	{ value: "AIRASIA", label: "AirAsia" },
];

const MONTHS = [
	{ value: "JAN", label: "January" },
	{ value: "FEB", label: "February" },
	{ value: "MAR", label: "March" },
	{ value: "APR", label: "April" },
	{ value: "MAY", label: "May" },
	{ value: "JUN", label: "June" },
	{ value: "JUL", label: "July" },
	{ value: "AUG", label: "August" },
	{ value: "SEP", label: "September" },
	{ value: "OCT", label: "October" },
	{ value: "NOV", label: "November" },
	{ value: "DEC", label: "December" },
];

export default function FlightDetails({
	currentStep,
	goToNextStep,
	goToPreviousStep,
}: {
	currentStep: string;
	goToNextStep: () => void;
	goToPreviousStep: () => void;
}) {
	const { control } = useFormContext<IPackageDetailsForm>();
	const { fields, append, remove } = useFieldArray<IPackageDetailsForm>({
		control,
		name: "flights",
	});

	const handleAddFlight = () => {
		append({
			year_key: "",
			pakej: "",
			code: "",
			month: "",
			departure: "",
			return: "",
			package_name: "",
			sector_departure: "",
			sector_return: "",
		});
	};

	return (
		<Card hidden={currentStep !== "flights"}>
			<CardHeader>
				<CardTitle>
					<div className="flex flex-wrap justify-between items-center gap-2">
						<span>Flight Schedule</span>
						<Button
							type="button"
							variant="outline"
							size="sm"
							onClick={handleAddFlight}
							className="gap-2"
						>
							<Plus className="w-4 h-4" />
							Add Flight
						</Button>
					</div>
				</CardTitle>
				<CardDescription>
					Each flight needs valid departure and return dates. Airline, month, and sectors are optional. Remove an unfinished flight to save without it.
				</CardDescription>
			</CardHeader>

			<CardContent className="space-y-4">
				{fields.length === 0 ? (
					<div className="flex flex-col items-center justify-center py-12 text-center border-2 border-dashed rounded-lg">
						<Plane className="w-12 h-12 text-muted-foreground mb-4" />
						<p className="text-muted-foreground mb-4">
							No flight schedules added yet
						</p>
						<Button
							type="button"
							variant="outline"
							onClick={handleAddFlight}
							className="gap-2"
						>
							<Plus className="w-4 h-4" />
							Add Your First Flight
						</Button>
					</div>
				) : (
					fields.map((field, index) => (
						<div
							key={field.id}
							className="@container space-y-4 rounded-lg border bg-muted/30 p-4"
						>
							<div className="flex items-center justify-between">
								<span className="font-medium text-sm text-muted-foreground">
									Flight #{index + 1}
								</span>
								<Button
									type="button"
									variant="ghost"
									size="icon"
									aria-label={`Remove flight ${index + 1}`}
									onClick={() => remove(index)}
									className="h-8 w-8 text-destructive hover:text-destructive hover:bg-destructive/10"
								>
									<Trash2 className="w-4 h-4" />
								</Button>
							</div>

							{/* Hidden ID field for existing entries */}
							<Controller
								name={`flights.${index}._id`}
								control={control}
								render={({ field: idField }) => (
									<input type="hidden" {...idField} />
								)}
							/>

							{/* Airline + Month row */}
							<div className="grid grid-cols-1 gap-4 @min-[20rem]:grid-cols-2">
								{/* Airline Select */}
								<Controller
									name={`flights.${index}.code`}
									control={control}
									render={({ field: airlineField }) => (
										<Field>
											<Label htmlFor={airlineField.name}>Airline (optional)</Label>
											<Select
												value={airlineField.value}
												onValueChange={airlineField.onChange}
											>
												<SelectTrigger id={airlineField.name} className="w-full">
													<SelectValue placeholder="Select airline" />
												</SelectTrigger>
												<SelectContent>
													{AIRLINES.map((airline) => (
														<SelectItem key={airline.value} value={airline.value}>
															{airline.label}
														</SelectItem>
													))}
												</SelectContent>
											</Select>
										</Field>
									)}
								/>

								{/* Month Select */}
								<Controller
									name={`flights.${index}.month`}
									control={control}
									render={({ field: monthField, fieldState }) => (
										<Field data-invalid={fieldState.invalid}>
											<Label htmlFor={monthField.name}>Month (optional)</Label>
											<Select
												value={monthField.value}
												onValueChange={monthField.onChange}
											>
												<SelectTrigger id={monthField.name} className="w-full">
													<SelectValue placeholder="Select month" />
												</SelectTrigger>
												<SelectContent>
													{MONTHS.map((month) => (
														<SelectItem key={month.value} value={month.value}>
															{month.label}
														</SelectItem>
													))}
												</SelectContent>
											</Select>
											{fieldState.error && (
												<p className="text-xs text-destructive mt-1">
													{fieldState.error.message}
												</p>
											)}
										</Field>
									)}
								/>
							</div>

							{/* Dates + Sectors */}
							<div className="grid grid-cols-1 gap-4 @min-[20rem]:grid-cols-2 @min-[44rem]:grid-cols-4">
								{/* Departure Date */}
								<Controller
									name={`flights.${index}.departure`}
									control={control}
									render={({ field: dateField, fieldState }) => (
										<Field data-invalid={fieldState.invalid}>
											<Label htmlFor={dateField.name}>Departure Date</Label>
											<DatePicker
												id={dateField.name} triggerRef={dateField.ref}
												invalid={fieldState.invalid}
												value={dateField.value}
												onChange={dateField.onChange}
												placeholder="Select date"
											/>
											{fieldState.error && (
												<p className="text-xs text-destructive mt-1">
													{fieldState.error.message}
												</p>
											)}
										</Field>
									)}
								/>

								{/* Departure Sector */}
								<Controller
									name={`flights.${index}.sector_departure`}
									control={control}
									render={({ field: sectorField, fieldState }) => (
										<Field data-invalid={fieldState.invalid}>
											<Label htmlFor={sectorField.name}>Departure Sector (optional)</Label>
											<Input
												{...sectorField} id={sectorField.name}
												placeholder="e.g., KUL-JED"
												className="w-full"
												maxLength={10}
											/>
											{fieldState.error && (
												<p className="text-xs text-destructive mt-1">
													{fieldState.error.message}
												</p>
											)}
										</Field>
									)}
								/>

								{/* Return Date */}
								<Controller
									name={`flights.${index}.return`}
									control={control}
									render={({ field: dateField, fieldState }) => (
										<Field data-invalid={fieldState.invalid}>
											<Label htmlFor={dateField.name}>Return Date</Label>
											<DatePicker
												id={dateField.name} triggerRef={dateField.ref}
												invalid={fieldState.invalid}
												value={dateField.value}
												onChange={dateField.onChange}
												placeholder="Select date"
											/>
											{fieldState.error && (
												<p className="text-xs text-destructive mt-1">
													{fieldState.error.message}
												</p>
											)}
										</Field>
									)}
								/>

								{/* Return Sector */}
								<Controller
									name={`flights.${index}.sector_return`}
									control={control}
									render={({ field: sectorField, fieldState }) => (
										<Field data-invalid={fieldState.invalid}>
											<Label htmlFor={sectorField.name}>Return Sector (optional)</Label>
											<Input
												{...sectorField} id={sectorField.name}
												placeholder="e.g., JED-KUL"
												className="w-full"
												maxLength={10}
											/>
											{fieldState.error && (
												<p className="text-xs text-destructive mt-1">
													{fieldState.error.message}
												</p>
											)}
										</Field>
									)}
								/>
							</div>
						</div>
					))
				)}
			</CardContent>

			<CardFooter className="flex justify-between">
				<Button variant="outline" type="button" onClick={goToPreviousStep}>
					<ChevronLeft className="w-4 h-4 mr-2" /> Previous
				</Button>
				<Button type="button" onClick={goToNextStep}>
					Next <ChevronRight className="w-4 h-4 ml-2" />
				</Button>
			</CardFooter>
		</Card>
	);
}
