import { VisitAnswer } from "@/features/public/visit";

export const metadata = { title: "Your visit", robots: { index: false } };
export default async function Page({ params }: PageProps<"/v/[token]">) {
  return <VisitAnswer token={(await params).token} />;
}
