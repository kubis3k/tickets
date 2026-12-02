import { redirect } from "next/navigation";
import { CUSTOMER_HOME } from "@/lib/validation/customer-auth";

/** Původní cesta „Moje vstupenky" vede do zákaznického účtu. */
export default function MyTicketsPage() {
  redirect(CUSTOMER_HOME);
}
