import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { formatSatangToBaht } from '../../core/currency';
import { buttonShadow, cardShadow, colors, radius, spacing, touchTarget, typography } from '../../core/theme';
import { useAiAssistant } from './useAiAssistant';

const QUICK_PROMPTS = [
  'ไม่หวาน สดชื่น คาเฟอีนน้อย',
  'อยากได้ชาเขียวมัทฉะเข้มข้น',
  'ชาไทยหวานมัน',
];

export function AiAssistantScreen() {
  const { viewState, prompt, setPrompt, result, errorMessage, askBarista } = useAiAssistant();

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        <View style={styles.card}>
          <View style={styles.headerRow}>
            <Ionicons name="sparkles" size={22} color={colors.primary} />
            <Text style={styles.title}>ผู้ช่วยบาริสต้าแนะนำเมนูชา</Text>
          </View>
          <Text style={styles.subtitle}>
            บอกอารมณ์ รสชาติ หรือข้อจำกัดด้านคาเฟอีน/ความหวาน แล้วเราจะคัดสรรเมนูที่เหมาะกับคุณ
          </Text>
          <View style={styles.quickRow}>
            {QUICK_PROMPTS.map((q) => (
              <Pressable
                key={q}
                accessibilityRole="button"
                accessibilityLabel={`เลือกคำถามแนะนำ ${q}`}
                onPress={() => {
                  setPrompt(q);
                  void askBarista(q);
                }}
                style={styles.quickChip}
              >
                <Text style={styles.quickChipText}>{q}</Text>
              </Pressable>
            ))}
          </View>
        </View>

        {viewState === 'loading' && (
          <View style={styles.centerBox}>
            <ActivityIndicator size="large" color={colors.primary} />
            <Text style={styles.stateText}>บาริสต้ากำลังคัดเลือกเมนูที่เหมาะกับคุณ...</Text>
          </View>
        )}

        {viewState === 'error' && (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{errorMessage}</Text>
            <Pressable onPress={() => void askBarista()} style={styles.retryBtn}>
              <Text style={styles.retryBtnText}>ลองใหม่อีกครั้ง</Text>
            </Pressable>
          </View>
        )}

        {viewState === 'empty' && (
          <View style={styles.card}>
            <Text style={styles.stateText}>
              พิมพ์ความต้องการด้านล่าง แล้วกดส่งเพื่อให้บาริสต้าแนะนำเมนูชาได้เลยครับ
            </Text>
          </View>
        )}

        {viewState === 'success' && result && (
          <View style={styles.resultSection}>
            <View style={styles.replyCard}>
              <Text style={styles.modeBadge}>คำแนะนำจากบาริสต้า</Text>
              <Text style={styles.replyText}>{result.reply}</Text>
            </View>
            {result.recommendations.map((rec) => (
              <View key={rec.productId} style={styles.card}>
                <View style={styles.rowBetween}>
                  <Text style={styles.recName}>{rec.name}</Text>
                  <Text style={styles.recPrice}>{formatSatangToBaht(rec.basePriceSatang)}</Text>
                </View>
                <Text style={styles.recReason}>{rec.reason}</Text>
                <Text style={styles.recSuggest}>
                  แนะนำ: {rec.suggestedTemperature} • หวาน {rec.suggestedSweetness}
                </Text>
              </View>
            ))}
          </View>
        )}
      </ScrollView>

      <View style={styles.inputBar}>
        <TextInput
          accessibilityLabel="ช่องพิมพ์ข้อความถึงผู้ช่วยบาริสต้า"
          style={styles.input}
          placeholder="เช่น อยากได้ชาไม่หวาน คาเฟอีนน้อย..."
          placeholderTextColor={colors.textSecondary}
          value={prompt}
          maxLength={300}
          onChangeText={setPrompt}
          returnKeyType="send"
          onSubmitEditing={() => void askBarista()}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="ส่งคำถามให้บาริสต้า"
          disabled={viewState === 'loading'}
          onPress={() => void askBarista()}
          style={[styles.sendBtn, viewState === 'loading' && styles.disabled]}
        >
          <Ionicons name="send" size={18} color={colors.onPrimary} />
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  scrollContent: { padding: spacing.md, gap: spacing.md },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    gap: spacing.xs,
    ...cardShadow,
  },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  title: { color: colors.primary, fontSize: typography.subtitle, fontWeight: '700' },
  subtitle: { color: colors.textSecondary, fontSize: typography.caption },
  quickRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginTop: spacing.xs },
  quickChip: {
    minHeight: 38,
    backgroundColor: colors.surfaceMuted,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
  quickChipText: { color: colors.textPrimary, fontSize: typography.caption, fontWeight: '600' },
  centerBox: { alignItems: 'center', padding: spacing.lg, gap: spacing.sm },
  stateText: { color: colors.textSecondary, fontSize: typography.body },
  errorBox: {
    backgroundColor: colors.errorSurface,
    borderWidth: 1,
    borderColor: colors.error,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: spacing.sm,
    alignItems: 'center',
  },
  errorText: { color: colors.error, fontSize: typography.body, textAlign: 'center' },
  retryBtn: {
    minHeight: touchTarget.minHeight,
    backgroundColor: colors.accent,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.sm,
    justifyContent: 'center',
    ...buttonShadow,
  },
  retryBtnText: { color: colors.onAccent, fontWeight: '700' },
  resultSection: { gap: spacing.sm },
  replyCard: {
    backgroundColor: colors.successSurface,
    borderWidth: 1,
    borderColor: colors.success,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: spacing.xs,
  },
  modeBadge: { color: colors.success, fontSize: typography.caption, fontWeight: '700' },
  replyText: { color: colors.textPrimary, fontSize: typography.body },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  recName: { color: colors.textPrimary, fontSize: typography.subtitle, fontWeight: '700', flex: 1 },
  recPrice: { color: colors.primary, fontSize: typography.subtitle, fontWeight: '700' },
  recReason: { color: colors.textSecondary, fontSize: typography.body },
  recSuggest: { color: colors.accent, fontSize: typography.caption, fontWeight: '600' },
  inputBar: {
    flexDirection: 'row',
    padding: spacing.sm,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderColor: colors.border,
    gap: spacing.sm,
  },
  input: {
    flex: 1,
    minHeight: touchTarget.minHeight,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    color: colors.textPrimary,
  },
  sendBtn: {
    width: touchTarget.minWidth,
    height: touchTarget.minHeight,
    backgroundColor: colors.primary,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    ...buttonShadow,
  },
  disabled: { opacity: 0.6 },
});
