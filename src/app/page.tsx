import { Catalog } from "@/components/Catalog";
import { getCatalog } from "@/lib/data";

export default async function Home() {
  const { products, settings } = await getCatalog();
  return <Catalog products={products} settings={settings} />;
}
