import { CuratorProfilePage } from "@/components/curators/profile-page";
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <CuratorProfilePage id={id} />;
}
