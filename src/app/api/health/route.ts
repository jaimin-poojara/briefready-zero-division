import { NextResponse } from 'next/server';
import { getConfiguredGeminiModel, isFreeTierModelAllowed } from '@/lib/ai/gemini-client';
import { MAX_MESSAGE_LENGTH } from '@/lib/validation/input-validator';

export const dynamic = 'force-dynamic';

export async function GET() {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const geminiConfigured = Boolean(apiKey && apiKey !== 'your_gemini_api_key_here');
  const model = getConfiguredGeminiModel();

  return NextResponse.json(
    {
      status: 'ok',
      service: 'BriefReady',
      team: 'ZeroDivision',
      geminiConfigured,
      model,
      freeTierOnly: true,
      modelAllowedOnFreeTier: isFreeTierModelAllowed(model),
      maxInputChars: MAX_MESSAGE_LENGTH,
    },
    {
      status: 200,
      headers: { 'Cache-Control': 'no-store' },
    }
  );
}
