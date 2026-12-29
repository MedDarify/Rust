import type { Metadata } from "next";
import { ProductPage } from "@/features/product";

export const metadata: Metadata = { title: "Product" };

export default function Page() {
  return <ProductPage />;
}
