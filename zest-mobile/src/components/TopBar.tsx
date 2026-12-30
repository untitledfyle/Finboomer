import { Bell, Eye, EyeOff, RefreshCw } from 'lucide-react-native';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { useApp } from '@/context/AppContext';
import { spacing, useTheme } from '@/theme/colors';
import { SheetModal } from './SheetModal';

interface TopBarProps {
  title: string;
  rightExtra?: React.ReactNode;
}

function formatSyncTime(iso: string | null): string {
  if (!iso) return 'Never synced';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Never synced';
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function TopBar({ title, rightExtra }: TopBarProps) {
  const { colors } = useTheme();
  const {
    privacyMode,
    togglePrivacy,
    syncState,
    syncError,
    lastSyncedAt,
    pendingCount,
    reminderEnabled,
    setReminderEnabled,
    syncNow,
  } = useApp();

  const [sheetOpen, setSheetOpen] = useState(false);

  const badgeColor =
    pendingCount > 0
      ? colors.amber
      : syncState === 'error' || syncState === 'offline'
      ? colors.expense
      : colors.income;

  return (
    <>
      <View style={styles.bar}>
        <Text style={[styles.title, { color: colors.text }]}>{title}</Text>

        <View style={styles.actions}>
          {rightExtra}

          <Pressable
            onPress={togglePrivacy}
            hitSlop={8}
            style={[
              styles.iconBtn,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
            accessibilityLabel={privacyMode ? 'Show balances' : 'Hide balances'}
          >
            {privacyMode ? (
              <EyeOff size={17} color={colors.textMuted} strokeWidth={1.9} />
            ) : (
              <Eye size={17} color={colors.textMuted} strokeWidth={1.9} />
            )}
          </Pressable>

          <Pressable
            onPress={() => setSheetOpen(true)}
            hitSlop={8}
            style={[
              styles.iconBtn,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
            accessibilityLabel="Sync and notifications"
          >
            <Bell size={17} color={colors.textMuted} strokeWidth={1.9} />
            <View style={[styles.dot, { backgroundColor: badgeColor }]} />
          </Pressable>
        </View>
      </View>

      <SheetModal
        visible={sheetOpen}
        title="Sync & Reminders"
        onClose={() => setSheetOpen(false)}
      >
        <View style={styles.sheetBody}>
          <View
            style={[
              styles.infoCard,
              { backgroundColor: colors.surfaceElevated, borderColor: colors.border },
            ]}
          >
            <View style={styles.infoRow}>
              <Text style={[styles.infoLabel, { color: colors.textMuted }]}>
                Last synced
              </Text>
              <Text style={[styles.infoValue, { color: colors.text }]}>
                {formatSyncTime(lastSyncedAt)}
              </Text>
            </View>
            <View style={[styles.divider, { backgroundColor: colors.border }]} />
            <View style={styles.infoRow}>
              <Text style={[styles.infoLabel, { color: colors.textMuted }]}>
                Pending offline changes
              </Text>
              <Text
                style={[
                  styles.infoValue,
                  { color: pendingCount > 0 ? colors.amber : colors.income },
                ]}
              >
                {pendingCount}
              </Text>
            </View>
          </View>

          {syncError ? (
            <Text style={[styles.errorText, { color: colors.expense }]}>
              {syncError}
            </Text>
          ) : null}

          <View
            style={[
              styles.toggleRow,
              { backgroundColor: colors.surfaceElevated, borderColor: colors.border },
            ]}
          >
            <View style={styles.toggleText}>
              <Text style={[styles.toggleTitle, { color: colors.text }]}>
                24-hour sync reminder
              </Text>
              <Text style={[styles.toggleSub, { color: colors.textMuted }]}>
                Notify if Zest hasn’t synced in 24 hours
              </Text>
            </View>
            <Switch
              value={reminderEnabled}
              onValueChange={(v) => void setReminderEnabled(v)}
              trackColor={{ false: colors.borderStrong, true: colors.primary }}
              thumbColor="#FFFFFF"
            />
          </View>

          <Pressable
            onPress={() => void syncNow()}
            disabled={syncState === 'syncing'}
            style={({ pressed }) => [
              styles.syncBtn,
              {
                backgroundColor: colors.primary,
                opacity: syncState === 'syncing' ? 0.65 : pressed ? 0.9 : 1,
              },
            ]}
          >
            {syncState === 'syncing' ? (
              <ActivityIndicator size="small" color={colors.primaryForeground} />
            ) : (
              <RefreshCw size={16} color={colors.primaryForeground} strokeWidth={2.2} />
            )}
            <Text style={[styles.syncBtnText, { color: colors.primaryForeground }]}>
              {syncState === 'syncing' ? 'Syncing...' : 'Sync Now'}
            </Text>
          </Pressable>
        </View>
      </SheetModal>
    </>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.screenX,
    paddingTop: 10,
    paddingBottom: 10,
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    letterSpacing: -0.4,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 99,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: {
    position: 'absolute',
    top: 7,
    right: 7,
    width: 7,
    height: 7,
    borderRadius: 99,
  },
  sheetBody: {
    gap: 14,
    paddingTop: 6,
  },
  infoCard: {
    borderRadius: spacing.radiusSm,
    borderWidth: 1,
    paddingHorizontal: 14,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 13,
  },
  infoLabel: {
    fontSize: 13,
    fontWeight: '500',
  },
  infoValue: {
    fontSize: 13,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  divider: {
    height: 1,
  },
  errorText: {
    fontSize: 13,
    lineHeight: 18,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: spacing.radiusSm,
    borderWidth: 1,
    padding: 14,
    gap: 12,
  },
  toggleText: {
    flex: 1,
    gap: 2,
  },
  toggleTitle: {
    fontSize: 14,
    fontWeight: '600',
  },
  toggleSub: {
    fontSize: 12,
  },
  syncBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: spacing.radiusSm,
    marginTop: 2,
  },
  syncBtnText: {
    fontSize: 15,
    fontWeight: '700',
  },
});
