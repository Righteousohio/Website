// Standard synchronous, uncached text prices documented on December 8, 2026.
// USD per million tokens is also microdollars per token.
export const trialModels = Object.freeze({
  'gpt-6-luna': {provider:'openai',rates:[0.10,0.50]},
  'gpt-6.1-terra': {provider:'openai',rates:[1,5]},
  'gpt-6.2-sol': {provider:'openai',rates:[2,10]},
  'claude-haiku-5-5': {provider:'anthropic',rates:[0.10,0.50]},
  'claude-sonnet-5-5': {provider:'anthropic',rates:[2,10]},
  'gemini-3.1-flash-lite': {provider:'google',rates:[0.25,1.50]},
  'gemini-3.1-pro-preview': {provider:'google',rates:[2,12]},
  '@cf/openai/gpt-oss-20b': {provider:'cloudflare',rates:[0.20,0.30]},
  '@cf/openai/gpt-oss-120b': {provider:'cloudflare',rates:[0.35,0.75]},
});

export const trialTokenLimits=Object.freeze({inputTokens:3000,outputTokens:500});
export function quote(model, {inputTokens,outputTokens}=trialTokenLimits) {
  if(!Object.hasOwn(trialModels,model)||![inputTokens,outputTokens].every(n=>Number.isSafeInteger(n)&&n>=0)) {
    throw new Error('Invalid trial quote inputs');
  }
  const [input,output]=trialModels[model].rates;
  return Math.ceil(input*inputTokens+output*outputTokens);
}

export function monthlyEstimates() {
  return Object.keys(trialModels).map(model=>({model,...Object.fromEntries([100,500,1000,5000,10000]
    .map(count=>[count,(Math.round(quote(model)*count/10000)/100).toFixed(2)]))}));
}
