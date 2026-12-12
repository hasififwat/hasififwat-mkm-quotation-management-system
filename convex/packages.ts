import { readCurrentQuotations } from "./lib/currentQuotations";
import { currentOptionState } from "./lib/inquiryLifecycle";
import { packageEditToken, readPackageEditSnapshot, requireCurrentPackageEdit } from "./lib/packageEditSnapshot";
import { requireQuotationReferencesPreserved } from "./lib/packageReferences";
import { requirePrices, requireFlightDates } from "../src/domain/submission-validation";
import { quotationSelectionContext } from "../src/domain/quotation-selection-context";
import { isSupportedUmrahYear } from "../src/domain/umrah-years";
import { QUOTATION_STATUSES } from "../src/domain/quotation-status";
import { ConvexError, v } from "convex/values";
import { packageSyncKey, PACKAGE_SYNC_CONFLICT_MESSAGE } from "../src/domain/package-sync-intent";
import { assertUniqueCsvHotelTypes, hotelsEqual, mergeCsvHotels, normalizedMealsKey, type PackageHotelState } from "../src/domain/package-sync-hotels";
import { mutation, query, type QueryCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";

async function requirePackageAccess(ctx: Pick<QueryCtx, "auth">): Promise<void> {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) throw new Error("Not authenticated");
}

function dedupeById<T extends { _id: string }>(items: T[]): T[] {
  return Array.from(new Map(items.map((item) => [item._id, item])).values());
}

function requireSupportedUmrahYear(year: string) {
  if (!isSupportedUmrahYear(year)) throw new Error("Choose a supported Umrah year");
}

export const list = query({
  args: {},
  handler: async (ctx) => {
    await requirePackageAccess(ctx);
    return await ctx.db.query("packages").collect();
  },
});

export const listWithQuotationCounts = query({
  args: {},
  handler: async (ctx) => {
    await requirePackageAccess(ctx);
    const [packages, quotations, revisions] = await Promise.all([
      ctx.db.query("packages").collect(),
      readCurrentQuotations(ctx),
      ctx.db.query("quotations").collect(),
    ]);
    const currentIds = new Set(quotations.map(q => String(q._id)));
    const historicalCounts = new Map<string, number>();
    for (const revision of revisions) {
      if (currentIds.has(String(revision._id))) continue;
      historicalCounts.set(revision.package_id, (historicalCounts.get(revision.package_id) ?? 0) + 1);
    }

    const statuses = await Promise.all(quotations.map(async quotation => ({
      packageId: quotation.package_id,
      status: (await currentOptionState(ctx, quotation))?.status ?? quotation.status,
    })));
    const statusesByPackage = new Map<string, (typeof statuses)[number]["status"][]>();
    for (const { packageId, status } of statuses) {
      const bucket = statusesByPackage.get(packageId) ?? [];
      bucket.push(status);
      statusesByPackage.set(packageId, bucket);
    }

    return packages
      .map((pkg) => {
        const qs = statusesByPackage.get(String(pkg._id)) ?? [];
        const by_status = Object.fromEntries(
          QUOTATION_STATUSES.map((s) => [s, qs.filter((status) => status === s).length])
        ) as Record<typeof QUOTATION_STATUSES[number], number>;
        return {
          id: String(pkg._id),
          name: pkg.name,
          year: pkg.year,
          season: pkg.season ?? null,
          status: pkg.status,
          total: qs.length,
          historical_total: historicalCounts.get(String(pkg._id)) ?? 0,
          by_status,
        };
      })
      .sort((a, b) => b.total - a.total);
  },
});

