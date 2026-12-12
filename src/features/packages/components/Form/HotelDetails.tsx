"use client";

import { ChevronRight } from "lucide-react";
import { Controller, useFieldArray, useFormContext } from "react-hook-form";
import { Button } from "~/components/ui/button";
import {
	Card,
	CardContent,
	CardFooter,
} from "~/components/ui/card";
import { Field, FieldError, FieldLabel } from "~/components/ui/field";
import { Input } from "~/components/ui/input";
import { TreeSelect } from "~/components/ui/tree-select";
import type { IPackageDetails } from "../../schema";

const MEAL_OPTIONS = [
	{
		label: "FULLBOARD",
		value: "FULLBOARD",
		nodes: [
			{ label: "BREAKFAST", value: "BREAKFAST" },
			{ label: "LUNCH", value: "LUNCH" },
			{ label: "DINNER", value: "DINNER" },
		],
	},
] as const;

export default function HotelDetails({
	currentStep,
	goToNextStep,
	goToPreviousStep,
	renderCardHeader,
}: {
	currentStep: string;
	goToNextStep: () => void;
	goToPreviousStep: () => void;
	renderCardHeader: (
		title: string,
		description: string,
		stepKey: string,
	) => React.ReactNode;
}) {
	const { control, setValue, watch } = useFormContext<IPackageDetails>();
	const { fields } = useFieldArray({
		control,
		name: "hotels",
	});
	const hotelsState = watch("hotels");

	return (
		<div hidden={currentStep !== "hotels"} className="space-y-4">
			<Card>
				{renderCardHeader(
					"Hotels & Meals",
					"Select hotels for each city and specify included meals.",
					"hotels",
				)}
				<CardContent className="grid grid-cols-1 gap-4">
					{fields.map((hotel, index) => {
						const hotelData = hotelsState?.[index] ?? hotel;
						const hotelLabel =
							hotelData.hotel_type?.charAt(0).toUpperCase() +
							hotelData.hotel_type?.slice(1);

						return (
							<Card key={hotel.id} className="gap-3 py-3">
								<button
									type="button"
									aria-pressed={hotelData.enabled}
									className="mx-3 flex flex-wrap items-center justify-between gap-2 rounded-md p-2 text-left font-semibold hover:bg-surface-raised"
									onClick={() => {
										setValue(`hotels.${index}.enabled`, !hotelData.enabled, {
											shouldDirty: true,
											shouldValidate: true,
										});
									}}
								>
									Hotel {hotelLabel}
									<span className={`rounded-full px-2 py-1 text-xs font-medium ${hotelData.enabled ? "bg-accent text-accent-foreground" : "bg-muted text-muted-foreground"}`}>
										{hotelData.enabled ? "Enabled" : "Disabled"}
									</span>
								</button>
								{hotelData.enabled && (
									<CardContent className="space-y-4">
										<Controller
											name={`hotels.${index}.name`}
											control={control}
											render={({ field, fieldState }) => (
												<Field data-invalid={fieldState.invalid}>
													<FieldLabel htmlFor={`hotels.${index}.name`}>
														Hotel Name
													</FieldLabel>
													<Input
														{...field}
														id={`hotels.${index}.name`}
														aria-invalid={fieldState.invalid}
														placeholder={
															hotelData.placeholder ||
															`Enter ${hotelLabel} hotel name...`
														}
														autoComplete="off"
													/>
													{fieldState.invalid && (
														<FieldError errors={[fieldState.error]} />
													)}
												</Field>
											)}
										/>

										<Controller
											name={`hotels.${index}.meals`}
											control={control}
											render={({ field, fieldState }) => (
												<Field data-invalid={fieldState.invalid}>
													<FieldLabel htmlFor={`hotels.${index}.meals`}>
														Included meals
													</FieldLabel>
													<div>
														<TreeSelect
															id={field.name}
															options={MEAL_OPTIONS}
															value={(field.value ?? []) as string[]}
															onChange={field.onChange}
															placeholder="Select meals included..."
														/>
													</div>
													{fieldState.invalid && (
														<FieldError errors={[fieldState.error]} />
													)}
												</Field>
											)}
										/>
									</CardContent>
								)}
							</Card>
						);
					})}
				</CardContent>
				<CardFooter className="flex justify-between">
					<Button variant="ghost" type="button" onClick={goToPreviousStep}>
						Previous
					</Button>
					<Button type="button" onClick={goToNextStep}>
						Next <ChevronRight className="w-4 h-4 ml-2" />
					</Button>
				</CardFooter>
			</Card>
		</div>
	);
}
