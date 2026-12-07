import { useInfiniteQuery } from '@tanstack/react-query';
import { orderQueries, type OrderSummary } from '@/entities/order';
import { useDebounced } from '@/shared/lib/use-debounced';

/** How long typing pauses before the server is asked, so a word is one request and not one per key. */
const SEARCH_DELAY_MS = 250;

interface OrderChoices {
  orders: OrderSummary[];
  /** True while the first page of the current search loads. */
  loading: boolean;
  /** True while a later page loads. */
  loadingMore: boolean;
  /** Reads the next page, if there is one and none is already on its way. */
  loadMore: () => void;
}

/** The customer's orders newest first, a page at a time, matching the typed text on the server. */
export function useOrderChoices(search: string, enabled: boolean): OrderChoices {
  const settled = useDebounced(search.trim(), SEARCH_DELAY_MS);
  const query = useInfiniteQuery({ ...orderQueries.choices(settled), enabled });
  return {
    orders: query.data?.pages.flatMap((page) => page.items) ?? [],
    loading: enabled && (query.isPending || search.trim() !== settled),
    loadingMore: query.isFetchingNextPage,
    loadMore: () => {
      if (query.hasNextPage && !query.isFetching) void query.fetchNextPage();
    },
  };
}