export const listWithRooms = query({
  args: {
    searchTerm: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await requirePackageAccess(ctx);
    let packages = await ctx.db.query("packages").collect();

    // Exclude archived packages
    packages = packages.filter((pkg) => !pkg.archived);

    // Filter by search term if provided
    if (args.searchTerm && args.searchTerm.trim() !== "") {
      const searchLower = args.searchTerm.toLowerCase();
      packages = packages.filter((pkg) =>
        pkg.name.toLowerCase().includes(searchLower)
      );
    }
    const packageRooms = await ctx.db.query("package_rooms").collect();
    const packageFlights = await ctx.db.query("package_flights").collect();
    const packageHotels = await ctx.db.query("package_hotels").collect();
    const packageMeals = await ctx.db.query("package_meals").collect();

    const roomsByPackageId = new Map<(typeof packageRooms)[number]["package_id"], (typeof packageRooms)[number][]>();
    const flightsByPackageId = new Map<(typeof packageFlights)[number]["package_id"], (typeof packageFlights)[number][]>();
    const hotelsByPackageId = new Map<(typeof packageHotels)[number]["package_id"], (typeof packageHotels)[number][]>();
    const mealsByPackageHotelId = new Map<(typeof packageMeals)[number]["package_hotel_id"], (typeof packageMeals)[number][]>();

    for (const room of packageRooms) {
      const existingRooms = roomsByPackageId.get(room.package_id);

      if (existingRooms) {
        existingRooms.push(room);
      } else {
        roomsByPackageId.set(room.package_id, [room]);
      }
    }

    for (const flight of packageFlights) {
      const existingFlights = flightsByPackageId.get(flight.package_id);

      if (existingFlights) {
        existingFlights.push(flight);
      } else {
        flightsByPackageId.set(flight.package_id, [flight]);
      }
    }

    for (const hotel of packageHotels) {
      const existingHotels = hotelsByPackageId.get(hotel.package_id);

      if (existingHotels) {
        existingHotels.push(hotel);
      } else {
        hotelsByPackageId.set(hotel.package_id, [hotel]);
      }
    }

    for (const meal of packageMeals) {
      const existingMeals = mealsByPackageHotelId.get(meal.package_hotel_id);

      if (existingMeals) {
        existingMeals.push(meal);
      } else {
        mealsByPackageHotelId.set(meal.package_hotel_id, [meal]);
      }
    }

    return packages.map((pkg) => ({
      ...pkg,
      creation_context: quotationSelectionContext(pkg, packageRooms, packageFlights, packageHotels, packageMeals),
      rooms: dedupeById(roomsByPackageId.get(pkg._id) ?? []),
      flights: dedupeById(flightsByPackageId.get(pkg._id) ?? []),
      hotels: dedupeById(hotelsByPackageId.get(pkg._id) ?? []).map((hotel) => ({
        ...hotel,
        meals: dedupeById(mealsByPackageHotelId.get(hotel._id) ?? []).map(
          (meal) => meal.meal_type,
        ),
      })),
    }));
  },
});
export const getById = query({
  args: {
    id: v.id("packages"),
  },
  handler: async (ctx, args) => {
    await requirePackageAccess(ctx);
    const snapshot = await readPackageEditSnapshot(ctx, args.id);
    if (!snapshot) return null;
    const { package: pkg, rooms: packageRooms, flights: packageFlights, hotels: packageHotels, meals: packageMeals } = snapshot;
    const mealsByPackageHotelId = new Map<(typeof packageMeals)[number]["package_hotel_id"], (typeof packageMeals)[number][]>();

    for (const meal of packageMeals) {
      const existingMeals = mealsByPackageHotelId.get(meal.package_hotel_id);

      if (existingMeals) {
        existingMeals.push(meal);
      } else {
        mealsByPackageHotelId.set(meal.package_hotel_id, [meal]);
      }
    }

    return {
      ...pkg,
      editToken: packageEditToken(snapshot),
      rooms: dedupeById(packageRooms),
      flights: dedupeById(packageFlights),
      hotels: dedupeById(packageHotels).map((hotel) => ({
        ...hotel,
        meals: dedupeById(mealsByPackageHotelId.get(hotel._id) ?? []).map(
          (meal) => meal.meal_type,
        ),
      })),
    };
  },
});

export const getPackageTemplate = query({
  args: {},
  handler: async (ctx) => {
    await requirePackageAccess(ctx);
    const hotelTemplates = await ctx.db.query("hotel_templates").collect();
    const roomTemplates = await ctx.db
      .query("room_templates")
      .collect();

    return {
      hotelTemplates,
      roomTemplates: roomTemplates.sort((a, b) => a.sort_order - b.sort_order),
    };
  },
});

export const checkExistingPackagesForYear = query({
  args: {
    year: v.string(),
    packages: v.array(
      v.object({
        name: v.string(),
        season: v.optional(v.string()),
      }),
    ),
  },
  handler: async (ctx, args) => {
    await requirePackageAccess(ctx);
    const existingPackages = await ctx.db.query("packages").collect();

    const normalizedInput = new Set(
      args.packages.map(
        (pkg) =>
          `${pkg.name}::${args.year}::${pkg.season || ""}`,
      ),
    );

    return existingPackages
      .filter((pkg) =>
        normalizedInput.has(`${pkg.name}::${pkg.year}::${pkg.season || ""}`),
      )
      .map((pkg) => ({
        _id: pkg._id,
        name: pkg.name,
        year: pkg.year,
        season: pkg.season,
      }));
  },
});

export const createPackage = mutation({
  args: {
    payload: v.object({
      name: v.string(),
      duration: v.string(),
      season: v.optional(v.string()),
      transport: v.optional(v.string()),
      year: v.string(),
      status: v.union(v.literal("published"), v.literal("unpublished")),
      inclusions: v.string(),
      exclusions: v.string(),
      hotels: v.array(
        v.object({
          _id: v.optional(v.string()),
          name: v.string(),
          enabled: v.boolean(),
          placeholder: v.string(),
          hotel_type: v.string(),
          meals: v.array(v.string()),
        })
      ),
      
      rooms: v.array(
        v.object({
          _id: v.optional(v.string()),
          room_type: v.string(),
          price: v.number(),
          enabled: v.boolean(),
        }),
      ),
      flights: v.array(
        v.object({
          _id: v.optional(v.string()),
          month: v.string(),
          flight: v.optional(v.string()),
          departure_date: v.string(),
          departure_sector: v.string(),
          return_date: v.string(),
          return_sector: v.string(),
        }),
      ),
    }),
  },
  handler: async (ctx, args) => {
    await requirePackageAccess(ctx);
    requireSupportedUmrahYear(args.payload.year);
    requirePrices(args.payload.rooms);
    args.payload.flights.forEach((flight, index) => requireFlightDates(flight, `Flight ${index + 1}`));
    const now = new Date().toISOString();

    const packageDocId = await ctx.db.insert("packages", {
      name: args.payload.name,
      duration: args.payload.duration,
      season: args.payload.season || args.payload.year,
      transport: args.payload.transport || "",
      year: args.payload.year,
      status: args.payload.status,
      inclusions: args.payload.inclusions || "",
      exclusions: args.payload.exclusions || "",
      source: "manual",
      created_at: now,
      updated_at: now,
    });

    for (const hotel of args.payload.hotels) {
      const packageHotelDocId = await ctx.db.insert("package_hotels", {
        package_id: packageDocId,
        hotel_type: hotel.hotel_type,
        name: hotel.name || "",
        enabled: hotel.enabled,
        placeholder: hotel.placeholder || "",
        created_at: now,
      });

      for (const mealType of hotel.meals) {
        await ctx.db.insert("package_meals", {
          package_hotel_id: packageHotelDocId,
          meal_type: mealType,
          created_at: now,
        });
      }
    }

    for (const room of args.payload.rooms) {
      await ctx.db.insert("package_rooms", {
        package_id: packageDocId,
        room_type: room.room_type,
        price: room.price,
        enabled: room.enabled,
        created_at: now,
      });
    }

    for (const flight of args.payload.flights) {
      await ctx.db.insert("package_flights", {
        package_id: packageDocId,
        month: flight.month,
        flight: flight.flight || undefined,
        departure_date: flight.departure_date,
        departure_sector: flight.departure_sector,
        return_date: flight.return_date,
        return_sector: flight.return_sector,
        created_at: now,
      });
    }

    return {
      packageDocId,
    };
  },
});

