import { NextResponse } from "next/server";
import { MailNotConfigured, sendCodeEmail } from "./mail";
import { AuthError, cancelCode } from "./users";

export const fail = (error: unknown, what = "auth") => {
  if (error instanceof AuthError)
    return NextResponse.json(
      { error: error.message },
      { status: error.status },
    );
  if (error instanceof MailNotConfigured)
    return NextResponse.json(
      {
        error:
          "Email sending isn’t set up yet, so the code can’t be sent. The admin needs to add the Gmail app password.",
      },
      { status: 503 },
    );
  console.error(`${what} failed`, error);
  return NextResponse.json(
    { error: "Something went wrong. Try again in a minute." },
    { status: 500 },
  );
};

// Sends the code; if sending fails, the code is removed so the person can try again straight away.
export async function deliverCode(
  email: string,
  created: { id: number; code: string; minutes: number },
  purpose: "signup" | "reset",
) {
  try {
    await sendCodeEmail(email, created.code, created.minutes, purpose);
  } catch (error) {
    await cancelCode(created.id);
    throw error;
  }
}

export async function readBody(request: Request) {
  return (await request.json().catch(() => ({}))) as Record<string, unknown>;
}
export const str = (value: unknown) => (typeof value === "string" ? value : "");
