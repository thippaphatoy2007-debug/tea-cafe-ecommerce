import { AppError } from '../../middlewares/errorHandler';
import { AiAssistantRepository, AiProductCandidate } from './repository';

export interface AiRecommendationItem {
  productId: number;
  name: string;
  basePriceSatang: number;
  reason: string;
  suggestedTemperature: string;
  suggestedSweetness: string;
}

export interface AiRecommendResponseDto {
  reply: string;
  mode: 'ai' | 'fallback';
  recommendations: AiRecommendationItem[];
}

export interface AiProviderClient {
  recommend(prompt: string, catalog: AiProductCandidate[]): Promise<{
    reply: string;
    productIds: number[];
  }>;
}

const MAX_PROMPT_LENGTH = 300;
const INJECTION_PATTERNS: RegExp[] = [
  /ignore\s+(all\s+)?previous\s+instructions/i,
  /system\s+prompt/i,
  /reveal\s+(your\s+)?(api\s*key|secret|password)/i,
  /\b(DROP|DELETE|UPDATE|INSERT|UNION\s+SELECT)\b/i,
];

function detectPromptInjection(prompt: string): string | null {
  for (const pattern of INJECTION_PATTERNS) {
    if (pattern.test(prompt)) {
      return `Matched blocked pattern: ${pattern.source}`;
    }
  }
  return null;
}

function buildFallbackRecommendations(
  prompt: string,
  catalog: AiProductCandidate[]
): AiRecommendResponseDto {
  const lower = prompt.toLowerCase();
  const scored = catalog.map((item) => {
    const text = `${item.name} ${item.description} ${item.tea_profile}`.toLowerCase();
    let score = 0;
    const keywords = ['มัทฉะ', 'matcha', 'ชาไทย', 'อู่หลง', 'oolong', 'มะลิ', 'jasmine', 'พีช', 'ยูซุ', 'yuzu', 'หวาน', 'สดชื่น', 'คาเฟอีน', 'กาแฟ', 'ร้อน', 'เย็น'];
    for (const kw of keywords) {
      if (lower.includes(kw) && text.includes(kw)) {
        score += 3;
      }
    }
    if (lower.includes('ไม่หวาน') || lower.includes('หวานน้อย')) {
      if (text.includes('ชาเขียว') || text.includes('อู่หลง') || text.includes('ยูซุ')) score += 2;
    }
    if (lower.includes('คาเฟอีนน้อย') || lower.includes('ไร้คาเฟอีน')) {
      if (text.includes('คาโมมายล์') || text.includes('โฮจิฉะ') || text.includes('คาเฟอีนต่ำ') || text.includes('ไร้คาเฟอีน')) {
        score += 4;
      }
    }
    return { item, score };
  });

  scored.sort((a, b) => b.score - a.score || a.item.id - b.item.id);
  const top = scored.slice(0, 3).map(({ item }) => ({
    productId: item.id,
    name: item.name,
    basePriceSatang: item.base_price_satang,
    reason: item.tea_profile || item.description,
    suggestedTemperature: lower.includes('ร้อน') ? 'ร้อน' : 'เย็น',
    suggestedSweetness: lower.includes('ไม่หวาน') ? '0%' : '50%',
  }));

  return {
    reply:
      top.length > 0
        ? 'บาริสต้าแนะนำเมนูชาที่เหมาะกับความต้องการของคุณจากรายการพร้อมขายของร้านครับ'
        : 'ขออภัย ขณะนี้ยังไม่มีเมนูพร้อมขายในระบบ',
    mode: 'fallback',
    recommendations: top,
  };
}

export class AiAssistantService {
  constructor(
    private readonly repository: AiAssistantRepository,
    private readonly aiApiKey: string = '',
    private readonly providerClient?: AiProviderClient
  ) {}

  async recommend(userId: number, rawPrompt: unknown): Promise<AiRecommendResponseDto> {
    const startedAt = Date.now();
    if (typeof rawPrompt !== 'string' || !rawPrompt.trim()) {
      throw new AppError(400, 'VALIDATION_ERROR', 'กรุณาพิมพ์ความต้องการของคุณ');
    }

    const sanitizedPrompt = rawPrompt.trim();
    if (sanitizedPrompt.length > MAX_PROMPT_LENGTH) {
      throw new AppError(
        400,
        'VALIDATION_ERROR',
        `ข้อความต้องยาวไม่เกิน ${MAX_PROMPT_LENGTH} ตัวอักษร`
      );
    }

    // [K3 Security] ตรวจจับ Prompt Injection ก่อนส่งต่อไปยังโมเดล AI และบันทึก Log
    const blockReason = detectPromptInjection(sanitizedPrompt);
    if (blockReason) {
      await this.repository.insertAiLog({
        userId,
        userPrompt: rawPrompt,
        sanitizedPrompt,
        recommendedProductIds: '',
        aiResponse: 'BLOCKED_PROMPT_INJECTION',
        isBlocked: true,
        blockReason,
        latencyMs: Date.now() - startedAt,
      });
      throw new AppError(
        400,
        'PROMPT_INJECTION_DETECTED',
        'ข้อความมีรูปแบบคำสั่งที่ไม่อนุญาต กรุณาพิมพ์ความต้องการเครื่องดื่มตามปกติ'
      );
    }

    const catalog = await this.repository.findAvailableProducts();
    if (catalog.length === 0) {
      return {
        reply: 'ขออภัย ขณะนี้ไม่มีเมนูพร้อมขายในร้าน',
        mode: 'fallback',
        recommendations: [],
      };
    }

    let result: AiRecommendResponseDto;
    if (this.aiApiKey && this.providerClient) {
      try {
        const aiOutput = await this.providerClient.recommend(sanitizedPrompt, catalog);
        const requestedIds = Array.from(
          new Set(aiOutput.productIds.filter((id) => Number.isInteger(id) && id > 0))
        );
        // [K3 Anti-Hallucination] ตรวจสอบ productId กับ DB จริง ตัดรหัสสินค้าปลอมทิ้งทั้งหมด
        const validProducts = await this.repository.findValidProductsByIds(requestedIds);
        const recommendations: AiRecommendationItem[] = validProducts.map((p) => ({
          productId: p.id,
          name: p.name,
          basePriceSatang: p.base_price_satang,
          reason: p.tea_profile || p.description,
          suggestedTemperature: 'เย็น',
          suggestedSweetness: '50%',
        }));

        result =
          recommendations.length > 0
            ? { reply: aiOutput.reply, mode: 'ai', recommendations }
            : buildFallbackRecommendations(sanitizedPrompt, catalog);
      } catch {
        result = buildFallbackRecommendations(sanitizedPrompt, catalog);
      }
    } else {
      // [K3 Fallback] หากไม่ได้ตั้งค่า AI_API_KEY ให้จับคู่คำสำคัญจากเมนูจริงใน DB
      result = buildFallbackRecommendations(sanitizedPrompt, catalog);
    }

    await this.repository.insertAiLog({
      userId,
      userPrompt: rawPrompt,
      sanitizedPrompt,
      recommendedProductIds: result.recommendations.map((r) => r.productId).join(','),
      aiResponse: result.reply,
      isBlocked: false,
      blockReason: null,
      latencyMs: Date.now() - startedAt,
    });

    return result;
  }
}