export const updatePackage = mutation({
  args: {
    id: v.id("packages"),
    expectedEditToken: v.optional(v.string()),
    payload: v.object({
      name: v.string(),
      duration: v.string(),
      season: v.optional(v.string()),
      transport: v.optional(v.string()),
      year: v.string(),
      status: v.union(v.literal("published"), v.literal("unpublished")),
      inclusions: v.string(),
      exclusions: v.string(),
      hotels: v.array(v.object({
          _id: v.optional(v.string()),
          name: v.string(),
          enabled: v.boolean(),
          placeholder: v.string(),
          hotel_type: v.string(),
          meals: v.array(v.string()),
      })
        
      
      ),
      rooms: v.array(
        v.object({
          _id: v.optional(v.string()),
          room_type: v.string(),
          price: v.number(),
          enabled: v.boolean(),
        }),
      ),
      flights: v.array(
        v.object({
          _id: v.optional(v.string()),
          month: v.string(),
          flight: v.optional(v.string()),
          departure_date: v.string(),
          departure_sector: v.string(),
          return_date: v.string(),
          return_sector: v.string(),
        }),
      ),
    }),
  },
  handler: async (ctx, args) => {
    await requirePackageAccess(ctx);
    requireSupportedUmrahYear(args.payload.year);
    requirePrices(args.payload.rooms);
    args.payload.flights.forEach((flight, index) => requireFlightDates(flight, `Flight ${index + 1}`));
    const existingPackage = await ctx.db.get(args.id);
    if (!existingPackage) {
      throw new Error("Package not found");
    }

    const snapshot = await readPackageEditSnapshot(ctx, args.id);
    if (!snapshot) throw new Error("Package not found");
    requireCurrentPackageEdit(args.expectedEditToken, snapshot);

    const now = new Date().toISOString();
    const nextSeason =
      args.payload.season?.trim() || existingPackage.season || args.payload.year;

    // Read existing hotels/meals/rooms BEFORE deleting so we can compare against the
    // incoming payload to decide whether any sync-managed field actually changed.
    const existingHotels = await ctx.db
      .query("package_hotels")
      .withIndex("by_package_id", (q) => q.eq("package_id", existingPackage._id))
      .collect();
    const allExistingHotels = dedupeById(existingHotels);

    const existingHotelsState: PackageHotelState[] = await Promise.all(
      allExistingHotels.map(async (h) => {
        const meals = await ctx.db
          .query("package_meals")
          .withIndex("by_package_hotel_id", (q) => q.eq("package_hotel_id", h._id))
          .collect();
        return {
          hotel_type: h.hotel_type,
          name: h.name ?? "",
          meals: dedupeById(meals).map((m) => m.meal_type),
          enabled: h.enabled,
          placeholder: h.placeholder ?? "",
        };
      }),
    );

    const existingRooms = await ctx.db
      .query("package_rooms")
      .withIndex("by_package_id", (q) => q.eq("package_id", existingPackage._id))
      .collect();
    const allExistingRooms = dedupeById(existingRooms);

    const existingFlights = await ctx.db
      .query("package_flights")
      .withIndex("by_package_id", (q) => q.eq("package_id", existingPackage._id))
      .collect();
    const dedupedExistingFlights = dedupeById(existingFlights);
    const existingFlightIdSet = new Set(dedupedExistingFlights.map((f) => String(f._id)));
    const incomingFlightIdSet = new Set(
      args.payload.flights.filter((f) => f._id).map((f) => f._id as string),
    );
    await requireQuotationReferencesPreserved(
      ctx,
      existingPackage._id,
      allExistingRooms,
      new Set(dedupedExistingFlights.filter(f => !incomingFlightIdSet.has(String(f._id))).map(f => String(f._id))),
      new Set(args.payload.rooms.map(room => room.room_type)),
    );

    // Detect whether any sync-managed field (transport, hotels, rooms) actually changed.
    // Inclusions/exclusions are NOT sync-managed — editing only those should not unsync the package.
    const transportChanged =
      (args.payload.transport ?? "").trim() !== (existingPackage.transport ?? "").trim();

    const incomingHotelsState: PackageHotelState[] = args.payload.hotels.map(hotel => ({
      hotel_type: hotel.hotel_type,
      name: hotel.name,
      meals: hotel.meals,
      enabled: hotel.enabled,
      placeholder: hotel.placeholder,
    }));
    const hotelsChanged = !hotelsEqual(existingHotelsState, incomingHotelsState);

    const roomsChanged = (() => {
      if (args.payload.rooms.length !== allExistingRooms.length) return true;
      const existingMap = new Map(allExistingRooms.map((r) => [r.room_type, r]));
      return args.payload.rooms.some((r) => {
        const e = existingMap.get(r.room_type);
        return !e || e.price !== r.price || e.enabled !== r.enabled;
      });
    })();

    const syncManagedFieldChanged = transportChanged || hotelsChanged || roomsChanged;
    const nextSource =
      existingPackage.source === "sync" && syncManagedFieldChanged
        ? "unsync"
        : (existingPackage.source ?? "manual");

    await ctx.db.patch(args.id, {
      name: args.payload.name,
      duration: args.payload.duration,
      season: nextSeason,
      transport: args.payload.transport || "",
      year: args.payload.year,
      status: args.payload.status,
      inclusions: args.payload.inclusions || "",
      exclusions: args.payload.exclusions || "",
      source: nextSource,
      updated_at: now,
    });

    for (const hotel of allExistingHotels) {
      const existingMeals = await ctx.db
        .query("package_meals")
        .withIndex("by_package_hotel_id", (q) => q.eq("package_hotel_id", hotel._id))
        .collect();

      for (const meal of dedupeById(existingMeals)) {
        await ctx.db.delete(meal._id);
      }

      await ctx.db.delete(hotel._id);
    }

    for (const room of allExistingRooms) {
      await ctx.db.delete(room._id);
    }

    // Delete flights that were removed from the payload
    for (const flight of dedupedExistingFlights) {
      if (!incomingFlightIdSet.has(String(flight._id))) {
        await ctx.db.delete(flight._id);
      }
    }

    for (const hotel of args.payload.hotels) {
      const packageHotelDocId = await ctx.db.insert("package_hotels", {
        package_id: existingPackage._id,
        hotel_type: hotel.hotel_type,
        name: hotel.name || "",
        enabled: hotel.enabled,
        placeholder: hotel.placeholder || "",
        created_at: now,
      });

      for (const mealType of hotel.meals) {
        await ctx.db.insert("package_meals", {
          package_hotel_id: packageHotelDocId,
          meal_type: mealType,
          created_at: now,
        });
      }
    }

    for (const room of args.payload.rooms) {
      await ctx.db.insert("package_rooms", {
        package_id: existingPackage._id,
        room_type: room.room_type,
        price: room.price,
        enabled: room.enabled,
        created_at: now,
      });
    }

    // Patch existing flights in place (preserves _id so quotation references stay valid),
    // or insert brand-new flights that have no _id yet.
    for (const flight of args.payload.flights) {
      if (flight._id && existingFlightIdSet.has(flight._id)) {
        await ctx.db.patch(flight._id as Id<"package_flights">, {
          month: flight.month,
          flight: flight.flight || undefined,
          departure_date: flight.departure_date,
          departure_sector: flight.departure_sector,
          return_date: flight.return_date,
          return_sector: flight.return_sector,
        });
      } else {
        await ctx.db.insert("package_flights", {
          package_id: existingPackage._id,
          month: flight.month,
          flight: flight.flight || undefined,
          departure_date: flight.departure_date,
          departure_sector: flight.departure_sector,
          return_date: flight.return_date,
          return_sector: flight.return_sector,
          created_at: now,
        });
      }
    }

    return {
      packageId: args.id,
    };
  },
});

