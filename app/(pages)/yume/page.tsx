import { redirect } from "next/navigation";

export default function LegacyYumeRedirect() {
  redirect("/discover?addon=yume");
}
