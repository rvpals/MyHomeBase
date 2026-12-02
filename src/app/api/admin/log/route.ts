import { NextResponse } from "next/server";
import { routeAdminAccess } from "@/app/api/route-access";
import path from "node:path";

/**
 * Serves the application server log file.
 * The log file is written to $APP/app.log by start.sh.
 */
export async function GET() {
  // Admins only: the server log carries paths, stack traces and migration output (audit H3).
  const access = await routeAdminAccess();
  if (access instanceof NextResponse) return access;

  // app.log sits in the app root, which is the process working directory --
  // start.sh cd's into $APP before launching server.js. There is no "app"
  // subfolder on the NAS; joining one in made this path unresolvable, so the
  // route 404'd forever and the Server Log tab always read as empty.
  const appLogPath = path.join(process.cwd(), "app.log");

  try {
    const fs = await import("node:fs");
    if (!fs.existsSync(appLogPath)) {
      return new NextResponse(
        JSON.stringify({ error: "Log file not found" }),
        {
          status: 404,
          headers: { "Content-Type": "application/json" },
        }
      );
    }

    const logContent = fs.readFileSync(appLogPath, "utf8");
    // Return the last 50 lines of the log
    const lines = logContent.split("\n").slice(-50);
    const formattedLog = lines.join("\n");

    return new NextResponse(formattedLog, {
      headers: {
        "Content-Type": "text/plain",
        "Cache-Control": "no-store, max-age=0",
      },
    });
  } catch (error) {
    console.error("Error reading log file:", error);
    return new NextResponse(
      JSON.stringify({ error: "Failed to read log file" }),
      {
        status: 500,
        headers: { "Content-Type": "application/json" },
      }
    );
  }
}