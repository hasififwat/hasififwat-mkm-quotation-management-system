export function revisionLabel(current: boolean, archived: boolean) {
  if (archived) return current ? "Archived" : "Archived · Historical";
  return current ? "Current" : "Historical";
}

export function revisionDate(value: string | null | undefined) {
  if (!value || !Number.isFinite(Date.parse(value))) return "Not recorded";
  return new Intl.DateTimeFormat("en-MY", {dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kuala_Lumpur"}).format(new Date(value));
}
export function revisionReference(row: {hijri_year: string; sequence_num: number; revision: number}) {
  return `${row.hijri_year}-${String(row.sequence_num).padStart(4, "0")}${row.revision ? `-R${row.revision}` : ""}`;
}

export function savedByLabel(savedByName: string | null | undefined, savedBy: string | null | undefined, picName: string) {
  if (savedByName) return savedByName;
  if (!savedBy) return "Not recorded";
  const opaqueId = /^[a-z0-9]{24,}$/i.test(savedBy) || /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(savedBy);
  return opaqueId ? picName.trim() || "Staff account" : savedBy;
}