export const listWithRoomPricesOnly = query({
  args: {},
  handler: async (ctx) => {
    await requirePackageAccess(ctx);
    const [packages, rooms] = await Promise.all([
      ctx.db.query("packages").collect(),
      ctx.db.query("package_rooms").collect(),
    ]);
    const roomsByPkg = new Map<string, { room_type: string; price: number; enabled: boolean }[]>();
    for (const r of rooms) {
      const id = String(r.package_id);
      const list = roomsByPkg.get(id) ?? [];
      list.push({ room_type: r.room_type, price: r.price, enabled: r.enabled });
      roomsByPkg.set(id, list);
    }
    return packages.map((p) => ({
      _id:    String(p._id),
      name:   p.name,
      season: p.season ?? "",
      year:   p.year,
      status: p.status,
      rooms:  roomsByPkg.get(String(p._id)) ?? [],
    }));
  },
});

export const listWithHotelsAndMeals = query({
  args: {},
  handler: async (ctx) => {
    await requirePackageAccess(ctx);
    const [packages, hotels, meals, rooms] = await Promise.all([
      ctx.db.query("packages").collect(),
      ctx.db.query("package_hotels").collect(),
      ctx.db.query("package_meals").collect(),
      ctx.db.query("package_rooms").collect(),
    ]);
    const mealsByHotelId = new Map<string, string[]>();
    for (const m of meals) {
      const id = String(m.package_hotel_id);
      const list = mealsByHotelId.get(id) ?? [];
      list.push(m.meal_type);
      mealsByHotelId.set(id, list);
    }
    const hotelsByPkg = new Map<string, PackageHotelState[]>();
    for (const h of hotels) {
      const id = String(h.package_id);
      const list = hotelsByPkg.get(id) ?? [];
      list.push({ hotel_type: h.hotel_type, name: h.name ?? "", enabled: h.enabled, placeholder: h.placeholder ?? "", meals: mealsByHotelId.get(String(h._id)) ?? [] });
      hotelsByPkg.set(id, list);
    }
    const roomsByPkg = new Map<string, { room_type: string; price: number; enabled: boolean }[]>();
    for (const room of rooms) {
      const id = String(room.package_id);
      const list = roomsByPkg.get(id) ?? [];
      list.push({ room_type: room.room_type, price: room.price, enabled: room.enabled });
      roomsByPkg.set(id, list);
    }
    return Promise.all(packages.map(async (p) => {
      const snapshot = await readPackageEditSnapshot(ctx, p._id);
      if (!snapshot) throw new Error("Package not found");
      return {
        editToken: packageEditToken(snapshot),
        _id:       String(p._id),
        name:      p.name,
        season:    p.season ?? "",
        year:      p.year,
        status:    p.status,
        source:    p.source ?? "manual",
        transport: p.transport ?? "",
        hotels:    hotelsByPkg.get(String(p._id)) ?? [],
        rooms:     roomsByPkg.get(String(p._id)) ?? [],
      };
    }));
  },
});

