import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, radius, spacing, touchTarget } from './src/core/theme';
import { AdminScreen } from './src/features/admin/AdminScreen';
import { AiAssistantScreen } from './src/features/ai_assistant/AiAssistantScreen';
import { authRepository } from './src/features/auth/AuthRepository';
import { AuthScreen } from './src/features/auth/AuthScreen';
import { AuthUser } from './src/features/auth/AuthTypes';
import { cartRepository } from './src/features/cart/CartRepository';
import { CartScreen } from './src/features/cart/CartScreen';
import { CheckoutScreen } from './src/features/checkout/CheckoutScreen';
import { OrdersScreen } from './src/features/orders/OrdersScreen';
import { ProductsScreen } from './src/features/products/ProductsScreen';

type ScreenKey = 'products' | 'cart' | 'checkout' | 'orders' | 'ai_assistant' | 'auth' | 'admin';

type TabIconName = React.ComponentProps<typeof Ionicons>['name'];

interface TabItem {
  key: Exclude<ScreenKey, 'checkout'>;
  label: string;
  icon: TabIconName;
  activeIcon: TabIconName;
}

const CUSTOMER_TABS: TabItem[] = [
  { key: 'products', label: 'เมนู', icon: 'cafe-outline', activeIcon: 'cafe' },
  { key: 'cart', label: 'ตะกร้า', icon: 'bag-outline', activeIcon: 'bag' },
  { key: 'orders', label: 'ออเดอร์', icon: 'receipt-outline', activeIcon: 'receipt' },
  { key: 'ai_assistant', label: 'AI ชา', icon: 'sparkles-outline', activeIcon: 'sparkles' },
  { key: 'auth', label: 'บัญชี', icon: 'person-outline', activeIcon: 'person' },
];

const ADMIN_TAB: TabItem = {
  key: 'admin',
  label: 'จัดการร้าน',
  icon: 'storefront-outline',
  activeIcon: 'storefront',
};

const ADMIN_TABS: TabItem[] = [
  CUSTOMER_TABS[0], // เมนู
  ADMIN_TAB,        // จัดการร้าน
  CUSTOMER_TABS[4], // บัญชี
];

const ADMIN_BLOCKED_SCREENS = new Set<ScreenKey>(['cart', 'checkout', 'orders', 'ai_assistant']);

interface BottomTabBarProps {
  visibleTabs: TabItem[];
  activeScreen: ScreenKey;
  cartCount: number;
  onSelectTab: (key: Exclude<ScreenKey, 'checkout'>) => void;
}

