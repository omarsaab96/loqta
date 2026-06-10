const dateTimeFormatter = new Intl.DateTimeFormat(undefined, {
  year: "numeric",
  month: "short",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit"
});

const isoDatePattern = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/;

export const formatLocalDateTime = (value: string | Date) => {
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? String(value) : dateTimeFormatter.format(date);
};

export const formatDisplayValue = (value: unknown): unknown => {
  if (value instanceof Date) return formatLocalDateTime(value);
  if (typeof value === "string" && isoDatePattern.test(value)) return formatLocalDateTime(value);
  if (Array.isArray(value)) return value.map(formatDisplayValue);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, formatDisplayValue(item)]));
  }
  return value;
};

export const formatTableValue = (value: unknown) => {
  const formatted = formatDisplayValue(value);
  if (Array.isArray(formatted)) {
    return formatted
      .map((item) => {
        if (item && typeof item === "object") {
          const record = item as Record<string, unknown>;
          return record.name ?? record.title ?? record.email ?? JSON.stringify(record);
        }
        return item;
      })
      .join(", ");
  }
  if (formatted && typeof formatted === "object" && !Array.isArray(formatted)) {
    const record = formatted as Record<string, unknown>;
    if (typeof record.name === "string") return record.name;
    if (typeof record.title === "string") return record.title;
    if (typeof record.email === "string") return record.email;
  }
  return typeof formatted === "object" && formatted !== null ? JSON.stringify(formatted).slice(0, 80) : formatted;
};

const escapeHtml = (value: string) =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");

export const formatKeyValueList = (value: unknown) => {
  const formatted = formatDisplayValue(value);
  if (!formatted || typeof formatted !== "object" || Array.isArray(formatted)) return String(formatted ?? "");
  const record = formatted as Record<string, unknown>;
  const portionValue = record.portionValue;
  const portionUnit = record.portionUnit;
  const entries = Object.entries(record).filter(([key]) => key !== "portionValue" && key !== "portionUnit");
  if (portionValue !== "" && portionValue !== undefined && portionValue !== null) {
    entries.unshift(["portion", [portionValue, portionUnit].filter(Boolean).join(" ")]);
  }

  return entries
    .filter(([, item]) => item !== "" && item !== undefined && item !== null && (!Array.isArray(item) || item.length > 0))
    .map(([key, item]) => {
      const label = escapeHtml(key.replace(/([A-Z])/g, " $1").replace(/^./, (char) => char.toUpperCase()));
      const display = escapeHtml(Array.isArray(item) ? item.join(", ") : String(item));
      return `${label}: ${display}`;
    })
    .join("<br>");
};

export const formatProductTypeFields = (value: unknown) => {
  const fields = Array.isArray(value) ? value : [];
  return fields
    .map((field) => {
      const record = field as Record<string, unknown>;
      const label = escapeHtml(String(record.label ?? record.key ?? "Field"));
      const type = escapeHtml(String(record.type ?? ""));
      const required = record.required ? "required" : "optional";
      const variant = record.variantField ? "variant" : "attribute";
      const options = Array.isArray(record.options) && record.options.length
        ? `${escapeHtml(record.options.join(", "))}`
        : "";
      return `<tr><td>${label}</td><td><div>${type}</div><div style="opacity:0.5">${options}</div></td><td>${required}</td><td>${variant}</td>`;
    })
    .join("</tr>");
};

export const mapsUrlFromLocation = (value: unknown) => {
  const coordinates = (value as { coordinates?: number[] } | undefined)?.coordinates;
  const [lng, lat] = coordinates ?? [];
  return typeof lat === "number" && typeof lng === "number" && (lat !== 0 || lng !== 0) ? `https://www.google.com/maps?q=${lat},${lng}` : "";
};

export const formatOpeningHours = (value: unknown) => {
  const hours = value as Array<{ day?: string; isOpen?: boolean; openTime?: string; closeTime?: string }> | undefined;
  if (!hours?.length) return "Not set";
  return hours.map((item) => item.isOpen === false ? `${item.day}: closed` : `${item.day}: ${item.openTime ?? "--"}-${item.closeTime ?? "--"}`).join(", ");
};
