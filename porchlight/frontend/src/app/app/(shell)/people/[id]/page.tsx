import { Person } from "@/features/people/person";

export const metadata = { title: "Person" };
export default async function Page({ params }: PageProps<"/app/people/[id]">) {
  return <Person id={(await params).id} />;
}
