export async function fetchUsage(service, days, { signal } = {}) {
  const parameters = new URLSearchParams({ days: String(days) });
  if (service) parameters.set('service', service);

  const response = await fetch(`/api/usage?${parameters}`, { signal });
  const body = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(body?.error ?? `Service data request failed (${response.status}).`);
  }

  return body;
}
