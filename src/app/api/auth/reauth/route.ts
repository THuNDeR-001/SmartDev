import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";

export async function GET(request: NextRequest) {
    
    const requestUrl = new URL(request.url);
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

    await supabase.auth.signOut({ scope: 'global' });

    const allCookies = cookieStore.getAll();
    for (const cookie of allCookies) {
        if (cookie.name.startsWith('sb-') || cookie.name.includes('supabase')) {
            cookieStore.set(cookie.name, '', { 
                expires: new Date(0),
                path: '/' 
            });
        }
    }

    return NextResponse.redirect(new URL("/?reauth=true", requestUrl.origin));
}
