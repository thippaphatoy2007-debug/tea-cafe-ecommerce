import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiClientError } from '../../core/apiClient';
import { productsRepository } from './ProductsRepository';
import { Category, ProductDetail, ProductsViewState, ProductSummary } from './ProductsTypes';

export function useProducts() {
  const [viewState, setViewState] = useState<ProductsViewState>('loading');
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<ProductSummary[]>([]);
  const [selectedCategoryId, setSelectedCategoryId] = useState<number | null>(null);
  const [searchText, setSearchText] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [detailLoading, setDetailLoading] = useState<boolean>(false);
  const [selectedProduct, setSelectedProduct] = useState<ProductDetail | null>(null);
  const [detailError, setDetailError] = useState<string | null>(null);

  const categoriesLoadedRef = useRef(false);
  const selectedCategoryIdRef = useRef<number | null>(null);
  const searchTextRef = useRef<string>('');

  const loadProducts = useCallback(
    async (
      categoryId: number | null = selectedCategoryIdRef.current,
      search: string = searchTextRef.current
    ) => {
      setViewState('loading');
      setErrorMessage(null);
      try {
        const [cats, items] = await Promise.all([
          categoriesLoadedRef.current ? Promise.resolve(null) : productsRepository.getCategories(),
          productsRepository.getProducts({ categoryId, search }),
        ]);
        if (cats) {
          categoriesLoadedRef.current = true;
          setCategories(cats);
        }
        setProducts(items);
        setViewState(items.length === 0 ? 'empty' : 'success');
      } catch (err: unknown) {
        const msg =
          err instanceof ApiClientError ? err.message : 'ไม่สามารถโหลดเมนูเครื่องดื่มได้';
        setErrorMessage(msg);
        setViewState('error');
      }
    },
    []
  );

  useEffect(() => {
    void loadProducts(null, '');
  }, [loadProducts]);

  const selectCategory = useCallback(
    (categoryId: number | null) => {
      selectedCategoryIdRef.current = categoryId;
      setSelectedCategoryId(categoryId);
      void loadProducts(categoryId, searchTextRef.current);
    },
    [loadProducts]
  );

  const submitSearch = useCallback(
    (nextSearch: string) => {
      const limited = nextSearch.slice(0, 80);
      searchTextRef.current = limited;
      setSearchText(limited);
      void loadProducts(selectedCategoryIdRef.current, limited);
    },
    [loadProducts]
  );

  const openProductDetail = useCallback(async (productId: number) => {
    setDetailLoading(true);
    setDetailError(null);
    try {
      const detail = await productsRepository.getProductDetail(productId);
      setSelectedProduct(detail);
    } catch (err: unknown) {
      setDetailError(
        err instanceof ApiClientError ? err.message : 'ไม่สามารถโหลดรายละเอียดเมนูได้'
      );
    } finally {
      setDetailLoading(false);
    }
  }, []);

  const closeProductDetail = useCallback(() => {
    setSelectedProduct(null);
    setDetailError(null);
  }, []);

  return {
    viewState,
    categories,
    products,
    selectedCategoryId,
    searchText,
    setSearchText,
    errorMessage,
    detailLoading,
    selectedProduct,
    detailError,
    loadProducts,
    selectCategory,
    submitSearch,
    openProductDetail,
    closeProductDetail,
  };
}
