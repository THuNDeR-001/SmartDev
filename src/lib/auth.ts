import "server-only";

import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

export function createSupabaseServerClient() {
    return createClient(supabaseUrl, supabaseServiceKey, {
        auth: {
            autoRefreshToken: false,
            persistSession: false,
        },
    });
}

async function createServerClientWithCookies() {
    const cookieStore = await cookies();
    return createServerClient(supabaseUrl, supabaseAnonKey, {
        cookies: {
            getAll() {
                return cookieStore.getAll();
            },
            setAll(cookiesToSet) {
                try {
                    cookiesToSet.forEach(({ name, value, options }) =>
                        cookieStore.set(name, value, options)
                    );
                } catch {
                    
                }
            },
        },
    });
}

export async function auth(): Promise<{ 
    user: { id: string; email?: string };
    providerToken?: string;
} | null> {
    try {
        const supabase = await createServerClientWithCookies();
        const { data: { session }, error } = await supabase.auth.getSession();

        if (error || !session?.user) {
            return null;
        }

        return {
            user: {
                id: session.user.id,
                email: session.user.email,
            },
            providerToken: session.provider_token || undefined,
        };
    } catch (error) {
        console.error("Auth error:", error);
        return null;
    }
}

async function refreshGoogleToken(refreshToken: string): Promise<{ access_token: string; expires_in: number } | null> {
    try {
        const response = await fetch("https://oauth2.googleapis.com/token", {
            method: "POST",
            headers: {
                "Content-Type": "application/x-www-form-urlencoded",
            },
            body: new URLSearchParams({
                client_id: process.env.GOOGLE_CLIENT_ID!,
                client_secret: process.env.GOOGLE_CLIENT_SECRET!,
                refresh_token: refreshToken,
                grant_type: "refresh_token",
            }),
        });

        if (!response.ok) {
            console.error("Failed to refresh Google token:", await response.text());
            return null;
        }

        const data = await response.json();
        return {
            access_token: data.access_token,
            expires_in: data.expires_in || 3600,
        };
    } catch (error) {
        console.error("Error refreshing Google token:", error);
        return null;
    }
}

export class AuthRequiredError extends Error {
    constructor(message: string = "Re-authentication required") {
        super(message);
        this.name = "AuthRequiredError";
    }
}

export async function getAccessToken(userId: string): Promise<string | null> {
    try {
        const adminSupabase = createSupabaseServerClient();

        const { data: account, error } = await adminSupabase
            .from("accounts")
            .select("access_token, refresh_token, expires_at")
            .eq("user_id", userId)
            .eq("provider", "google")
            .single();

        if (error || !account) {
            console.warn("No Google account found for user:", userId);
            throw new AuthRequiredError("No Google account linked. Please sign in again.");
        }

        const now = Math.floor(Date.now() / 1000);

        if (account.access_token && account.expires_at && account.expires_at > now + 300) {
            console.log("Using existing valid access token for user:", userId);
            return account.access_token;
        }

        if (account.refresh_token) {
            console.log("Refreshing expired access token for user:", userId);
            const refreshed = await refreshGoogleToken(account.refresh_token);
            
            if (refreshed) {
                
                const { error: updateError } = await adminSupabase
                    .from("accounts")
                    .update({
                        access_token: refreshed.access_token,
                        expires_at: now + refreshed.expires_in,
                    })
                    .eq("user_id", userId)
                    .eq("provider", "google");

                if (updateError) {
                    console.error("Error updating refreshed token:", updateError);
                }

                console.log("Successfully refreshed access token for user:", userId);
                return refreshed.access_token;
            } else {
                
                console.error("Token refresh failed for user:", userId);
                throw new AuthRequiredError("Your Google session has expired. Please sign in again to reconnect your calendar.");
            }
        }

        if (!account.refresh_token) {
            console.warn("No refresh token available for user:", userId);
            throw new AuthRequiredError("Calendar access expired. Please sign in again to grant calendar permissions.");
        }

        console.warn("No valid access token available for user:", userId);
        throw new AuthRequiredError("Unable to access Google Calendar. Please sign in again.");
    } catch (error) {
        if (error instanceof AuthRequiredError) {
            throw error; 
        }
        console.error("Error getting access token:", error);
        throw new AuthRequiredError("Error accessing Google Calendar. Please sign in again.");
    }
}

export default createSupabaseServerClient;