export const patchRoomPrices = mutation({
  args: {
    package_id: v.id("packages"),
    prices: v.array(v.object({ room_type: v.string(), price: v.number() })),
  },
  handler: async (ctx, args) => {
    await requirePackageAccess(ctx);
    requirePrices(args.prices);
    const pkg = await ctx.db.get(args.package_id);
    if (!pkg) throw new Error(`Package not found: ${args.package_id}`);

    const rooms = await ctx.db
      .query("package_rooms")
      .withIndex("by_package_id", (q) => q.eq("package_id", args.package_id))
      .collect();

    const results = [];
    for (const { room_type, price } of args.prices) {
      const room = rooms.find((r) => r.room_type === room_type);
      if (!room) {
        results.push({ room_type, status: "not_found" });
        continue;
      }
      await ctx.db.patch(room._id, { price });
      results.push({ room_type, old_price: room.price, new_price: price, status: "updated" });
    }
    return { package_name: pkg.name, season: pkg.season, results };
  },
});

export const patchSeason = mutation({
  args: {
    id: v.id("packages"),
    season: v.string(),
  },
  handler: async (ctx, args) => {
    await requirePackageAccess(ctx);
    const pkg = await ctx.db.get(args.id);
    if (!pkg) throw new Error(`Package not found: ${args.id}`);
    await ctx.db.patch(args.id, { season: args.season.trim() });
    return { id: args.id, name: pkg.name, old_season: pkg.season, new_season: args.season.trim() };
  },
});

export const updatePackageStatus = mutation({
  args: {
    id: v.id("packages"),
    status: v.union(v.literal("published"), v.literal("unpublished")),
  },
  handler: async (ctx, args) => {
    await requirePackageAccess(ctx);
    const existingPackage = await ctx.db.get(args.id);
    if (!existingPackage) {
      throw new Error("Package not found");
    }

    await ctx.db.patch(args.id, {
      status: args.status,
      updated_at: new Date().toISOString(),
    });

    return {
      packageId: args.id,
      status: args.status,
    };
  },
});