function BottomTabBar({
  visibleTabs,
  activeScreen,
  cartCount,
  onSelectTab,
}: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const bottomPadding = insets.bottom > 0 ? insets.bottom : spacing.sm;

  return (
    <View style={[styles.tabBar, { paddingBottom: bottomPadding }]}>
      {visibleTabs.map((tab) => {
        const active = activeScreen === tab.key;
        return (
          <Pressable
            key={tab.key}
            accessibilityRole="tab"
            accessibilityLabel={`แท็บ ${tab.label}`}
            accessibilityState={{ selected: active }}
            onPress={() => onSelectTab(tab.key)}
            style={styles.tabItem}
          >
            <View style={styles.iconWrap}>
              <Ionicons
                name={active ? tab.activeIcon : tab.icon}
                size={22}
                color={active ? colors.primary : colors.textSecondary}
              />
              {tab.key === 'cart' && cartCount > 0 && (
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>
                    {cartCount > 99 ? '99+' : String(cartCount)}
                  </Text>
                </View>
              )}
            </View>
            <Text
              style={[styles.tabLabel, active && styles.tabLabelActive]}
              numberOfLines={1}
            >
              {tab.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export default function App() {
  const [activeScreen, setActiveScreen] = useState<ScreenKey>('products');
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [cartCount, setCartCount] = useState<number>(0);

  const currentUserRef = useRef<AuthUser | null>(null);
  currentUserRef.current = currentUser;
  const activeScreenRef = useRef<ScreenKey>('products');
  activeScreenRef.current = activeScreen;

  const syncCartCount = useCallback(async (userOverride?: AuthUser | null) => {
    const userToCheck = userOverride !== undefined ? userOverride : currentUserRef.current;
    if (!userToCheck) {
      setCartCount(0);
      return;
    }
    try {
      const cart = await cartRepository.getCart();
      setCartCount(cart.summary.totalItems);
    } catch {
      // ไม่ต้องแสดง Error รบกวนผู้ใช้หากโหลดจำนวนตะกร้าเบื้องหลังไม่สำเร็จ
    }
  }, []);

  useEffect(() => {
    void (async () => {
      try {
        const hasToken = await authRepository.hasStoredToken();
        if (!hasToken) {
          setCurrentUser(null);
          setCartCount(0);
          return;
        }
        const user = await authRepository.getCurrentUser();
        setCurrentUser(user);
        if (user.role === 'admin') {
          setCartCount(0);
          if (ADMIN_BLOCKED_SCREENS.has(activeScreenRef.current)) {
            setActiveScreen('admin');
          }
        } else {
          await syncCartCount(user);
        }
      } catch {
        setCurrentUser(null);
        setCartCount(0);
      }
    })();
  }, [syncCartCount]);

  const handleUserChanged = useCallback(
    (user: AuthUser | null) => {
      setCurrentUser(user);
      if (!user) {
        setCartCount(0);
        if (activeScreenRef.current === 'admin') {
          setActiveScreen('products');
        }
      } else if (user.role === 'admin') {
        setCartCount(0);
        if (ADMIN_BLOCKED_SCREENS.has(activeScreenRef.current)) {
          setActiveScreen('admin');
        }
      } else {
        void syncCartCount(user);
      }
    },
    [syncCartCount]
  );

  const isAdmin = currentUser?.role === 'admin';
  const visibleTabs = isAdmin ? ADMIN_TABS : CUSTOMER_TABS;

  const navigateToScreen = useCallback(
    (nextScreen: ScreenKey) => {
      if (isAdmin && ADMIN_BLOCKED_SCREENS.has(nextScreen)) {
        setActiveScreen('admin');
        return;
      }
      setActiveScreen(nextScreen);
    },
    [isAdmin]
  );

  // Route Guard: ป้องกันบัญชีแอดมินเปิดหน้าเฉพาะลูกค้า (ตะกร้า / สั่งซื้อ / ออเดอร์ลูกค้า / AI ชา)
  useEffect(() => {
    if (isAdmin && ADMIN_BLOCKED_SCREENS.has(activeScreen)) {
      setActiveScreen('admin');
    }
  }, [activeScreen, isAdmin]);

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.root} edges={['top', 'left', 'right']}>
        <StatusBar style="dark" />
        <View style={styles.content}>
          {activeScreen === 'products' && (
            <ProductsScreen
              isAdmin={isAdmin}
              onAddedToCart={() => navigateToScreen('cart')}
              onCartUpdated={() => void syncCartCount()}
              onRequireLogin={() => navigateToScreen('auth')}
              onNavigateAdmin={() => navigateToScreen('admin')}
            />
          )}
          {!isAdmin && activeScreen === 'cart' && (
            <CartScreen
              onProceedToCheckout={() => navigateToScreen('checkout')}
              onCartCountChanged={setCartCount}
              onGoToMenu={() => navigateToScreen('products')}
            />
          )}
          {!isAdmin && activeScreen === 'checkout' && (
            <CheckoutScreen
              onBackToCart={() => navigateToScreen('cart')}
              onOrderCompleted={() => {
                setCartCount(0);
                navigateToScreen('orders');
              }}
            />
          )}
          {!isAdmin && activeScreen === 'orders' && <OrdersScreen />}
          {!isAdmin && activeScreen === 'ai_assistant' && <AiAssistantScreen />}
          {activeScreen === 'auth' && (
            <AuthScreen
              onUserChanged={handleUserChanged}
              onNavigateOrders={() => navigateToScreen('orders')}
              onNavigateAdmin={() => {
                if (isAdmin) {
                  navigateToScreen('admin');
                }
              }}
            />
          )}
          {activeScreen === 'admin' && (
            <AdminScreen
              isAdmin={isAdmin}
              onBackToMenu={() => navigateToScreen('products')}
            />
          )}
        </View>

        {activeScreen !== 'checkout' && (
          <BottomTabBar
            visibleTabs={visibleTabs}
            activeScreen={activeScreen}
            cartCount={cartCount}
            onSelectTab={navigateToScreen}
          />
        )}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    flex: 1,
  },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing.sm,
    paddingHorizontal: spacing.xs,
  },
  tabItem: {
    flex: 1,
    minHeight: touchTarget.minHeight,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  iconWrap: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    position: 'absolute',
    top: -4,
    right: -12,
    minWidth: 18,
    height: 18,
    borderRadius: radius.pill,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  badgeText: {
    color: colors.onAccent,
    fontSize: 10,
    fontWeight: '700',
  },
  tabLabel: {
    color: colors.textSecondary,
    fontSize: 11,
    fontWeight: '600',
  },
  tabLabelActive: {
    color: colors.primary,
    fontWeight: '700',
  },
});
