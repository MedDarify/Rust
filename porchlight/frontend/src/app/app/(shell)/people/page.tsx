import { Suspense } from "react";
import { PeopleList } from "@/features/people/list";

export const metadata = { title: "People" };
export default function Page() {
  return <Suspense><PeopleList /></Suspense>;
}