export const createPackageWithFlight = mutation({
  args: {
    payload: v.object({
      year: v.string(),
      packages: v.array(
        v.object({
          name: v.string(),
          season: v.optional(v.string()),
          expectedPackageId: v.optional(v.union(v.id("packages"), v.null())),
          rooms: v.optional(
            v.array(
              v.object({
                room_type: v.string(),
                price: v.number(),
                enabled: v.boolean(),
              }),
            ),
          ),
          flights: v.array(
            v.object({
              year_key: v.string(),
              pakej: v.string(),
              code: v.string(),
              month: v.string(),
              departure: v.string(),
              return: v.string(),
              package_name: v.string(),
              sector_departure: v.string(),
              sector_return: v.string(),
            }),
          ),
        }),
      ),
    }),
  },
  handler: async (ctx, args) => {
    await requirePackageAccess(ctx);
    requireSupportedUmrahYear(args.payload.year);
    for (const item of args.payload.packages) {
      requirePrices(item.rooms ?? []);
      item.flights.forEach((flight, index) => requireFlightDates({ departure_date: flight.departure, return_date: flight.return }, `Flight ${index + 1}`));
    }
    const now = new Date().toISOString();

    const hotelTemplates = await ctx.db.query("hotel_templates").collect();
    const roomTemplates = await ctx.db.query("room_templates").collect();
    const existingPackages = await ctx.db.query("packages").collect();

    const reviewed = args.payload.packages.map(item => {
      const matchedPackage = existingPackages.find(pkg =>
        pkg.name === item.name && pkg.year === args.payload.year && (pkg.season || "") === (item.season || ""),
      );
      if (item.expectedPackageId !== undefined && item.expectedPackageId !== (matchedPackage?._id ?? null)) {
        throw new ConvexError({ code: "SCHEDULE_TARGET_CHANGED" });
      }
      if (!matchedPackage && !item.rooms?.length) requirePrices(roomTemplates);
      return { packageItem: item, matchedPackage };
    });

    const createdPackageIds: Array<{
      name: string;
      packageId: string;
      action: "created" | "updated";
    }> = [];

    for (const { packageItem, matchedPackage } of reviewed) {
      const packageDocId = matchedPackage
        ? matchedPackage._id
        : await ctx.db.insert("packages", {
            name: packageItem.name,
            duration: "12 HARI 10 MALAM",
            season: packageItem.season,
            transport: "",
            year: args.payload.year,
            status: "unpublished",
            inclusions: "",
            exclusions: "",
            created_at: now,
            updated_at: now,
          });

      if (!matchedPackage) {
        for (const hotelTemplate of hotelTemplates) {
          await ctx.db.insert("package_hotels", {
            package_id: packageDocId,
            hotel_type: hotelTemplate.hotel_type,
            name: hotelTemplate.name || "",
            enabled: hotelTemplate.enabled,
            placeholder: hotelTemplate.placeholder,
            created_at: now,
          });
        }

        const roomPriceOverrides = packageItem.rooms ?? [];
        const roomConfig =
          roomPriceOverrides.length > 0
            ? roomPriceOverrides
            : roomTemplates.map((roomTemplate) => ({
                room_type: roomTemplate.name,
                price: roomTemplate.price,
                enabled: roomTemplate.enabled,
              }));

        for (const roomTemplate of roomConfig) {
          await ctx.db.insert("package_rooms", {
            package_id: packageDocId,
            room_type: roomTemplate.room_type,
            price: roomTemplate.price,
            enabled: roomTemplate.enabled,
            created_at: now,
          });
        }
      }

      const existingFlights = await ctx.db
        .query("package_flights")
        .withIndex("by_package_id", (q) => q.eq("package_id", packageDocId))
        .collect();

      for (const flight of packageItem.flights) {
        const matchedFlight = existingFlights.find(
          (existingFlight) =>
            existingFlight.departure_date === flight.departure &&
            existingFlight.return_date === flight.return,
        );

        if (matchedFlight) {
          await ctx.db.patch(matchedFlight._id, {
            month: flight.month,
            flight: flight.code,
            departure_date: flight.departure,
            departure_sector: flight.sector_departure,
            return_date: flight.return,
            return_sector: flight.sector_return,
            created_at: now,
          });
        } else {
          await ctx.db.insert("package_flights", {
            package_id: packageDocId,
            month: flight.month,
            flight: flight.code,
            departure_date: flight.departure,
            departure_sector: flight.sector_departure,
            return_date: flight.return,
            return_sector: flight.sector_return,
            created_at: now,
          });
        }
      }

      createdPackageIds.push({
        name: packageItem.name,
        packageId: packageDocId,
        action: matchedPackage ? "updated" : "created",
      });
    }

    return {
      createdCount: createdPackageIds.filter((item) => item.action === "created")
        .length,
      updatedCount: createdPackageIds.filter((item) => item.action === "updated")
        .length,
      packages: createdPackageIds,
    };
  },
});

export const backfillMissingHotelsFromTemplates = mutation({
  args: {
    dryRun: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    await requirePackageAccess(ctx);
    const dryRun = args.dryRun ?? false;
    const now = new Date().toISOString();

    const [packages, packageHotels, hotelTemplates] = await Promise.all([
      ctx.db.query("packages").collect(),
      ctx.db.query("package_hotels").collect(),
      ctx.db.query("hotel_templates").collect(),
    ]);

    const existingTypesByPackageId = new Map<string, Set<string>>();

    for (const hotel of packageHotels) {
      const packageId = String(hotel.package_id);
      const normalizedType = hotel.hotel_type.trim().toLowerCase();
      const existing = existingTypesByPackageId.get(packageId);
      if (existing) {
        existing.add(normalizedType);
      } else {
        existingTypesByPackageId.set(packageId, new Set([normalizedType]));
      }
    }

    let insertedCount = 0;
    const insertedByTemplateType: Record<string, number> = {};

    for (const pkg of packages) {
      const packageId = String(pkg._id);
      const existingTypes =
        existingTypesByPackageId.get(packageId) ?? new Set<string>();

      for (const template of hotelTemplates) {
        const normalizedTemplateType = template.hotel_type.trim().toLowerCase();
        if (existingTypes.has(normalizedTemplateType)) {
          continue;
        }

        if (!dryRun) {
          await ctx.db.insert("package_hotels", {
            package_id: pkg._id,
            hotel_type: template.hotel_type,
            name: template.name || "",
            enabled: template.enabled,
            placeholder: template.placeholder,
            created_at: now,
          });
        }

        existingTypes.add(normalizedTemplateType);
        insertedCount += 1;
        insertedByTemplateType[template.hotel_type] =
          (insertedByTemplateType[template.hotel_type] ?? 0) + 1;
      }
    }

    return {
      dryRun,
      packageCount: packages.length,
      templateCount: hotelTemplates.length,
      insertedCount,
      insertedByTemplateType,
    };
  },
});

