
import { NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";

export async function DELETE(request: Request) {
  try {
    // Prevent cross-origin deletion requests.
    const origin = request.headers.get("origin");
    const requestOrigin = new URL(request.url).origin;

    if (!origin || origin !== requestOrigin) {
      return NextResponse.json(
        { error: "Invalid request origin." },
        { status: 403 }
      );
    }

    const cookieStore = await cookies();

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!supabaseUrl || !supabaseAnonKey || !serviceRoleKey) {
      console.error("Missing required Supabase environment variables.");

      return NextResponse.json(
        { error: "Server configuration error." },
        { status: 500 }
      );
    }

    // Verify the current authenticated user.
    const supabase = createServerClient(
      supabaseUrl,
      supabaseAnonKey,
      {
        cookies: {
          getAll() {
            return cookieStore.getAll();
          },
          setAll(cookiesToSet) {
            cookiesToSet.forEach(({ name, value, options }) => {
              cookieStore.set(name, value, options);
            });
          },
        },
      }
    );

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: "You must be logged in to delete your account." },
        { status: 401 }
      );
    }

    // Admin client is used only on the server.
    const admin = createClient(
      supabaseUrl,
      serviceRoleKey,
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
        },
      }
    );

    // 1. Find the user's avatar files.
    const { data: avatarFiles, error: avatarListError } =
      await admin.storage
        .from("avatars")
        .list(user.id, { limit: 1000 });

    if (avatarListError) {
      console.error("Avatar listing failed:", avatarListError.message);

      return NextResponse.json(
        { error: "Unable to prepare account file cleanup." },
        { status: 500 }
      );
    }

    // 2. Remove the user's avatar files.
    if (avatarFiles && avatarFiles.length > 0) {
      const avatarPaths = avatarFiles.map(
        (file) => `${user.id}/${file.name}`
      );

      const { error: avatarDeleteError } = await admin.storage
        .from("avatars")
        .remove(avatarPaths);

      if (avatarDeleteError) {
        console.error(
          "Avatar deletion failed:",
          avatarDeleteError.message
        );

        return NextResponse.json(
          { error: "Unable to remove your account files." },
          { status: 500 }
        );
      }
    }

    // 3. Delete all business records in a database transaction.
    const { error: cleanupError } = await admin.rpc(
      "delete_user_business_data",
      {
        p_user_id: user.id,
      }
    );

    if (cleanupError) {
      console.error(
        "Business data cleanup failed:",
        cleanupError.message
      );

      return NextResponse.json(
        { error: "Unable to remove your account data." },
        { status: 500 }
      );
    }

    // 4. Delete the Auth user.
    // The profiles row is removed through its existing CASCADE constraint.
    const { error: deleteError } =
      await admin.auth.admin.deleteUser(user.id);

    if (deleteError) {
      console.error("Auth account deletion failed:", deleteError.message);

      return NextResponse.json(
        { error: "Unable to complete account deletion. Please try again." },
        { status: 500 }
      );
    }

    // 5. Clear Supabase authentication cookies.
    const response = NextResponse.json({
      success: true,
      message: "Your account has been deleted.",
    });

    const authCookies = cookieStore
      .getAll()
      .filter(
        (cookie) =>
          cookie.name.startsWith("sb-") &&
          cookie.name.includes("-auth-token")
      );

    authCookies.forEach(({ name }) => {
      response.cookies.set(name, "", {
        path: "/",
        expires: new Date(0),
        maxAge: 0,
      });
    });

    return response;
  } catch (error) {
    console.error("Account deletion route error:", error);

    return NextResponse.json(
      { error: "Something went wrong while deleting your account." },
      { status: 500 }
    );
  }
}
