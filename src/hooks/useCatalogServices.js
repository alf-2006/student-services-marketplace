import { useEffect, useState } from 'react';
import { services as starterServices } from '../data/services.js';
import { isFirebaseConfigured } from '../firebase.js';
import { getActiveMarketplaceServices } from '../services/marketplaceService.js';

export function useCatalogServices() {
  const [liveServices, setLiveServices] = useState([]);
  const [loadingLive, setLoadingLive] = useState(isFirebaseConfigured);

  useEffect(() => {
    if (!isFirebaseConfigured) {
      setLoadingLive(false);
      return;
    }

    let ignore = false;
    async function loadLive() {
      try {
        const items = await getActiveMarketplaceServices();
        if (!ignore) setLiveServices(items);
      } catch {
        // إذا تعذر تحميل الخدمات الحية لأي سبب (مثل عدم نشر القواعد بعد)، نُبقي الكتالوج المبدئي يعمل بسلاسة.
        if (!ignore) setLiveServices([]);
      } finally {
        if (!ignore) setLoadingLive(false);
      }
    }

    loadLive();
    return () => {
      ignore = true;
    };
  }, []);

  const liveIds = new Set(liveServices.map((item) => item.id));
  const combinedServices = [
    ...liveServices,
    ...starterServices.filter((item) => !liveIds.has(item.id)),
  ];

  return {
    services: combinedServices,
    liveServices,
    loadingLive,
  };
}