export const syncPackageFromCsv = mutation({
  args: {
    db_id: v.optional(v.id("packages")),
    expected_edit_token: v.optional(v.string()),
    clone_from_id: v.optional(v.id("packages")),
    name: v.string(),
    season: v.string(),
    year: v.string(),
    duration: v.string(),
    transport: v.string(),
    hotels: v.array(
      v.object({
        hotel_type: v.string(),
        name: v.string(),
        meals: v.array(v.string()),
      }),
    ),
    rooms: v.array(
      v.object({
        room_type: v.string(),
        price: v.number(),
        enabled: v.boolean(),
      }),
    ),
  },
  handler: async (ctx, args) => {
    await requirePackageAccess(ctx);
    if (!args.db_id) requireSupportedUmrahYear(args.year);
    requirePrices(args.rooms);
    assertUniqueCsvHotelTypes(args.hotels);
    const now = new Date().toISOString();

    if (args.db_id) {
      const snapshot = await readPackageEditSnapshot(ctx, args.db_id);
      if (!snapshot || snapshot.package.source === "unsync" || !args.expected_edit_token || args.expected_edit_token !== packageEditToken(snapshot)) {
        throw new ConvexError({ code: "PACKAGE_SYNC_CONFLICT", message: PACKAGE_SYNC_CONFLICT_MESSAGE });
      }

      const existingHotels = dedupeById(snapshot.hotels);
      const mealsByHotelId = new Map<string, typeof snapshot.meals>();
      for (const meal of dedupeById(snapshot.meals)) {
        const meals = mealsByHotelId.get(meal.package_hotel_id) ?? [];
        meals.push(meal);
        mealsByHotelId.set(meal.package_hotel_id, meals);
      }
      const currentHotels: PackageHotelState[] = existingHotels.map(hotel => ({
        hotel_type: hotel.hotel_type,
        name: hotel.name ?? "",
        meals: (mealsByHotelId.get(hotel._id) ?? []).map(meal => meal.meal_type),
        enabled: hotel.enabled,
        placeholder: hotel.placeholder ?? "",
      }));
      const mergedHotels = mergeCsvHotels(currentHotels, args.hotels);

      const existingRooms = await ctx.db.query("package_rooms")
        .withIndex("by_package_id", q => q.eq("package_id", args.db_id!)).collect();
      await requireQuotationReferencesPreserved(ctx, args.db_id, existingRooms,
        new Set(), new Set(args.rooms.map(room => room.room_type)));

      await ctx.db.patch(args.db_id, { transport: args.transport, updated_at: now });

      for (let index = 0; index < existingHotels.length; index++) {
        const hotel = existingHotels[index];
        const current = currentHotels[index];
        const merged = mergedHotels[index];
        if (merged === current) continue;
        if (current.name !== merged.name) {
          await ctx.db.patch(hotel._id, { name: merged.name });
        }
        if (normalizedMealsKey(current.meals) !== normalizedMealsKey(merged.meals)) {
          for (const meal of mealsByHotelId.get(hotel._id) ?? []) await ctx.db.delete(meal._id);
          for (const mealType of merged.meals) {
            await ctx.db.insert("package_meals", { package_hotel_id: hotel._id, meal_type: mealType, created_at: now });
          }
        }
      }
      for (const hotel of mergedHotels.slice(existingHotels.length)) {
        const hotelId = await ctx.db.insert("package_hotels", {
          package_id: args.db_id,
          hotel_type: hotel.hotel_type,
          name: hotel.name,
          enabled: hotel.enabled,
          placeholder: hotel.placeholder,
          created_at: now,
        });
        for (const mealType of hotel.meals) {
          await ctx.db.insert("package_meals", { package_hotel_id: hotelId, meal_type: mealType, created_at: now });
        }
      }

      for (const r of existingRooms) await ctx.db.delete(r._id);
      for (const room of args.rooms) {
        await ctx.db.insert("package_rooms", {
          package_id: args.db_id,
          room_type: room.room_type,
          price: room.price,
          enabled: room.enabled,
          created_at: now,
        });
      }

      return { action: "updated" as const, id: String(args.db_id) };
    }

    const existing = await ctx.db.query("packages").collect();
    const key = packageSyncKey(args.name, args.season);
    if (existing.some(pkg => packageSyncKey(pkg.name, pkg.season ?? "") === key)) {
      throw new ConvexError({ code: "PACKAGE_SYNC_CONFLICT", message: PACKAGE_SYNC_CONFLICT_MESSAGE });
    }

    let inclusions = "";
    let exclusions = "";
    if (args.clone_from_id) {
      const source = await ctx.db.get(args.clone_from_id);
      if (source) {
        inclusions = source.inclusions ?? "";
        exclusions = source.exclusions ?? "";
      }
    }

    const packageId = await ctx.db.insert("packages", {
      name: args.name,
      season: args.season,
      year: args.year,
      duration: args.duration,
      transport: args.transport,
      status: "unpublished",
      inclusions,
      exclusions,
      source: "sync",
      created_at: now,
      updated_at: now,
    });

    for (const hotel of args.hotels) {
      const name = hotel.name.trim();
      const hotelId = await ctx.db.insert("package_hotels", {
        package_id: packageId,
        hotel_type: hotel.hotel_type.trim(),
        name,
        enabled: name.length > 0,
        placeholder: "",
        created_at: now,
      });
      for (const mealType of hotel.meals.map(meal => meal.trim()).filter(Boolean)) {
        await ctx.db.insert("package_meals", { package_hotel_id: hotelId, meal_type: mealType, created_at: now });
      }
    }

    for (const room of args.rooms) {
      await ctx.db.insert("package_rooms", {
        package_id: packageId,
        room_type: room.room_type,
        price: room.price,
        enabled: room.enabled,
        created_at: now,
      });
    }

    return { action: "created" as const, id: String(packageId) };
  },
});

