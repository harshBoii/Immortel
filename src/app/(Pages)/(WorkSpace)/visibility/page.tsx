import { redirect } from "next/navigation";

/** The AI Visibility overview is the home page now; keep old /visibility links working. */
export default function VisibilityRedirect() {
  redirect("/");
}
