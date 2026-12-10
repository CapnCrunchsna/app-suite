/** The `detail.value` of an Ionic input/segment/radio event, as a string (as in Meal Planner). */
export function eventValue(event: Event): string {
  const value = (event as CustomEvent<{ value?: string | number | null }>).detail?.value;
  return value === null || value === undefined ? '' : String(value);
}
