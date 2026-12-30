import { useRouter } from 'expo-router';
import { ArrowLeft, Plus, Trash2 } from 'lucide-react-native';
import React, { useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { SheetModal } from '@/components/SheetModal';
import { useApp } from '@/context/AppContext';
import { spacing, useTheme } from '@/theme/colors';

export default function CategoriesScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { categories, saveCategory, deleteCategory } = useApp();

  const [tab, setTab] = useState<'expense' | 'income'>('expense');
  const [modalOpen, setModalOpen] = useState(false);
  const [name, setName] = useState('');

  const filtered = categories.filter((c) => c.type === tab);

  const handleSave = async () => {
    if (!name.trim()) return;
    await saveCategory({ name: name.trim(), type: tab });
    setName('');
    setModalOpen(false);
  };

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]} edges={['top']}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} hitSlop={10}>
          <ArrowLeft size={22} color={colors.text} />
        </Pressable>
        <Text style={[styles.title, { color: colors.text }]}>Categories</Text>
        <Pressable
          onPress={() => setModalOpen(true)}
          style={[styles.addBtn, { backgroundColor: colors.primarySoft, borderColor: colors.primaryBorder }]}
        >
          <Plus size={18} color={colors.primary} />
        </Pressable>
      </View>

      <View style={[styles.tabRow, { borderBottomColor: colors.border }]}>
        {(['expense', 'income'] as const).map((t) => (
          <Pressable
            key={t}
            onPress={() => setTab(t)}
            style={[styles.subTab, tab === t && { borderBottomWidth: 2, borderBottomColor: colors.primary }]}
          >
            <Text style={{ fontWeight: '600', color: tab === t ? colors.primary : colors.textMuted }}>
              {t === 'expense' ? 'Expense' : 'Income'}
            </Text>
          </Pressable>
        ))}
      </View>

      <ScrollView contentContainerStyle={styles.container}>
        <View style={[styles.listCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          {filtered.map((c, idx) => (
            <View key={c.id} style={[styles.row, idx > 0 && { borderTopWidth: 1, borderTopColor: colors.border }]}>
              <Text style={[styles.name, { color: colors.text }]}>{c.name}</Text>
              <Pressable
                onPress={() =>
                  Alert.alert('Delete category', `Remove "${c.name}"?`, [
                    { text: 'Cancel', style: 'cancel' },
                    { text: 'Delete', style: 'destructive', onPress: () => void deleteCategory(c.id) },
                  ])
                }
                hitSlop={10}
              >
                <Trash2 size={16} color={colors.textSubtle} />
              </Pressable>
            </View>
          ))}
        </View>
      </ScrollView>

      <SheetModal visible={modalOpen} title={`New ${tab === 'expense' ? 'Expense' : 'Income'} Category`} onClose={() => setModalOpen(false)}>
        <View style={styles.modalBody}>
          <TextInput value={name} onChangeText={setName} placeholder="Category name" placeholderTextColor={colors.textSubtle} style={[styles.input, { backgroundColor: colors.background, borderColor: colors.border, color: colors.text }]} />
          <Pressable onPress={() => void handleSave()} style={[styles.saveBtn, { backgroundColor: colors.primary }]}>
            <Text style={{ color: colors.primaryForeground, fontWeight: '700', fontSize: 15 }}>Save Category</Text>
          </Pressable>
        </View>
      </SheetModal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.screenX, paddingVertical: 14 },
  title: { fontSize: 19, fontWeight: '700' },
  addBtn: { width: 36, height: 36, borderRadius: 99, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  tabRow: { flexDirection: 'row', paddingHorizontal: spacing.screenX, borderBottomWidth: 1 },
  subTab: { flex: 1, alignItems: 'center', paddingVertical: 10 },
  container: { padding: spacing.screenX, paddingBottom: 40 },
  listCard: { borderRadius: spacing.radius, borderWidth: 1, overflow: 'hidden' },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 15 },
  name: { fontSize: 15, fontWeight: '500' },
  modalBody: { gap: 12, paddingTop: 6 },
  input: { borderWidth: 1, borderRadius: spacing.radiusSm, paddingHorizontal: 14, paddingVertical: 12, fontSize: 15 },
  saveBtn: { borderRadius: spacing.radiusSm, paddingVertical: 14, alignItems: 'center' },
});
