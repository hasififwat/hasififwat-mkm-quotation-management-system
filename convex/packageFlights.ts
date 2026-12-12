import { requireFlightDates } from "../src/domain/submission-validation";
import type { Doc, Id } from "./_generated/dataModel";
import { requireQuotationReferencesPreserved } from "./lib/packageReferences";
import { mutation, query, type QueryCtx } from "./_generated/server";
import { ConvexError, v } from "convex/values";

function flightEditToken(flight: Doc<"package_flights">): string {
  return JSON.stringify([
    flight._id, flight.package_id, flight.month, flight.flight, flight.return_flight,
    flight.departure_date, flight.departure_sector, flight.return_date, flight.return_sector,
    flight.source,
  ]);
}

async function requireFlightAccess(ctx: Pick<QueryCtx, "auth">): Promise<void> {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) throw new Error("Not authenticated");
}

export const addFlight = mutation({
  args: {
    package_id: v.id("packages"),
    month: v.string(),
    dep_flight: v.optional(v.string()),
    ret_flight: v.optional(v.string()),
    departure_date: v.string(),
    departure_sector: v.string(),
    return_date: v.string(),
    return_sector: v.string(),
    source: v.optional(v.union(v.literal("sync"), v.literal("manual"))),
    reviewedPackage: v.optional(v.object({ name: v.string(), season: v.string(), year: v.string() })),
  },
  handler: async (ctx, args) => {
    await requireFlightAccess(ctx);
    requireFlightDates(args);
    if (args.reviewedPackage) {
      const expected = args.reviewedPackage;
      const pkg = await ctx.db.get(args.package_id);
      const departures = await ctx.db.query("package_flights")
        .withIndex("by_package_id", q => q.eq("package_id", args.package_id)).collect();
      if (!pkg || pkg.name !== expected.name || pkg.year !== expected.year || pkg.season !== expected.season ||
        departures.some(f => f.departure_date === args.departure_date && f.return_date === args.return_date)) {
        throw new ConvexError({
          code: "FLIGHT_SYNC_CONFLICT",
          message: "The package or its departures changed. Review the retained files again before applying.",
        });
      }
    }
    const now = new Date().toISOString();
    const id = await ctx.db.insert("package_flights", {
      package_id: args.package_id,
      month: args.month,
      flight: args.dep_flight || undefined,
      return_flight: args.ret_flight || undefined,
      departure_date: args.departure_date,
      departure_sector: args.departure_sector,
      return_date: args.return_date,
      return_sector: args.return_sector,
      source: args.source ?? "manual",
      created_at: now,
    });
    return String(id);
  },
});

export const updateFlight = mutation({
  args: {
    id: v.id("package_flights"),
    expected_edit_token: v.string(),
    package_id: v.id("packages"),
    month: v.string(),
    dep_flight: v.optional(v.string()),
    departure_date: v.string(),
    departure_sector: v.string(),
    return_date: v.string(),
    return_sector: v.string(),
  },
  handler: async (ctx, args) => {
    await requireFlightAccess(ctx);
    requireFlightDates(args);
    const flight = await ctx.db.get(args.id);
    if (!flight || flight.package_id !== args.package_id) {
      throw new Error("Flight does not belong to this package");
    }
    if (args.expected_edit_token !== flightEditToken(flight)) {
      throw new ConvexError({
        code: "FLIGHT_SYNC_CONFLICT",
        message: "This flight changed after Review. Review the retained files again before applying.",
      });
    }
    await ctx.db.patch(args.id, {
      month: args.month,
      flight: args.dep_flight || undefined,
      departure_date: args.departure_date,
      departure_sector: args.departure_sector,
      return_date: args.return_date,
      return_sector: args.return_sector,
      source: "sync",
    });
  },
});

export const deleteFlight = mutation({
  args: { id: v.id("package_flights"), expected_edit_token: v.optional(v.string()) },
  handler: async (ctx, args) => {
    await requireFlightAccess(ctx);
    const flight = await ctx.db.get(args.id);
    if (args.expected_edit_token !== undefined && (!flight || flightEditToken(flight) !== args.expected_edit_token)) {
      throw new ConvexError({
        code: "FLIGHT_SYNC_CONFLICT",
        message: "This flight changed after Review. Review the retained files again before applying.",
      });
    }
    if (!flight) return;
    const rooms = await ctx.db.query("package_rooms")
      .withIndex("by_package_id", q => q.eq("package_id", flight.package_id)).collect();
    await requireQuotationReferencesPreserved(ctx, flight.package_id as Id<"packages">, rooms,
      new Set([String(args.id)]), new Set(rooms.map(room => room.room_type)));

    await ctx.db.delete(args.id);
  },
});

export const setSourceManual = mutation({
  args: {},
  handler: async (ctx) => {
    await requireFlightAccess(ctx);
    const flights = await ctx.db.query("package_flights").collect();
    let count = 0;
    for (const f of flights) {
      if (!f.source) {
        await ctx.db.patch(f._id, { source: "manual" });
        count++;
      }
    }
    return count;
  },
});

export const promoteToSync = mutation({
  args: { ids: v.array(v.string()) },
  handler: async (ctx, args) => {
    await requireFlightAccess(ctx);
    let promoted = 0;
    for (const id of args.ids) {
      const f = await ctx.db.get(id as Id<"package_flights">);
      if (f && f.source === "manual") {
        await ctx.db.patch(f._id, { source: "sync" });
        promoted++;
      }
    }
    return promoted;
  },
});

export const count = query({
  args: {},
  handler: async (ctx) => {
    await requireFlightAccess(ctx);
    return (await ctx.db.query("package_flights").collect()).length;
  },
});

export const listAll = query({
  args: {},
  handler: async (ctx) => {
    await requireFlightAccess(ctx);
    const [flights, packages] = await Promise.all([
      ctx.db.query("package_flights").collect(),
      ctx.db.query("packages").collect(),
    ]);
    const pkgMap = new Map(packages.map((p) => [String(p._id), p]));
    return flights.map((f) => {
      const pkg = pkgMap.get(String(f.package_id));
      return {
        _id:              String(f._id),
        editToken:        flightEditToken(f),
        package_id:       String(f.package_id),
        package_name:     pkg?.name     ?? "",
        package_season:   pkg?.season   ?? "",
        month:            f.month,
        flight:           f.flight ?? "",
        return_flight:    f.return_flight ?? "",
        departure_date:   f.departure_date,
        departure_sector: f.departure_sector,
        return_date:      f.return_date,
        return_sector:    f.return_sector,
        source:           f.source ?? "manual",
      };
    });
  },
});

export const linkedFlightIds = query({
  args: { packageIds: v.array(v.id("packages")) },
  handler: async (ctx, { packageIds }) => {
    await requireFlightAccess(ctx);
    const linked = new Set<string>();
    for (const id of new Set(packageIds)) {
      const quotations = ctx.db.query("quotations")
        .withIndex("by_package_id", q => q.eq("package_id", id));
      for (const quotation of await quotations.collect()) linked.add(quotation.flight_id);
    }
    return [...linked];
  },
});
