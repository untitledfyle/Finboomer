import { Tabs } from 'expo-router';
import {
  Home,
  Landmark,
  Menu,
  TrendingUp,
  Wallet,
} from 'lucide-react-native';
import React from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FloatingAddButton } from '@/components/FloatingAddButton';
import { useTheme } from '@/theme/colors';

export default function TabsLayout() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarStyle: {
            backgroundColor: colors.surface,
            borderTopColor: colors.border,
            borderTopWidth: 1,
            height: 64 + insets.bottom,
            paddingTop: 6,
            paddingBottom: 10 + insets.bottom,
            elevation: 0,
          },
          tabBarActiveTintColor: colors.primary,
          tabBarInactiveTintColor: colors.textSubtle,
          tabBarLabelStyle: {
            fontSize: 11,
            fontWeight: '600',
          },
        }}
      >
        <Tabs.Screen
          name="index"
          options={{
            title: 'Overview',
            tabBarIcon: ({ color, size }) => (
              <Home size={size - 2} color={color} strokeWidth={1.9} />
            ),
          }}
        />
        <Tabs.Screen
          name="wealth"
          options={{
            title: 'Wealth',
            tabBarIcon: ({ color, size }) => (
              <TrendingUp size={size - 2} color={color} strokeWidth={1.9} />
            ),
          }}
        />
        <Tabs.Screen
          name="accounts"
          options={{
            title: 'Accounts',
            tabBarIcon: ({ color, size }) => (
              <Landmark size={size - 2} color={color} strokeWidth={1.9} />
            ),
          }}
        />
        <Tabs.Screen
          name="money"
          options={{
            title: 'Money',
            tabBarIcon: ({ color, size }) => (
              <Wallet size={size - 2} color={color} strokeWidth={1.9} />
            ),
          }}
        />
        <Tabs.Screen
          name="more"
          options={{
            title: 'More',
            tabBarIcon: ({ color, size }) => (
              <Menu size={size - 2} color={color} strokeWidth={1.9} />
            ),
          }}
        />
        {/* Hide legacy routes if still on disk */}
        <Tabs.Screen name="history" options={{ href: null }} />
        <Tabs.Screen name="budgets" options={{ href: null }} />
      </Tabs>

      <FloatingAddButton />
    </View>
  );
}
