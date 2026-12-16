import { notFound } from "next/navigation";
import { SECTION_SLUGS } from "@/components/nav-items";
import { ComingSoon } from "@/components/coming-soon";

export function generateStaticParams() {
  return SECTION_SLUGS.map((section) => ({ section }));
}

export default async function SectionPage({ params }: PageProps<"/[section]">) {
  const { section } = await params;
  if (!SECTION_SLUGS.includes(section)) notFound();
  return <ComingSoon section={section} />;
}
