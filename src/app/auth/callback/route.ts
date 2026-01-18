import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/auth";

export async function GET(request: NextRequest) {
    const requestUrl = new URL(request.url);
    const code = requestUrl.searchParams.get("code");

    if (code) {
        const cookieStore = await cookies();

        const supabase = createServerClient(
            process.env.NEXT_PUBLIC_SUPABASE_URL!,
            process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
            {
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
            }
        );

        const { data, error } = await supabase.auth.exchangeCodeForSession(code);

        if (error) {
            console.error("Error exchanging code for session:", error);
            return NextResponse.redirect(new URL("/?error=auth_failed", request.url));
        }

        if (data.user && data.session) {
            const adminSupabase = createSupabaseServerClient();

            const { error: upsertError } = await adminSupabase
                .from("users")
                .upsert({
                    id: data.user.id,
                    email: data.user.email,
                    name: data.user.user_metadata?.full_name || data.user.email?.split("@")[0],
                    image: data.user.user_metadata?.avatar_url,
                    updated_at: new Date().toISOString(),
                }, {
                    onConflict: "id",
                });

            if (upsertError) {
                console.error("Error upserting user:", upsertError);
            }

            if (data.session.provider_token || data.session.provider_refresh_token) {
                const { error: accountError } = await adminSupabase
                    .from("accounts")
                    .upsert({
                        user_id: data.user.id,
                        type: "oauth",
                        provider: "google",
                        provider_account_id: data.user.user_metadata?.provider_id || data.user.id,
                        access_token: data.session.provider_token,
                        refresh_token: data.session.provider_refresh_token,
                        expires_at: data.session.expires_at 
                            ? Math.floor(Date.now() / 1000) + 3600 
                            : null,
                        token_type: "Bearer",
                        scope: "openid email profile https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/calendar.readonly",
                    }, {
                        onConflict: "provider,provider_account_id",
                    });

                if (accountError) {
                    console.error("Error storing OAuth tokens:", accountError);
                } else {
                    console.log("OAuth tokens stored successfully for user:", data.user.id);
                }
            }
        }
    }

    return NextResponse.redirect(new URL("/dashboard", request.url));
}
