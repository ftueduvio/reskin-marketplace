'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { CompactCatalogItem } from '@/lib/data/marketplace';
import { useReskinData } from '@/components/shared/ReskinDataContext';

const STORAGE_KEY = 'reskin_compare_ids_v1';
export const MAX_COMPARE_ITEMS = 3;

interface CompareContextValue {
  readonly compareIds: readonly string[];
  readonly compareItems: readonly CompactCatalogItem[];
  readonly catalog: readonly CompactCatalogItem[];
  readonly isAddModalOpen: boolean;
  readonly isCompareModalOpen: boolean;
  readonly isTrayCollapsed: boolean;
  readonly limitWarning: string | null;
  readonly isInCompare: (id: string) => boolean;
  readonly addToCompare: (id: string) => boolean;
  readonly removeFromCompare: (id: string) => void;
  readonly toggleCompare: (id: string) => void;
  readonly clearCompare: () => void;
  readonly openAddModal: () => void;
  readonly closeAddModal: () => void;
  readonly openCompareModal: () => void;
  readonly closeCompareModal: () => void;
  readonly toggleTrayCollapsed: () => void;
}

const CompareContext = createContext<CompareContextValue | null>(null);

interface CompareProviderProps {
  readonly catalog?: readonly CompactCatalogItem[];
  readonly children: React.ReactNode;
}

export function CompareProvider({ catalog: propCatalog, children }: CompareProviderProps) {
  const { compactCatalog } = useReskinData();
  const catalog = propCatalog ?? compactCatalog;

  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isCompareModalOpen, setIsCompareModalOpen] = useState(false);
  const [isTrayCollapsed, setIsTrayCollapsed] = useState(false);
  const [limitWarning, setLimitWarning] = useState<string | null>(null);
  const didHydrateRef = useRef(false);

  const catalogMap = useMemo(() => {
    const map = new Map<string, CompactCatalogItem>();
    for (const item of catalog) {
      map.set(item.id, item);
    }
    return map;
  }, [catalog]);

  // Nạp danh sách so sánh từ localStorage ĐÚNG 1 LẦN khi mount (không ghi đè khi catalog đồng bộ ngầm)
  useEffect(() => {
    if (didHydrateRef.current) return;
    didHydrateRef.current = true;
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed: unknown = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          const valid = parsed
            .filter((id): id is string => typeof id === 'string' && id.length > 0)
            .slice(0, MAX_COMPARE_ITEMS);
          setCompareIds(valid);
        }
      }
    } catch {
      // Bỏ qua khi trình duyệt chặn storage
    }
    setHydrated(true);
  }, []);

  // Lưu mỗi khi danh sách thay đổi
  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(compareIds));
    } catch {
      // Bỏ qua
    }
  }, [compareIds, hydrated]);

  // Tự ẩn cảnh báo đầy khay sau 3 giây
  useEffect(() => {
    if (!limitWarning) return;
    const timer = window.setTimeout(() => setLimitWarning(null), 3000);
    return () => window.clearTimeout(timer);
  }, [limitWarning]);

  const isInCompare = useCallback((id: string) => compareIds.includes(id), [compareIds]);

  const addToCompare = useCallback((id: string): boolean => {
    let added = false;
    setCompareIds((prev) => {
      if (prev.includes(id)) {
        added = true;
        return prev;
      }
      if (prev.length >= MAX_COMPARE_ITEMS) {
        setLimitWarning(
          `Khay so sánh tối đa ${MAX_COMPARE_ITEMS} sản phẩm. Hãy bỏ bớt 1 món trước khi thêm.`
        );
        return prev;
      }
      added = true;
      setIsTrayCollapsed(false);
      return [...prev, id];
    });
    return added;
  }, []);

  const removeFromCompare = useCallback((id: string) => {
    setCompareIds((prev) => prev.filter((item) => item !== id));
    setLimitWarning(null);
  }, []);

  const toggleCompare = useCallback((id: string) => {
    setCompareIds((prev) => {
      if (prev.includes(id)) {
        setLimitWarning(null);
        return prev.filter((item) => item !== id);
      }
      if (prev.length >= MAX_COMPARE_ITEMS) {
        setLimitWarning(
          `Khay so sánh tối đa ${MAX_COMPARE_ITEMS} sản phẩm. Hãy bỏ bớt 1 món trước khi thêm.`
        );
        return prev;
      }
      setLimitWarning(null);
      setIsTrayCollapsed(false);
      return [...prev, id];
    });
  }, []);

  const clearCompare = useCallback(() => {
    setCompareIds([]);
    setLimitWarning(null);
  }, []);

  const openAddModal = useCallback(() => setIsAddModalOpen(true), []);
  const closeAddModal = useCallback(() => setIsAddModalOpen(false), []);
  const openCompareModal = useCallback(() => setIsCompareModalOpen(true), []);
  const closeCompareModal = useCallback(() => setIsCompareModalOpen(false), []);
  const toggleTrayCollapsed = useCallback(() => setIsTrayCollapsed((v) => !v), []);

  const compareItems = useMemo(
    () =>
      compareIds
        .map((id) => catalogMap.get(id))
        .filter((item): item is CompactCatalogItem => item !== undefined),
    [compareIds, catalogMap]
  );

  const value = useMemo<CompareContextValue>(
    () => ({
      compareIds,
      compareItems,
      catalog,
      isAddModalOpen,
      isCompareModalOpen,
      isTrayCollapsed,
      limitWarning,
      isInCompare,
      addToCompare,
      removeFromCompare,
      toggleCompare,
      clearCompare,
      openAddModal,
      closeAddModal,
      openCompareModal,
      closeCompareModal,
      toggleTrayCollapsed,
    }),
    [
      compareIds,
      compareItems,
      catalog,
      isAddModalOpen,
      isCompareModalOpen,
      isTrayCollapsed,
      limitWarning,
      isInCompare,
      addToCompare,
      removeFromCompare,
      toggleCompare,
      clearCompare,
      openAddModal,
      closeAddModal,
      openCompareModal,
      closeCompareModal,
      toggleTrayCollapsed,
    ]
  );

  return <CompareContext.Provider value={value}>{children}</CompareContext.Provider>;
}

export function useCompare(): CompareContextValue {
  const ctx = useContext(CompareContext);
  if (!ctx) {
    throw new Error('useCompare phải được dùng bên trong CompareProvider.');
  }
  return ctx;
}
