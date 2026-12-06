import { PlayerApp } from '@/components/player/PlayerApp';

export default async function Page({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return <PlayerApp code={code} />;
}
