import { redirect } from "next/navigation";

export default function BorrowLendPage() {
  redirect("/my-requests?tab=active");
}
