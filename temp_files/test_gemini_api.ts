import 'dotenv/config';
import { GoogleGenerativeAI } from '@google/generative-ai';

const apiKey = process.env.GOOGLE_GEMINI_API_KEY;

console.log('Testing Gemini API...');
console.log('API Key:', apiKey ? `${apiKey.substring(0, 10)}...` : 'NOT FOUND');

const genAI = new GoogleGenerativeAI(apiKey || '');

async function testAPI() {
  // First, let's try different model names
  const modelsToTry = [
    'gemini-pro',
    'gemini-1.5-pro',
    'gemini-pro-vision',
  ];

  for (const modelName of modelsToTry) {
    console.log(`\nTrying model: ${modelName}`);
    try {
      const model = genAI.getGenerativeModel({ model: modelName });
      const result = await model.generateContent('Hello, respond with just "OK"');
      const response = await result.response;
      const text = response.text();

      console.log('✅ API is working with model:', modelName);
      console.log('Response:', text);
      return;
    } catch (error: unknown) {
      console.log('❌ Failed with', modelName);
      if (error instanceof Error) {
        console.log('Error:', error.message);
      } else {
        console.log('Error:', error);
      }
    }
  }

  console.log('\n❌ All models failed. API key may be invalid or restricted.');
}

testAPI();
