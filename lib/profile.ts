// Which sign-in methods a Supabase account has (email password, Google).
export async function signInMethods(
  supabaseId: string | null,
): Promise<string[]> {
  const url = (
    process.env.SUPABASE_URL ||
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    ""
  ).replace(/\/$/, "");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
  if (!supabaseId || !url || !key) return [];
  try {
    const response = await fetch(`${url}/auth/v1/admin/users/${supabaseId}`, {
      headers: { apikey: key, Authorization: `Bearer ${key}` },
      cache: "no-store",
    });
    if (!response.ok) return [];
    const body = (await response.json()) as {
      identities?: { provider?: string }[];
    };
    return [
      ...new Set(
        (body.identities ?? [])
          .map((identity) => identity.provider ?? "")
          .filter(Boolean),
      ),
    ];
  } catch {
    return [];
  }
}
