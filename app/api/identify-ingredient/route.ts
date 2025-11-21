import { GoogleGenerativeAI } from '@google/generative-ai'
import { NextRequest, NextResponse } from 'next/server'

const genAI = new GoogleGenerativeAI(process.env.GOOGLE_GEMINI_API_KEY || '')

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData()
    const image = formData.get('image') as File
    const hints = formData.get('hints') as string | null

    if (!image) {
      return NextResponse.json(
        { error: '画像がアップロードされていません' },
        { status: 400 }
      )
    }

    // 画像をBase64に変換
    const bytes = await image.arrayBuffer()
    const buffer = Buffer.from(bytes)
    const base64Image = buffer.toString('base64')

    // Gemini Proモデルを使用
    const model = genAI.getGenerativeModel({ model: 'gemini-1.5-flash' })

    const prompt = `この画像に写っている食材を特定してください。
${hints ? `\nユーザーからのヒント: ${hints}` : ''}

以下のJSON形式で回答してください：
{
  "ingredientName": "食材の英語名（小文字、スペース区切り）",
  "ingredientNameJa": "食材の日本語名",
  "confidence": 0.0〜1.0の信頼度,
  "alternatives": ["代替候補1", "代替候補2"],
  "description": "この食材の簡単な説明（日本語）"
}

注意事項：
- ingredientNameは必ず英語の一般的な呼び名にしてください
- alternativesには別名や類似食材を含めてください（例：okraとlady's finger）
- 複数の食材が写っている場合は、最も目立つものを選んでください`

    const result = await model.generateContent([
      {
        inlineData: {
          mimeType: image.type,
          data: base64Image,
        },
      },
      { text: prompt },
    ])

    const response = await result.response
    const text = response.text()

    // JSONを抽出（マークダウンコードブロックを除去）
    const jsonMatch = text.match(/```json\n?([\s\S]*?)\n?```/) || text.match(/\{[\s\S]*\}/)
    const jsonText = jsonMatch ? (jsonMatch[1] || jsonMatch[0]) : text

    const ingredientData = JSON.parse(jsonText)

    return NextResponse.json(ingredientData)
  } catch (error) {
    console.error('Gemini API error:', error)
    return NextResponse.json(
      { error: '食材の識別に失敗しました。もう一度お試しください。' },
      { status: 500 }
    )
  }
}
