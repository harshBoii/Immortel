import { redirect } from "next/navigation";

/** Renamed to Info; keeps old links working. */
export default function HelpPage() {
  redirect("/info");
}
