import { HostApp } from '@/components/host/HostApp';

export default async function Page({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return <HostApp code={code} />;
}
