import { router } from 'expo-router';

import { setLevel } from '@/data/store';
import { PlacementTest } from '@/ui/placement';

export default function PlacementScreen() {
  return (
    <PlacementTest top={false} leave={null} doneLabel="Bu seviyeden devam et"
      onDone={(level) => { setLevel(level); if (router.canGoBack()) router.back(); else router.replace('/profile'); }} />
  );
}