export const reconcilePackageHotelsFromTemplates = mutation({
  args: {
    dryRun: v.optional(v.boolean()),
    keepBeforeIso: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await requirePackageAccess(ctx);
    const dryRun = args.dryRun ?? false;
    const now = new Date().toISOString();
    const keepBeforeIso = args.keepBeforeIso;

    const [packages, packageHotels, hotelTemplates, packageMeals] =
      await Promise.all([
        ctx.db.query("packages").collect(),
        ctx.db.query("package_hotels").collect(),
        ctx.db.query("hotel_templates").collect(),
        ctx.db.query("package_meals").collect(),
      ]);

    const packageIdByKey = new Map(
      packages.map((pkg) => [String(pkg._id), pkg._id]),
    );

    const templateByType = new Map(
      hotelTemplates.map((template) => [
        template.hotel_type.trim().toLowerCase(),
        template,
      ]),
    );

    const mealCountByHotelId = new Map<string, number>();
    for (const meal of packageMeals) {
      const key = String(meal.package_hotel_id);
      mealCountByHotelId.set(key, (mealCountByHotelId.get(key) ?? 0) + 1);
    }

    const hotelsByPackageAndType = new Map<string, (typeof packageHotels)[number][]>();
    for (const hotel of packageHotels) {
      const packageKey = String(hotel.package_id);
      if (!packageIdByKey.has(packageKey)) {
        continue;
      }

      const normalizedType = hotel.hotel_type.trim().toLowerCase();
      if (!templateByType.has(normalizedType)) {
        continue;
      }

      const groupKey = `${packageKey}::${normalizedType}`;
      const existing = hotelsByPackageAndType.get(groupKey);
      if (existing) {
        existing.push(hotel);
      } else {
        hotelsByPackageAndType.set(groupKey, [hotel]);
      }
    }

    let insertedCount = 0;
    let deletedHotelCount = 0;
    let deletedMealCount = 0;
    const insertedByTemplateType: Record<string, number> = {};

    for (const pkg of packages) {
      const packageKey = String(pkg._id);

      for (const [normalizedType, template] of templateByType) {
        const groupKey = `${packageKey}::${normalizedType}`;
        const hotels = hotelsByPackageAndType.get(groupKey) ?? [];

        if (hotels.length === 0) {
          if (!dryRun) {
            await ctx.db.insert("package_hotels", {
              package_id: pkg._id,
              hotel_type: template.hotel_type,
              name: template.name || "",
              enabled: template.enabled,
              placeholder: template.placeholder,
              created_at: now,
            });
          }

          insertedCount += 1;
          insertedByTemplateType[template.hotel_type] =
            (insertedByTemplateType[template.hotel_type] ?? 0) + 1;
          continue;
        }

        if (hotels.length === 1) {
          continue;
        }

        const sortedHotels = [...hotels].sort((a, b) => {
          const aCreated = a.created_at || "";
          const bCreated = b.created_at || "";

          const aBeforeCutoff =
            keepBeforeIso && aCreated ? (aCreated < keepBeforeIso ? 1 : 0) : 0;
          const bBeforeCutoff =
            keepBeforeIso && bCreated ? (bCreated < keepBeforeIso ? 1 : 0) : 0;
          if (aBeforeCutoff !== bBeforeCutoff) {
            return bBeforeCutoff - aBeforeCutoff;
          }

          const aMealCount = mealCountByHotelId.get(String(a._id)) ?? 0;
          const bMealCount = mealCountByHotelId.get(String(b._id)) ?? 0;
          if (aMealCount !== bMealCount) {
            return bMealCount - aMealCount;
          }

          if (aCreated !== bCreated) {
            return aCreated.localeCompare(bCreated);
          }

          return String(a._id).localeCompare(String(b._id));
        });

        const duplicateHotels = sortedHotels.slice(1);
        for (const duplicate of duplicateHotels) {
          const duplicateMealRows = packageMeals.filter(
            (meal) => String(meal.package_hotel_id) === String(duplicate._id),
          );

          if (!dryRun) {
            for (const meal of duplicateMealRows) {
              await ctx.db.delete(meal._id);
            }
            await ctx.db.delete(duplicate._id);
          }

          deletedMealCount += duplicateMealRows.length;
          deletedHotelCount += 1;
        }
      }
    }

    return {
      dryRun,
      packageCount: packages.length,
      templateCount: hotelTemplates.length,
      insertedCount,
      deletedHotelCount,
      deletedMealCount,
      insertedByTemplateType,
    };
  },
});

export const archivePackage = mutation({
  args: { id: v.id("packages") },
  handler: async (ctx, args) => {
    await requirePackageAccess(ctx);
    const pkg = await ctx.db.get(args.id);
    if (!pkg) throw new Error("Package not found");
    await ctx.db.patch(args.id, { archived: true, updated_at: new Date().toISOString() });
    return { id: args.id };
  },
});

export const setPackagesSourceManual = mutation({
  args: {},
  handler: async (ctx) => {
    await requirePackageAccess(ctx);
    const packages = await ctx.db.query("packages").collect();
    let count = 0;
    for (const p of packages) {
      if (!p.source) {
        await ctx.db.patch(p._id, { source: "manual" });
        count++;
      }
    }
    return count;
  },
});

export const promotePackageToSync = mutation({
  args: { ids: v.array(v.string()) },
  handler: async (ctx, args) => {
    await requirePackageAccess(ctx);
    let promoted = 0;
    for (const id of args.ids) {
      const p = await ctx.db.get(id as Id<"packages">);
      // Only promote "manual" — "unsync" packages were deliberately edited, leave them
      if (p && p.source === "manual") {
        await ctx.db.patch(p._id, { source: "sync" });
        promoted++;
      }
    }
    return promoted;
  },
});
